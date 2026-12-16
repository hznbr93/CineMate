import test from "node:test";
import assert from "node:assert/strict";
import { resolveIntent } from "../src/lib/hybrid.ts";
import { parseIntentRules } from "../src/lib/intent-rules.ts";
import { matchesIntent, recommend } from "../src/lib/recommend.ts";

const row = (id, title, genre_ids, year = 2004) => ({
  id, title, original_title: title, genre_ids, release_date: year + "-01-01",
  vote_count: 450, original_language: "cn", popularity: 50, vote_average: 7, overview: "",
});
const movie = (id, genres) => ({
  id, genres, title: "測試片", overview: "", year: 2004, voteCount: 450, runtime: 100,
  rating: 7, language: "cn", popularity: 50, keywordIds: [],
});
const profile = { likes: [], dislikes: [], ratings: {}, wants: [], seen: [], notInterested: [], platforms: [] };

function mockTmdb(t) {
  process.env.TMDB_API_KEY = "fixture";
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    const path = url.pathname.slice(2);
    calls.push(path);
    const query = url.searchParams.get("query");
    const data = {
      "/search/movie": { results: query === "全面啟動" ? [row(1,query,[878])] : [] },
      "/movie/1/recommendations": { results: [row(2,"甲",[9648]),row(3,"乙",[878])] },
      "/movie/1/similar": { results: [row(3,"乙",[878])] },
      "/search/person": { results: query === "Stephen Chow" ? [{ id: 9, name: "周星馳" }] : [] },
      "/person/9/movie_credits": {
        cast: [row(4,"丙",[35]),row(5,"丁",[28],2025)],
        crew: [{...row(6,"戊",[35]), job:"Director"}, {...row(7,"己",[35]), department:"Writing", job:"Screenplay"}],
      },
    };
    return Response.json(data[path] ?? { results: [] });
  });
  return calls;
}

test("台灣口語可獨立使用", () => {
  for (const word of "爽的 爽片 燒腦 催淚 看完會哭 不用動腦 配飯 下飯 很ㄎㄧㄤ 無厘頭 壓迫感 療癒 解壓 重口味 很虐 黑暗 熱血 中二 神作 懷疑人生 反轉 復仇 逆襲 打戲很多".split(" ")) {
    assert.equal(parseIntentRules(word).unknown,false,word);
  }
  assert.deepEqual(parseIntentRules("配飯").preferred,[35]);
  assert.deepEqual(parseIntentRules("適合跟朋友一起看的電影").preferred,[35,12]);
  assert.deepEqual(parseIntentRules("爽的復仇電影").topics,[9748]);
});

test("本地辨識無須網路", async t => {
  const calls = mockTmdb(t);
  assert.deepEqual((await resolveIntent("爽的")).preferred,[28]);
  assert.deepEqual((await resolveIntent("不要愛情的動作片")).excludeGenres,[10749]);
  assert.deepEqual(calls,[]);
});

test("片名、相似片及排除條件", async t => {
  mockTmdb(t);
  assert.deepEqual((await resolveIntent("全面啟動")).movies,[1]);
  const similar = await resolveIntent("像全面啟動但不要太燒腦");
  assert.deepEqual(similar.movies,[3]);
  assert.deepEqual(similar.excludeGenres,[9648]);
  assert.equal((await resolveIntent("完全找不到的字串")).unknown,true);
});

test("別名、中英混輸、職務和年代", async t => {
  mockTmdb(t);
  for (const q of ["周星馳","星爺","Stephen Chow"]) {
    assert.deepEqual((await resolveIntent(q)).movies.sort(),[4,5,6,7]);
  }
  assert.deepEqual((await resolveIntent("Stephen Chow 導演")).movies,[6]);
  assert.deepEqual((await resolveIntent("周星馳編劇")).movies,[7]);
  assert.deepEqual((await resolveIntent("周星馳演的搞笑電影")).movies,[4]);
  assert.equal((await resolveIntent("周星馳以前的電影")).movies.includes(5),false);
});

test("年代邊界、最近上映、明確排除", () => {
  const sci = parseIntentRules("2010年以前的科幻片");
  assert.equal(matchesIntent(movie(1,[878]),sci),true);
  assert.equal(matchesIntent({...movie(1,[878]),year:2010},sci),false);
  assert.equal(matchesIntent(movie(1,[28]),parseIntentRules("動作喜劇")),false);
  assert.equal(matchesIntent(movie(1,[28]),parseIntentRules("動作或喜劇")),true);
  assert.equal(matchesIntent(movie(1,[28,10749]),parseIntentRules("不要愛情的動作片")),false);
  assert.equal(matchesIntent(movie(1,[27]),parseIntentRules("最近上映的恐怖片")),false);
  assert.equal(matchesIntent({...movie(1,[28]),keywordIds:[9748]},parseIntentRules("不要復仇的動作片")),false);
  assert.equal(matchesIntent(movie(1,[28]),{ ...sci,direct:"person",movies:[],genres:[] }),false);
});

test("題材和動作偏好優先於熱門程度", () => {
  const intent = parseIntentRules("爽的復仇電影");
  const pool = [movie(1,[28]),{ ...movie(2,[18]),popularity:999999,rating:9,keywordIds:[9748] },
    { ...movie(3,[28]),overview:"復仇" }];
  const results = recommend({ profile, known: [], pool, intent });
  assert.deepEqual(results.map(x=>x.movie.id),[3,2]);
  assert.match(results[0].reason,/復仇/);
});
test("API 僅在必要時解析語意，快取重複搜尋並拒絕未驗證的類型", async t => {
  const { POST } = await import("../src/app/api/intent/route.ts");
  process.env.ANTHROPIC_API_KEY = "fixture";
  let ai = 0;
  let offline = false;
  t.mock.method(globalThis, "fetch", async input => {
    const url = String(input.url ?? input);
    if (url.includes("themoviedb.org")) return Response.json({ results: [] });
    ai++;
    if (offline) return Response.json({}, {status:503});
    const text = JSON.stringify({ genres:[35,888888], excludeGenres:[], languages:[], keywords:[], maxRuntime:null });
    return Response.json({ id:"test",type:"message",role:"assistant",stop_reason:"end_turn",content:[{type:"text",text}] });
  });
  const search = async query => (await POST(new Request("http://localhost/api/intent",{method:"POST",body:JSON.stringify({query})}))).json();
  assert.equal((await search("爽的")).source,"rules");
  assert.equal(ai,0);
  const parsed = await search("讓我暫時忘記上班的煩惱");
  assert.equal(parsed.source,"ai");
  assert.deepEqual(parsed.intent.genres,[35]);
  assert.deepEqual(await search("讓我暫時忘記上班的煩惱"),parsed);
  assert.equal(ai,1);
  offline = true;
  assert.equal((await search("不明的描述")).intent.unknown,true);
  assert.equal((await search("下飯")).source,"rules");
  assert.equal(ai,2);
});
