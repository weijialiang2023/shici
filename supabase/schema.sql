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
  delete from public.redemption_history where user_id = uid;
  delete from public.user_subscriptions where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 9. 托管实时语音持久化原子配额与全局预算告警表（仅 service_role / 服务端 RPC 可读写）
create table if not exists public.voice_quota_daily (
  day date not null,
  scope_key text not null,
  session_count integer not null default 0 check (session_count >= 0),
  estimated_cost_cents integer not null default 0 check (estimated_cost_cents >= 0),
  updated_at timestamptz not null default now(),
  primary key (day, scope_key)
);

revoke all on public.voice_quota_daily from public, anon, authenticated;
alter table public.voice_quota_daily enable row level security;

create table if not exists public.voice_budget_alerts (
  id bigserial primary key,
  day date not null,
  alert_level text not null check (alert_level in ('warn_80', 'cap_100')),
  scope text not null check (scope in ('user', 'global')),
  scope_key text not null,
  used_sessions integer not null check (used_sessions >= 0),
  estimated_cost_cents integer not null check (estimated_cost_cents >= 0),
  message text not null,
  created_at timestamptz not null default now(),
  unique (day, alert_level, scope_key)
);

revoke all on public.voice_budget_alerts from public, anon, authenticated;
alter table public.voice_budget_alerts enable row level security;

