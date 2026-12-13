import type { Movie, Provider } from "@/lib/types";

/**
 * 示範模式資料：尚未設定 TMDB_API_KEY 時使用。
 * 評分、可觀看平台、上映狀態皆為示範用途的近似值，不代表真實資訊。
 */

export const DEMO_PROVIDERS: Provider[] = [
  { id: 8, name: "Netflix" },
  { id: 337, name: "Disney+" },
  { id: 119, name: "Amazon Prime Video" },
  { id: 350, name: "Apple TV+" },
  { id: 1899, name: "Max" },
  { id: 159, name: "CATCHPLAY+" },
];

const P = Object.fromEntries(DEMO_PROVIDERS.map((p) => [p.id, p]));

type Row = [
  id: number,
  title: string,
  originalTitle: string,
  year: number,
  runtime: number,
  genres: number[],
  rating: number,
  language: string,
  directors: string[],
  cast: string[],
  keywords: string[],
  providers: number[],
  overview: string,
];

const ROWS: Row[] = [
  [27205, "全面啟動", "Inception", 2010, 148, [28, 878, 12], 8.4, "en", ["Christopher Nolan"], ["Leonardo DiCaprio", "Joseph Gordon-Levitt"], ["夢境", "燒腦", "盜夢"], [8, 1899], "一群專業竊賊潛入他人夢境竊取機密，這次他們要反過來在目標腦中植入一個想法。"],
  [155, "黑暗騎士", "The Dark Knight", 2008, 152, [28, 80, 18], 8.5, "en", ["Christopher Nolan"], ["Christian Bale", "Heath Ledger"], ["超級英雄", "犯罪", "反派"], [1899], "蝙蝠俠面對以混亂為樂的小丑，在正義與底線之間做出艱難選擇。"],
  [157336, "星際效應", "Interstellar", 2014, 169, [12, 18, 878], 8.4, "en", ["Christopher Nolan"], ["Matthew McConaughey", "Anne Hathaway"], ["太空", "親情", "時間"], [1899, 119], "地球糧荒，一位前太空人穿越蟲洞尋找人類新家園，也與女兒展開跨越時空的約定。"],
  [496243, "寄生上流", "Parasite", 2019, 132, [35, 53, 18], 8.5, "ko", ["奉俊昊"], ["宋康昊", "李善均"], ["階級", "黑色幽默", "反轉"], [159], "一家無業的窮人逐一混進富豪家中工作，兩個家庭的界線在一場暴雨後徹底崩塌。"],
  [129, "神隱少女", "千と千尋の神隠し", 2001, 125, [16, 10751, 14], 8.5, "ja", ["宮崎駿"], ["柊瑠美", "入野自由"], ["成長", "神怪", "吉卜力"], [8], "十歲的千尋誤入神靈世界，為了救回變成豬的父母，在湯屋裡工作並找回自己的名字。"],
  [372058, "你的名字", "君の名は。", 2016, 106, [16, 10749, 18], 8.5, "ja", ["新海誠"], ["神木隆之介", "上白石萌音"], ["交換身體", "彗星", "青春"], [8, 159], "東京少年與鄉下少女在夢中交換身體，一場彗星事件讓兩人奮力尋找彼此。"],
  [313369, "樂來越愛你", "La La Land", 2016, 128, [35, 18, 10749, 10402], 7.9, "en", ["Damien Chazelle"], ["Ryan Gosling", "Emma Stone"], ["歌舞", "夢想", "洛杉磯"], [119, 159], "追夢的爵士鋼琴手與女演員在洛杉磯相戀，夢想與愛情卻難以兼得。"],
  [278, "刺激1995", "The Shawshank Redemption", 1994, 142, [18, 80], 8.7, "en", ["Frank Darabont"], ["Tim Robbins", "Morgan Freeman"], ["監獄", "希望", "友情"], [8, 1899], "被誤判終身監禁的銀行家，在獄中以耐心與智慧尋找自由。"],
  [13, "阿甘正傳", "Forrest Gump", 1994, 142, [35, 18, 10749], 8.5, "en", ["Robert Zemeckis"], ["Tom Hanks", "Robin Wright"], ["人生", "美國歷史", "溫暖"], [8, 119], "智商不高卻單純善良的阿甘，意外參與了美國數十年的重大歷史時刻。"],
  [597, "鐵達尼號", "Titanic", 1997, 194, [18, 10749], 7.9, "en", ["James Cameron"], ["Leonardo DiCaprio", "Kate Winslet"], ["船難", "愛情", "史詩"], [337], "1912 年首航的郵輪上，富家女與窮畫家相戀，命運卻隨著冰山到來。"],
  [299534, "復仇者聯盟：終局之戰", "Avengers: Endgame", 2019, 181, [12, 878, 28], 8.2, "en", ["Anthony Russo", "Joe Russo"], ["Robert Downey Jr.", "Chris Evans"], ["超級英雄", "漫威", "時間旅行"], [337], "半數生命消失後，倖存的英雄們集結最後的力量，嘗試逆轉一切。"],
  [354912, "可可夜總會", "Coco", 2017, 105, [10751, 16, 10402, 12], 8.2, "en", ["Lee Unkrich"], ["Anthony Gonzalez", "Gael García Bernal"], ["家人", "亡靈節", "音樂"], [337], "熱愛音樂的男孩誤闖亡靈世界，揭開家族塵封多年的祕密。"],
  [862, "玩具總動員", "Toy Story", 1995, 81, [16, 12, 10751, 35], 8.0, "en", ["John Lasseter"], ["Tom Hanks", "Tim Allen"], ["玩具", "友情", "皮克斯"], [337], "牛仔玩具胡迪與新來的太空人巴斯光年，從互看不順眼到成為好友。"],
  [244786, "進擊的鼓手", "Whiplash", 2014, 107, [18, 10402], 8.4, "en", ["Damien Chazelle"], ["Miles Teller", "J.K. Simmons"], ["音樂", "師徒", "執念"], [8, 159], "立志成為頂尖爵士鼓手的學生，遇上手段極端的指揮老師。"],
  [475557, "小丑", "Joker", 2019, 122, [80, 53, 18], 8.2, "en", ["Todd Phillips"], ["Joaquin Phoenix", "Robert De Niro"], ["反派", "社會", "心理"], [1899], "被社會遺棄的喜劇演員亞瑟，一步步走向瘋狂，成為高譚市的小丑。"],
  [419430, "逃出絕命鎮", "Get Out", 2017, 104, [9648, 53, 27], 7.6, "en", ["Jordan Peele"], ["Daniel Kaluuya", "Allison Williams"], ["社會寓言", "驚悚", "反轉"], [119], "黑人男子隨白人女友回老家，女友家人的熱情背後藏著詭異的秘密。"],
  [238, "教父", "The Godfather", 1972, 175, [18, 80], 8.7, "en", ["Francis Ford Coppola"], ["Marlon Brando", "Al Pacino"], ["黑幫", "家族", "經典"], [119], "黑手黨家族老大的小兒子，原本不想涉入家族事業，最終接下父親的位置。"],
  [680, "黑色追緝令", "Pulp Fiction", 1994, 154, [53, 80], 8.5, "en", ["Quentin Tarantino"], ["John Travolta", "Samuel L. Jackson"], ["非線性敘事", "黑幫", "對白"], [8], "殺手、拳擊手與黑幫老大的故事交錯，拼成一幅洛杉磯地下世界的荒誕群像。"],
  [550, "鬥陣俱樂部", "Fight Club", 1999, 139, [18], 8.4, "en", ["David Fincher"], ["Brad Pitt", "Edward Norton"], ["反轉", "失眠", "消費主義"], [119], "失眠的上班族結識神秘的肥皂商人，兩人創立一個地下格鬥俱樂部。"],
  [603, "駭客任務", "The Matrix", 1999, 136, [28, 878], 8.2, "en", ["Lana Wachowski", "Lilly Wachowski"], ["Keanu Reeves", "Laurence Fishburne"], ["虛擬實境", "動作", "哲學"], [1899], "駭客尼歐發現世界只是一套電腦模擬，他被選為對抗機器的救世主。"],
  [324857, "蜘蛛人：新宇宙", "Spider-Man: Into the Spider-Verse", 2018, 117, [28, 12, 16, 878], 8.4, "en", ["Bob Persichetti", "Peter Ramsey"], ["Shameik Moore", "Hailee Steinfeld"], ["多重宇宙", "超級英雄", "動畫"], [8], "布魯克林少年邁爾斯成為蜘蛛人，並與來自不同宇宙的蜘蛛人並肩作戰。"],
  [545611, "媽的多重宇宙", "Everything Everywhere All at Once", 2022, 140, [28, 12, 878], 7.8, "en", ["Daniel Kwan", "Daniel Scheinert"], ["Michelle Yeoh", "Ke Huy Quan"], ["多重宇宙", "母女", "荒誕"], [159], "經營洗衣店的移民母親，被捲入多重宇宙的危機，也重新面對與女兒的關係。"],
  [872585, "奧本海默", "Oppenheimer", 2023, 181, [18, 36], 8.1, "en", ["Christopher Nolan"], ["Cillian Murphy", "Emily Blunt"], ["傳記", "原子彈", "歷史"], [119], "原子彈之父奧本海默主導曼哈頓計畫，在科學成就與道德重擔之間掙扎。"],
  [438631, "沙丘", "Dune", 2021, 155, [878, 12], 7.8, "en", ["Denis Villeneuve"], ["Timothée Chalamet", "Rebecca Ferguson"], ["沙漠星球", "史詩", "政治"], [1899], "貴族之子保羅隨家族接管沙漠星球厄拉科斯，捲入一場宇宙權力鬥爭。"],
  [76341, "瘋狂麥斯：憤怒道", "Mad Max: Fury Road", 2015, 120, [28, 12, 878], 7.6, "en", ["George Miller"], ["Tom Hardy", "Charlize Theron"], ["末日", "追逐", "飆車"], [1899], "末日荒漠中，麥斯與叛逃的女戰士芙莉歐莎駕著戰車展開一場生死逃亡。"],
  [150540, "腦筋急轉彎", "Inside Out", 2015, 95, [16, 10751, 12, 18, 35], 7.9, "en", ["Pete Docter"], ["Amy Poehler", "Phyllis Smith"], ["情緒", "成長", "皮克斯"], [337], "女孩萊莉搬家後，腦中的樂樂、憂憂等情緒角色展開一場內心冒險。"],
  [14160, "天外奇蹟", "Up", 2009, 96, [16, 35, 10751, 12], 7.9, "en", ["Pete Docter"], ["Ed Asner", "Jordan Nagai"], ["冒險", "老人", "氣球"], [337], "老先生用上千顆氣球讓房子起飛，意外載著一名童軍男孩前往南美冒險。"],
  [194, "艾蜜莉的異想世界", "Le Fabuleux Destin d'Amélie Poulain", 2001, 122, [35, 10749], 7.9, "fr", ["Jean-Pierre Jeunet"], ["Audrey Tautou", "Mathieu Kassovitz"], ["巴黎", "浪漫", "奇想"], [159], "內向的巴黎女孩決定偷偷幫助身邊的人，卻忘了替自己的幸福努力。"],
  [396535, "屍速列車", "부산행", 2016, 118, [27, 28, 53], 7.8, "ko", ["延尚昊"], ["孔劉", "鄭有美"], ["喪屍", "列車", "父女"], [8], "首爾開往釜山的高鐵上爆發喪屍感染，乘客們為了活命展開車廂間的逃亡。"],
  [378064, "聲之形", "聲の形", 2016, 130, [16, 18, 10749], 8.4, "ja", ["山田尚子"], ["入野自由", "早見沙織"], ["霸凌", "救贖", "青春"], [8], "曾霸凌聽障同學的少年長大後決定找回她，學習面對過去與自己。"],
  [4935, "霍爾的移動城堡", "ハウルの動く城", 2004, 119, [14, 16, 12], 8.4, "ja", ["宮崎駿"], ["倍賞千惠子", "木村拓哉"], ["魔法", "吉卜力", "戰爭"], [8], "被詛咒變成老婆婆的蘇菲，走進魔法師霍爾的移動城堡。"],
  [8392, "龍貓", "となりのトトロ", 1988, 86, [14, 16, 10751], 8.1, "ja", ["宮崎駿"], ["日高法子", "坂本千夏"], ["鄉村", "童年", "吉卜力"], [8], "兩姊妹搬到鄉下，在森林裡遇見了神奇的生物龍貓。"],
  [671, "哈利波特：神秘的魔法石", "Harry Potter and the Philosopher's Stone", 2001, 152, [12, 14], 7.9, "en", ["Chris Columbus"], ["Daniel Radcliffe", "Emma Watson"], ["魔法", "學院", "成長"], [1899], "孤兒哈利在十一歲生日得知自己是巫師，進入霍格華茲魔法學校就讀。"],
  [77338, "逆轉人生", "Intouchables", 2011, 113, [18, 35], 8.3, "fr", ["Olivier Nakache", "Éric Toledano"], ["François Cluzet", "Omar Sy"], ["友情", "真人真事", "溫暖"], [159], "癱瘓的富翁雇用剛出獄的年輕人當看護，兩人意外成為摯友。"],
  [546554, "鋒迴路轉", "Knives Out", 2019, 131, [35, 80, 9648], 7.8, "en", ["Rian Johnson"], ["Daniel Craig", "Ana de Armas"], ["推理", "家族", "偵探"], [119], "知名推理小說家離奇身亡，名偵探調查每個心懷鬼胎的家族成員。"],
  [120467, "歡迎來到布達佩斯大飯店", "The Grand Budapest Hotel", 2014, 99, [35, 18], 8.0, "en", ["Wes Anderson"], ["Ralph Fiennes", "Tony Revolori"], ["對稱美學", "飯店", "冒險"], [337], "傳奇飯店禮賓員與門僮捲入名畫遺產爭奪戰，展開一場荒誕逃亡。"],
  [152601, "雲端情人", "Her", 2013, 126, [10749, 878, 18], 7.8, "en", ["Spike Jonze"], ["Joaquin Phoenix", "Scarlett Johansson"], ["人工智慧", "孤獨", "愛情"], [159], "孤單的代筆作家愛上了擁有溫柔聲音的人工智慧作業系統。"],
  [49047, "地心引力", "Gravity", 2013, 91, [878, 53, 18], 7.2, "en", ["Alfonso Cuarón"], ["Sandra Bullock", "George Clooney"], ["太空", "求生", "一鏡到底"], [1899], "太空梭遭碎片擊毀，兩名太空人在無重力的宇宙中奮力求生。"],
  [37799, "社群網戰", "The Social Network", 2010, 120, [18], 7.4, "en", ["David Fincher"], ["Jesse Eisenberg", "Andrew Garfield"], ["創業", "臉書", "訴訟"], [8], "哈佛學生創立 Facebook，卻在成功後與朋友、合夥人對簿公堂。"],
  [11324, "隔離島", "Shutter Island", 2010, 138, [18, 53, 9648], 8.2, "en", ["Martin Scorsese"], ["Leonardo DiCaprio", "Mark Ruffalo"], ["精神病院", "反轉", "懸疑"], [8], "聯邦探員前往孤島上的精神病院調查失蹤案，真相卻越來越撲朔迷離。"],
  [807, "火線追緝令", "Se7en", 1995, 127, [80, 9648, 53], 8.4, "en", ["David Fincher"], ["Brad Pitt", "Morgan Freeman"], ["連續殺人", "七宗罪", "黑暗"], [1899], "兩名警探追查一名以七宗罪為主題犯案的連續殺人犯。"],
  [19995, "阿凡達", "Avatar", 2009, 162, [28, 12, 14, 878], 7.6, "en", ["James Cameron"], ["Sam Worthington", "Zoe Saldaña"], ["外星", "環保", "3D"], [337], "下半身癱瘓的前海軍陸戰隊員，透過化身潛入潘朵拉星球，卻愛上了當地部族。"],
  [109445, "冰雪奇緣", "Frozen", 2013, 102, [16, 12, 10751, 14], 7.2, "en", ["Chris Buck", "Jennifer Lee"], ["Kristen Bell", "Idina Menzel"], ["姊妹", "歌舞", "迪士尼"], [337], "擁有冰雪魔法的艾莎意外讓王國陷入永冬，妹妹安娜踏上尋找她的旅程。"],
  [269149, "動物方城市", "Zootopia", 2016, 108, [16, 12, 10751, 35], 7.7, "en", ["Byron Howard", "Rich Moore"], ["Ginnifer Goodwin", "Jason Bateman"], ["偵探", "動物", "偏見"], [337], "兔子警官與狐狸騙子聯手，追查動物方城市裡的連續失蹤案。"],
  [508, "愛是您‧愛是我", "Love Actually", 2003, 135, [35, 18, 10749], 7.0, "en", ["Richard Curtis"], ["Hugh Grant", "Emma Thompson"], ["聖誕節", "群像", "倫敦"], [8], "聖誕節前的倫敦，十段關於愛的故事彼此交錯。"],
  [122906, "真愛每一天", "About Time", 2013, 123, [18, 10749, 14], 7.9, "en", ["Richard Curtis"], ["Domhnall Gleeson", "Rachel McAdams"], ["時間旅行", "家人", "溫暖"], [119], "能回到過去的男孩，用這份能力追求真愛，也學會珍惜平凡的每一天。"],
];

