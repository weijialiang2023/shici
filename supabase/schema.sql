-- 拾词 v2.0 Supabase Postgres 数据库建表与 RLS 行级安全策略（幂等可重复执行）
-- 在 Supabase Dashboard -> SQL Editor 中执行即可完成初始化或无损升级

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
  server_synced_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

alter table public.user_word_progress
  add column if not exists server_synced_at timestamptz not null default now();

create index if not exists idx_user_word_progress_updated
  on public.user_word_progress (user_id, updated_at desc);

create index if not exists idx_user_word_progress_server_synced
  on public.user_word_progress (user_id, server_synced_at asc);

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
  favorite_updated_at timestamptz,
  mistake_updated_at timestamptz,
  note_updated_at timestamptz,
  updated_at timestamptz not null default now(),
  server_synced_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

alter table public.user_vocab_book
  add column if not exists server_synced_at timestamptz not null default now(),
  add column if not exists favorite_updated_at timestamptz,
  add column if not exists mistake_updated_at timestamptz,
  add column if not exists note_updated_at timestamptz;

create index if not exists idx_user_vocab_book_updated
  on public.user_vocab_book (user_id, updated_at desc);

create index if not exists idx_user_vocab_book_server_synced
  on public.user_vocab_book (user_id, server_synced_at asc);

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
  server_synced_at timestamptz not null default now(),
  primary key (user_id, date_key)
);

alter table public.user_study_logs
  add column if not exists server_synced_at timestamptz not null default now();

create index if not exists idx_user_study_logs_updated
  on public.user_study_logs (user_id, updated_at desc);

create index if not exists idx_user_study_logs_server_synced
  on public.user_study_logs (user_id, server_synced_at asc);

-- 4. 字段长度与数值范围安全约束（幂等添加，防止脏数据与存储滥用）
do $$
begin
  alter table public.user_word_progress
    add constraint chk_progress_word_id_len check (char_length(word_id) between 1 and 128),
    add constraint chk_progress_book_id_len check (char_length(book_id) between 1 and 64),
    add constraint chk_progress_non_neg check (reps >= 0 and lapses >= 0 and interval_days >= 0),
    add constraint chk_progress_ease check (ease_factor >= 1.3 and ease_factor <= 4.0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_vocab_book
    add constraint chk_vocab_word_id_len check (char_length(word_id) between 1 and 128),
    add constraint chk_vocab_book_id_len check (char_length(book_id) between 1 and 64),
    add constraint chk_vocab_note_len check (char_length(note) <= 2000),
    add constraint chk_vocab_mistake_non_neg check (mistake_count >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_study_logs
    add constraint chk_logs_date_key_fmt check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
    add constraint chk_logs_counts_non_neg check (
      learned_count >= 0 and reviewed_count >= 0 and
      again_count >= 0 and hard_count >= 0 and
      good_count >= 0 and easy_count >= 0 and seconds >= 0
    );
exception when duplicate_object then null;
end $$;

-- 5. 服务端权威入库时间戳触发器（隔离客户端时钟偏差，避免双端离线增量游标漏拉）
create or replace function public.touch_server_synced_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_synced_at := now();
  return new;
end;
$$;

drop trigger if exists trg_progress_server_synced_at on public.user_word_progress;
create trigger trg_progress_server_synced_at
  before insert or update on public.user_word_progress
  for each row execute function public.touch_server_synced_at();

drop trigger if exists trg_vocab_server_synced_at on public.user_vocab_book;
create trigger trg_vocab_server_synced_at
  before insert or update on public.user_vocab_book
  for each row execute function public.touch_server_synced_at();

drop trigger if exists trg_logs_server_synced_at on public.user_study_logs;
create trigger trg_logs_server_synced_at
  before insert or update on public.user_study_logs
  for each row execute function public.touch_server_synced_at();

-- 6. 撤销匿名角色权限并启用严格 RLS 行级安全策略（仅允许已认证用户读写自己的数据）
revoke all on public.user_word_progress, public.user_vocab_book, public.user_study_logs from anon;
grant select, insert, update, delete on public.user_word_progress, public.user_vocab_book, public.user_study_logs to authenticated;

alter table public.user_word_progress enable row level security;
alter table public.user_vocab_book enable row level security;
alter table public.user_study_logs enable row level security;

-- user_word_progress policies
drop policy if exists "progress_select_own" on public.user_word_progress;
create policy "progress_select_own" on public.user_word_progress
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "progress_insert_own" on public.user_word_progress;
create policy "progress_insert_own" on public.user_word_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "progress_update_own" on public.user_word_progress;
create policy "progress_update_own" on public.user_word_progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "progress_delete_own" on public.user_word_progress;
create policy "progress_delete_own" on public.user_word_progress
  for delete to authenticated using ((select auth.uid()) = user_id);

-- user_vocab_book policies
drop policy if exists "vocab_select_own" on public.user_vocab_book;
create policy "vocab_select_own" on public.user_vocab_book
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "vocab_insert_own" on public.user_vocab_book;
create policy "vocab_insert_own" on public.user_vocab_book
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "vocab_update_own" on public.user_vocab_book;
create policy "vocab_update_own" on public.user_vocab_book
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "vocab_delete_own" on public.user_vocab_book;
create policy "vocab_delete_own" on public.user_vocab_book
  for delete to authenticated using ((select auth.uid()) = user_id);

-- user_study_logs policies
drop policy if exists "logs_select_own" on public.user_study_logs;
create policy "logs_select_own" on public.user_study_logs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "logs_insert_own" on public.user_study_logs;
create policy "logs_insert_own" on public.user_study_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "logs_update_own" on public.user_study_logs;
create policy "logs_update_own" on public.user_study_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "logs_delete_own" on public.user_study_logs;
create policy "logs_delete_own" on public.user_study_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 7. 情景口语用户 API 配置表（登录后跨设备/重登自动恢复，严格仅本人可读写）
create table if not exists public.user_roleplay_configs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  config jsonb not null,
  updated_at timestamptz not null default now(),
  server_synced_at timestamptz not null default now(),
  constraint chk_roleplay_config_size check (pg_column_size(config) <= 16384)
);

drop trigger if exists trg_roleplay_config_server_synced_at on public.user_roleplay_configs;
create trigger trg_roleplay_config_server_synced_at
  before insert or update on public.user_roleplay_configs
  for each row execute function public.touch_server_synced_at();

revoke all on public.user_roleplay_configs from anon;
grant select, insert, update, delete on public.user_roleplay_configs to authenticated;

alter table public.user_roleplay_configs enable row level security;

drop policy if exists "roleplay_config_select_own" on public.user_roleplay_configs;
create policy "roleplay_config_select_own" on public.user_roleplay_configs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "roleplay_config_insert_own" on public.user_roleplay_configs;
create policy "roleplay_config_insert_own" on public.user_roleplay_configs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "roleplay_config_update_own" on public.user_roleplay_configs;
create policy "roleplay_config_update_own" on public.user_roleplay_configs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "roleplay_config_delete_own" on public.user_roleplay_configs;
create policy "roleplay_config_delete_own" on public.user_roleplay_configs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 8. 自助注销账号与彻底清除云端数据 RPC（仅允许已认证用户注销本人账号）
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  delete from public.user_word_progress where user_id = uid;
  delete from public.user_vocab_book where user_id = uid;
  delete from public.user_study_logs where user_id = uid;
  delete from public.user_roleplay_configs where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