-- 原子性扣减单用户与全局每日语音会话配额，并写入去重预算告警（使用事务级 advisory lock 防止并发超发）
create or replace function public.consume_voice_session_quota(
  p_user_id uuid,
  p_user_limit integer default 2,
  p_global_limit integer default 200,
  p_cost_cents integer default 15,
  p_global_budget_cents integer default 2000
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_user_key text := 'user:' || p_user_id::text;
  v_global_key text := 'global';
  v_user_count integer := 0;
  v_user_cost integer := 0;
  v_global_count integer := 0;
  v_global_cost integer := 0;
  v_is_pro boolean := false;
  v_effective_limit integer := p_user_limit;
  v_alert_level text := null;
  v_alert_msg text := null;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;

  -- Check active Pro / School membership inside Postgres (cannot be forged by client)
  select exists (
    select 1 from public.user_subscriptions
    where user_id = p_user_id
      and tier in ('pro', 'school_class')
      and status = 'active'
      and (expires_at is null or expires_at > now())
  ) into v_is_pro;

  if v_is_pro then
    v_effective_limit := greatest(p_user_limit, 15);
  end if;

  -- Serialize same-day quota checks atomically across Edge Function isolates
  perform pg_advisory_xact_lock(hashtext('voice_quota_' || v_day::text));

  insert into public.voice_quota_daily (day, scope_key, session_count, estimated_cost_cents)
    values (v_day, v_user_key, 0, 0), (v_day, v_global_key, 0, 0)
    on conflict (day, scope_key) do nothing;

  select session_count, estimated_cost_cents into v_user_count, v_user_cost
    from public.voice_quota_daily where day = v_day and scope_key = v_user_key for update;

  select session_count, estimated_cost_cents into v_global_count, v_global_cost
    from public.voice_quota_daily where day = v_day and scope_key = v_global_key for update;

  if v_user_count >= v_effective_limit then
    v_alert_level := 'cap_100';
    v_alert_msg := '单用户今日托管语音配额已达上限';
    insert into public.voice_budget_alerts (day, alert_level, scope, scope_key, used_sessions, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'user', v_user_key, v_user_count, v_user_cost, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
    return jsonb_build_object(
      'allowed', false, 'reason', 'user_limit',
      'user_count', v_user_count, 'user_limit', v_effective_limit,
      'is_pro', v_is_pro,
      'global_count', v_global_count, 'global_limit', p_global_limit,
      'global_cost_cents', v_global_cost, 'global_budget_cents', p_global_budget_cents,
      'alert_level', v_alert_level, 'alert_message', v_alert_msg
    );
  end if;

  if v_global_count >= p_global_limit or (v_global_cost + p_cost_cents) > p_global_budget_cents then
    v_alert_level := 'cap_100';
    v_alert_msg := '全局今日托管语音预算/会话数已达上限，已自动熔断';
    insert into public.voice_budget_alerts (day, alert_level, scope, scope_key, used_sessions, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'global', v_global_key, v_global_count, v_global_cost, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
    return jsonb_build_object(
      'allowed', false, 'reason', 'global_budget',
      'user_count', v_user_count, 'user_limit', v_effective_limit,
      'is_pro', v_is_pro,
      'global_count', v_global_count, 'global_limit', p_global_limit,
      'global_cost_cents', v_global_cost, 'global_budget_cents', p_global_budget_cents,
      'alert_level', v_alert_level, 'alert_message', v_alert_msg
    );
  end if;

  v_user_count := v_user_count + 1;
  v_user_cost := v_user_cost + p_cost_cents;
  v_global_count := v_global_count + 1;
  v_global_cost := v_global_cost + p_cost_cents;

  update public.voice_quota_daily
    set session_count = v_user_count, estimated_cost_cents = v_user_cost, updated_at = now()
    where day = v_day and scope_key = v_user_key;

  update public.voice_quota_daily
    set session_count = v_global_count, estimated_cost_cents = v_global_cost, updated_at = now()
    where day = v_day and scope_key = v_global_key;

  if (v_global_count * 10 >= p_global_limit * 8) or (v_global_cost * 10 >= p_global_budget_cents * 8) then
    v_alert_level := 'warn_80';
    v_alert_msg := '全局今日托管语音用量/预算已达到 80% 预警线';
    insert into public.voice_budget_alerts (day, alert_level, scope, scope_key, used_sessions, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'global', v_global_key, v_global_count, v_global_cost, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
  end if;

  return jsonb_build_object(
    'allowed', true, 'reason', 'ok',
    'user_count', v_user_count, 'user_limit', v_effective_limit,
    'is_pro', v_is_pro,
    'global_count', v_global_count, 'global_limit', p_global_limit,
    'global_cost_cents', v_global_cost, 'global_budget_cents', p_global_budget_cents,
    'alert_level', v_alert_level, 'alert_message', v_alert_msg
  );
end;
$$;

revoke all on function public.consume_voice_session_quota(uuid, integer, integer, integer, integer) from public, anon, authenticated;

-- 10. 商业化会员体系、激活码兑换与托管 AI 对话分级原子配额
create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro', 'school_class')),
  plan_id text not null default 'free' check (plan_id in ('free', 'pro_monthly', 'pro_semester', 'pro_yearly', 'school_class')),
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled')),
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  source text not null default 'redeem_code',
  updated_at timestamptz not null default now()
);

-- 客户端对会员表严格只读（禁止用户自行篡改会员等级或到期时间）
revoke all on public.user_subscriptions from public, anon, authenticated;
grant select on public.user_subscriptions to authenticated;
alter table public.user_subscriptions enable row level security;

drop policy if exists "sub_select_own" on public.user_subscriptions;
create policy "sub_select_own" on public.user_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.redemption_codes (
  code text primary key check (char_length(code) between 6 and 64),
  plan_id text not null check (plan_id in ('pro_monthly', 'pro_semester', 'pro_yearly', 'school_class')),
  tier text not null default 'pro' check (tier in ('pro', 'school_class')),
  duration_days integer not null check (duration_days between 1 and 1095),
  max_uses integer not null default 1 check (max_uses >= 1),
  used_count integer not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now()
);

revoke all on public.redemption_codes from public, anon, authenticated;
alter table public.redemption_codes enable row level security;

create table if not exists public.redemption_history (
  id bigserial primary key,
  code text not null references public.redemption_codes(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  duration_days integer not null,
  redeemed_at timestamptz not null default now(),
  unique (code, user_id)
);

revoke all on public.redemption_history from public, anon, authenticated;
grant select on public.redemption_history to authenticated;
alter table public.redemption_history enable row level security;

drop policy if exists "redemption_history_select_own" on public.redemption_history;
create policy "redemption_history_select_own" on public.redemption_history
  for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.roleplay_chat_quota_daily (
  day date not null,
  scope_key text not null,
  turn_count integer not null default 0 check (turn_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (day, scope_key)
);

revoke all on public.roleplay_chat_quota_daily from public, anon, authenticated;
alter table public.roleplay_chat_quota_daily enable row level security;

-- 查询当前登录用户的会员状态与今日托管 AI 剩余额度
create or replace function public.get_my_membership_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_day date := (now() at time zone 'utc')::date;
  v_user_key text;
  v_sub record;
  v_is_pro boolean := false;
  v_tier text := 'free';
  v_plan_id text := 'free';
  v_status text := 'active';
  v_expires_at timestamptz := null;
  v_voice_used integer := 0;
  v_chat_used integer := 0;
  v_voice_limit integer := 2;
  v_chat_limit integer := 3;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  v_user_key := 'user:' || uid::text;

  select tier, plan_id, status, expires_at into v_sub
    from public.user_subscriptions
    where user_id = uid;

  if found then
    v_expires_at := v_sub.expires_at;
    if v_sub.tier in ('pro', 'school_class')
       and v_sub.status = 'active'
       and (v_sub.expires_at is null or v_sub.expires_at > now()) then
      v_is_pro := true;
      v_tier := v_sub.tier;
      v_plan_id := v_sub.plan_id;
      v_status := 'active';
      v_voice_limit := case when v_sub.tier = 'school_class' then 10 else 15 end;
      v_chat_limit := 50;
    else
      v_status := case when v_sub.expires_at is not null and v_sub.expires_at <= now() then 'expired' else v_sub.status end;
    end if;
  end if;

  select coalesce(session_count, 0) into v_voice_used
    from public.voice_quota_daily
    where day = v_day and scope_key = v_user_key;

  select coalesce(turn_count, 0) into v_chat_used
    from public.roleplay_chat_quota_daily
    where day = v_day and scope_key = v_user_key;

  return jsonb_build_object(
    'tier', v_tier,
    'plan_id', v_plan_id,
    'status', v_status,
    'expires_at', v_expires_at,
    'is_pro', v_is_pro,
    'daily_voice_used', coalesce(v_voice_used, 0),
    'daily_voice_limit', v_voice_limit,
    'daily_chat_used', coalesce(v_chat_used, 0),
    'daily_chat_limit', v_chat_limit
  );
end;
$$;

revoke all on function public.get_my_membership_status() from public, anon;
grant execute on function public.get_my_membership_status() to authenticated;

-- 原子性兑换会员激活码（支持叠加时长、防并发刷码、防重复使用）
create or replace function public.redeem_membership_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_row record;
  v_existing record;
  v_base_time timestamptz := now();
  v_new_expires timestamptz;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', '请先登录账号后再兑换会员激活码。');
  end if;

  if char_length(v_code) < 6 then
    return jsonb_build_object('ok', false, 'error', '激活码格式不正确，请检查后重试。');
  end if;

  perform pg_advisory_xact_lock(hashtext('redeem_' || v_code));

  select code, plan_id, tier, duration_days, max_uses, used_count, expires_at
    into v_row
    from public.redemption_codes
    where code = v_code
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '激活码不存在，请核对是否输入有误。');
  end if;

  if v_row.expires_at is not null and v_row.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', '该激活码已过期。');
  end if;

  if v_row.used_count >= v_row.max_uses then
    return jsonb_build_object('ok', false, 'error', '该激活码已被使用完毕。');
  end if;

  if exists (
    select 1 from public.redemption_history where code = v_code and user_id = uid
  ) then
    return jsonb_build_object('ok', false, 'error', '你已兑换过该激活码，无需重复使用。');
  end if;

  select tier, expires_at, status into v_existing
    from public.user_subscriptions
    where user_id = uid
    for update;

  if found and v_existing.status = 'active' and v_existing.expires_at is not null and v_existing.expires_at > now() then
    v_base_time := v_existing.expires_at;
  end if;

  v_new_expires := v_base_time + make_interval(days => v_row.duration_days);

  update public.redemption_codes
    set used_count = used_count + 1
    where code = v_code;

  insert into public.redemption_history (code, user_id, plan_id, duration_days)
    values (v_code, uid, v_row.plan_id, v_row.duration_days);

  insert into public.user_subscriptions (user_id, tier, plan_id, status, started_at, expires_at, source, updated_at)
    values (uid, v_row.tier, v_row.plan_id, 'active', now(), v_new_expires, 'redeem_code', now())
    on conflict (user_id) do update set
      tier = excluded.tier,
      plan_id = excluded.plan_id,
      status = 'active',
      expires_at = excluded.expires_at,
      source = 'redeem_code',
      updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'tier', v_row.tier,
    'plan_id', v_row.plan_id,
    'duration_days', v_row.duration_days,
    'expires_at', v_new_expires
  );
end;
$$;

revoke all on function public.redeem_membership_code(text) from public, anon;
grant execute on function public.redeem_membership_code(text) to authenticated;

create table if not exists public.roleplay_usage_alerts (
  id bigserial primary key,
  day date not null,
  alert_level text not null check (alert_level in ('global_50', 'global_80', 'global_100', 'pro_heavy_80', 'pro_cap_100')),
  scope text not null check (scope in ('user', 'global')),
  scope_key text not null,
  tier text not null default 'free',
  used_turns integer not null check (used_turns >= 0),
  limit_turns integer not null check (limit_turns >= 0),
  estimated_cost_cents integer not null default 0 check (estimated_cost_cents >= 0),
  message text not null,
  created_at timestamptz not null default now(),
  unique (day, alert_level, scope_key)
);

revoke all on public.roleplay_usage_alerts from public, anon, authenticated;
alter table public.roleplay_usage_alerts enable row level security;

-- 仅服务端调用：校验用户当前是否为有效 Pro / 班级会员（用于神经语音 TTS 等成本控制）
create or replace function public.check_user_is_pro(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_subscriptions
    where user_id = p_user_id
      and tier in ('pro', 'school_class')
      and status = 'active'
      and (expires_at is null or expires_at > now())
  );
$$;

revoke all on function public.check_user_is_pro(uuid) from public, anon, authenticated;

-- 原子性扣减托管口语对话轮次配额与去重成本告警（仅 service_role / Edge Function 调用）
create or replace function public.consume_roleplay_chat_quota(
  p_user_id uuid default null,
  p_guest_key text default null,
  p_free_limit integer default 3,
  p_pro_limit integer default 50,
  p_guest_limit integer default 1,
  p_global_limit integer default 3000
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_scope_key text;
  v_global_key text := 'global';
  v_tier text := 'guest';
  v_limit integer := p_guest_limit;
  v_used integer := 0;
  v_global_used integer := 0;
  v_is_pro boolean := false;
  v_alert_level text := null;
  v_alert_msg text := null;
  v_est_cost_cents integer := 0;
begin
  if p_user_id is not null then
    v_scope_key := 'user:' || p_user_id::text;
    select exists (
      select 1 from public.user_subscriptions
      where user_id = p_user_id
        and tier in ('pro', 'school_class')
        and status = 'active'
        and (expires_at is null or expires_at > now())
    ) into v_is_pro;

    if v_is_pro then
      v_tier := 'pro';
      v_limit := p_pro_limit;
    else
      v_tier := 'free';
      v_limit := p_free_limit;
    end if;
  elsif coalesce(trim(p_guest_key), '') <> '' then
    v_scope_key := 'guest:' || left(trim(p_guest_key), 64);
    v_tier := 'guest';
    v_limit := p_guest_limit;
  else
    raise exception 'p_user_id or p_guest_key is required';
  end if;

  perform pg_advisory_xact_lock(hashtext('chat_quota_' || v_day::text));

  insert into public.roleplay_chat_quota_daily (day, scope_key, turn_count)
    values (v_day, v_scope_key, 0), (v_day, v_global_key, 0)
    on conflict (day, scope_key) do nothing;

  select turn_count into v_used
    from public.roleplay_chat_quota_daily where day = v_day and scope_key = v_scope_key for update;

  select turn_count into v_global_used
    from public.roleplay_chat_quota_daily where day = v_day and scope_key = v_global_key for update;

  if v_used >= v_limit then
    if v_tier = 'pro' then
      v_alert_level := 'pro_cap_100';
      v_alert_msg := '重度 Pro 用户今日口语轮次已触顶（' || v_used || '/' || v_limit || '）';
      v_est_cost_cents := v_used * 4;
      insert into public.roleplay_usage_alerts (day, alert_level, scope, scope_key, tier, used_turns, limit_turns, estimated_cost_cents, message)
        values (v_day, v_alert_level, 'user', v_scope_key, v_tier, v_used, v_limit, v_est_cost_cents, v_alert_msg)
        on conflict (day, alert_level, scope_key) do nothing;
    end if;
    return jsonb_build_object(
      'allowed', false, 'reason', 'user_limit',
      'tier', v_tier, 'used', v_used, 'limit', v_limit,
      'global_used', v_global_used, 'global_limit', p_global_limit,
      'alert_level', v_alert_level, 'alert_message', v_alert_msg
    );
  end if;

  if v_global_used >= p_global_limit then
    v_alert_level := 'global_100';
    v_alert_msg := '全站今日托管口语轮次已达硬上限（' || v_global_used || '/' || p_global_limit || '），已自动熔断';
    v_est_cost_cents := v_global_used * 3;
    insert into public.roleplay_usage_alerts (day, alert_level, scope, scope_key, tier, used_turns, limit_turns, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'global', v_global_key, 'global', v_global_used, p_global_limit, v_est_cost_cents, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
    return jsonb_build_object(
      'allowed', false, 'reason', 'global_limit',
      'tier', v_tier, 'used', v_used, 'limit', v_limit,
      'global_used', v_global_used, 'global_limit', p_global_limit,
      'alert_level', v_alert_level, 'alert_message', v_alert_msg
    );
  end if;

  v_used := v_used + 1;
  v_global_used := v_global_used + 1;

  update public.roleplay_chat_quota_daily
    set turn_count = v_used, updated_at = now()
    where day = v_day and scope_key = v_scope_key;

  update public.roleplay_chat_quota_daily
    set turn_count = v_global_used, updated_at = now()
    where day = v_day and scope_key = v_global_key;

  -- 去重成本与重度用户预警
  if v_tier = 'pro' and v_used * 10 >= v_limit * 8 then
    v_alert_level := 'pro_heavy_80';
    v_alert_msg := 'Pro 用户今日用量已达 80%（' || v_used || '/' || v_limit || '），请关注单客成本';
    v_est_cost_cents := v_used * 4;
    insert into public.roleplay_usage_alerts (day, alert_level, scope, scope_key, tier, used_turns, limit_turns, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'user', v_scope_key, v_tier, v_used, v_limit, v_est_cost_cents, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
  end if;

  if v_global_used * 10 >= p_global_limit * 8 then
    v_alert_level := 'global_80';
    v_alert_msg := '全站今日托管口语用量已达 80% 预警线（' || v_global_used || '/' || p_global_limit || '）';
    v_est_cost_cents := v_global_used * 3;
    insert into public.roleplay_usage_alerts (day, alert_level, scope, scope_key, tier, used_turns, limit_turns, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'global', v_global_key, 'global', v_global_used, p_global_limit, v_est_cost_cents, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
  elsif v_global_used * 2 >= p_global_limit then
    v_alert_level := 'global_50';
    v_alert_msg := '全站今日托管口语用量已达 50%（' || v_global_used || '/' || p_global_limit || '）';
    v_est_cost_cents := v_global_used * 3;
    insert into public.roleplay_usage_alerts (day, alert_level, scope, scope_key, tier, used_turns, limit_turns, estimated_cost_cents, message)
      values (v_day, v_alert_level, 'global', v_global_key, 'global', v_global_used, p_global_limit, v_est_cost_cents, v_alert_msg)
      on conflict (day, alert_level, scope_key) do nothing;
  end if;

  return jsonb_build_object(
    'allowed', true, 'reason', 'ok',
    'tier', v_tier, 'used', v_used, 'limit', v_limit,
    'global_used', v_global_used, 'global_limit', p_global_limit,
    'alert_level', v_alert_level, 'alert_message', v_alert_msg
  );
end;
$$;

revoke all on function public.consume_roleplay_chat_quota(uuid, text, integer, integer, integer, integer) from public, anon, authenticated;

-- 11. 隐私优先第一方漏斗统计与单词纠错闭环（无第三方追踪，符合 NSPrivacyTracking = false）
create table if not exists public.product_events (
  id bigserial primary key,
  day date not null default (now() at time zone 'utc')::date,
  session_id text not null check (char_length(session_id) between 4 and 64),
  event_name text not null check (
    event_name in (
      'landing_visit',
      'app_enter',
      'study_round_complete',
      'pro_modal_open',
      'pro_checkout_click',
      'report_modal_open',
      'report_print',
      'word_report_submit'
    )
  ),
  platform text not null default 'web' check (platform in ('web', 'ios', 'desktop')),
  meta jsonb not null default '{}'::jsonb,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_events_day_name on public.product_events (day, event_name);
create index if not exists idx_product_events_session_day on public.product_events (session_id, day);

revoke all on public.product_events from public, anon, authenticated;
grant insert on public.product_events to anon, authenticated;
alter table public.product_events enable row level security;

drop policy if exists "product_events_insert_anon_or_own" on public.product_events;
create policy "product_events_insert_anon_or_own" on public.product_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

create table if not exists public.word_feedback (
  id bigserial primary key,
  word_id text not null check (char_length(word_id) between 1 and 120),
  word_text text not null check (char_length(word_text) between 1 and 120),
  book_id text not null default '' check (char_length(book_id) <= 80),
  subject text not null check (subject in ('english', 'wenyan')),
  category text not null check (category in ('meaning', 'example', 'phonetic', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  contact text not null default '' check (char_length(contact) <= 120),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'fixed', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_word_feedback_status_created on public.word_feedback (status, created_at desc);
create index if not exists idx_word_feedback_word_id on public.word_feedback (word_id);

revoke all on public.word_feedback from public, anon, authenticated;
grant insert on public.word_feedback to anon, authenticated;
grant select on public.word_feedback to authenticated;
alter table public.word_feedback enable row level security;

drop policy if exists "word_feedback_insert_open" on public.word_feedback;
create policy "word_feedback_insert_open" on public.word_feedback
  for insert to anon, authenticated
  with check (
    status = 'open'
    and (user_id is null or user_id = (select auth.uid()))
  );

drop policy if exists "word_feedback_select_own" on public.word_feedback;
create policy "word_feedback_select_own" on public.word_feedback
  for select to authenticated
  using ((select auth.uid()) = user_id);