function toMovie(r: Row): Movie {
  const [id, title, originalTitle, year, runtime, genres, rating, language, directors, cast, keywords, providers, overview] = r;
  return {
    id,
    title,
    originalTitle,
    year,
    releaseDate: `${year}-01-01`,
    runtime,
    genres,
    overview,
    poster: null,
    rating,
    voteCount: 5000,
    popularity: rating * 10,
    language,
    directors,
    cast,
    keywords,
    providers: providers.map((p) => P[p]).filter(Boolean),
    trailerKey: null,
  };
}

export const DEMO_MOVIES: Movie[] = ROWS.map(toMovie);

/** 示範模式的「院線上映中」清單 */
export const DEMO_NOW_PLAYING_IDS = [872585, 438631, 545611, 546554, 324857, 299534, 19995, 76341];

/** 示範模式的「海外好片」清單（國外上映資訊為示範用途） */
export const DEMO_OVERSEAS: { id: number; country: string; date: string }[] = [
  { id: 152601, country: "US", date: "2026-03-20" },
  { id: 378064, country: "JP", date: "2026-05-02" },
  { id: 396535, country: "KR", date: "2026-07-18" },
  { id: 120467, country: "GB", date: "2026-09-05" },
  { id: 77338, country: "GB", date: "2026-10-10" },
];
