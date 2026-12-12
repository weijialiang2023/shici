-- 拾词 v2.0 Supabase Postgres 数据库建表与 RLS 行级安全策略
-- 在 Supabase Dashboard -> SQL Editor 中执行即可完成初始化

-- 1. 用户学习进度表（SM-2 / 间隔重复状态）
create table if not exists public.user_word_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  book_id text not null,
  state text not null check (state in ('new', 'learning', 'review', 'mastered')),
  reps integer not null default 0,
  lapses integer not null default 0,
  ease_factor double precision not null default 2.5,
  interval_days integer not null default 0,
  due_at timestamptz not null,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

create index if not exists idx_user_word_progress_updated
  on public.user_word_progress (user_id, updated_at desc);

create index if not exists idx_user_word_progress_due
  on public.user_word_progress (user_id, book_id, due_at);

-- 2. 生词本 / 收藏与错词表
create table if not exists public.user_vocab_book (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  book_id text not null,
  is_favorite boolean not null default false,
  is_mistake boolean not null default false,
  mistake_count integer not null default 0,
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

create index if not exists idx_user_vocab_book_updated
  on public.user_vocab_book (user_id, updated_at desc);

-- 3. 每日学习日志表（热力图与记忆曲线统计）
create table if not exists public.user_study_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  date_key text not null,
  learned_count integer not null default 0,
  reviewed_count integer not null default 0,
  again_count integer not null default 0,
  hard_count integer not null default 0,
  good_count integer not null default 0,
  easy_count integer not null default 0,
  seconds integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, date_key)
);

create index if not exists idx_user_study_logs_updated
  on public.user_study_logs (user_id, updated_at desc);

-- 4. 启用严格 RLS 行级安全策略（仅允许用户读写自己的数据）
alter table public.user_word_progress enable row level security;
alter table public.user_vocab_book enable row level security;
alter table public.user_study_logs enable row level security;

-- user_word_progress policies
drop policy if exists "progress_select_own" on public.user_word_progress;
create policy "progress_select_own" on public.user_word_progress
  for select using (auth.uid() = user_id);

drop policy if exists "progress_insert_own" on public.user_word_progress;
create policy "progress_insert_own" on public.user_word_progress
  for insert with check (auth.uid() = user_id);

drop policy if exists "progress_update_own" on public.user_word_progress;
create policy "progress_update_own" on public.user_word_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "progress_delete_own" on public.user_word_progress;
create policy "progress_delete_own" on public.user_word_progress
  for delete using (auth.uid() = user_id);

-- user_vocab_book policies
drop policy if exists "vocab_select_own" on public.user_vocab_book;
create policy "vocab_select_own" on public.user_vocab_book
  for select using (auth.uid() = user_id);

drop policy if exists "vocab_insert_own" on public.user_vocab_book;
create policy "vocab_insert_own" on public.user_vocab_book
  for insert with check (auth.uid() = user_id);

drop policy if exists "vocab_update_own" on public.user_vocab_book;
create policy "vocab_update_own" on public.user_vocab_book
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "vocab_delete_own" on public.user_vocab_book;
create policy "vocab_delete_own" on public.user_vocab_book
  for delete using (auth.uid() = user_id);

-- user_study_logs policies
drop policy if exists "logs_select_own" on public.user_study_logs;
create policy "logs_select_own" on public.user_study_logs
  for select using (auth.uid() = user_id);

drop policy if exists "logs_insert_own" on public.user_study_logs;
create policy "logs_insert_own" on public.user_study_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "logs_update_own" on public.user_study_logs;
create policy "logs_update_own" on public.user_study_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "logs_delete_own" on public.user_study_logs;
create policy "logs_delete_own" on public.user_study_logs
  for delete using (auth.uid() = user_id);
