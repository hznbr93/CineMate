-- CineMate 資料庫結構（在 Supabase SQL Editor 執行一次）
-- MVP 以一列 JSON 儲存每位使用者的口味、評分、片單與主題設定。

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "讀取自己的資料" on public.profiles;
create policy "讀取自己的資料" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "新增自己的資料" on public.profiles;
create policy "新增自己的資料" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "更新自己的資料" on public.profiles;
create policy "更新自己的資料" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "刪除自己的資料" on public.profiles;
create policy "刪除自己的資料" on public.profiles
  for delete using (auth.uid() = id);
