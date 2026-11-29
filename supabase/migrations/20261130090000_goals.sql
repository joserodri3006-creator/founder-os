-- Zielmanagement: versionierte Ziele pro Venture/Kennzahl und manuelle Ist-Snapshots.
create table if not exists public.venture_goals (
  id uuid primary key default gen_random_uuid(),
  venture public.venture not null,
  parent_goal_id uuid references public.venture_goals(id) on delete set null,
  name text not null,
  metric_key text not null,
  period_type text not null check (period_type in ('week', 'month', 'quarter', 'year')),
  period_start date not null,
  period_end date not null,
  target_value numeric(14,2) not null,
  unit text not null default 'count',
  direction text not null default 'at_least' check (direction in ('at_least', 'at_most')),
  source_mode text not null default 'automatic' check (source_mode in ('automatic', 'manual')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table if not exists public.goal_actuals (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.venture_goals(id) on delete cascade,
  actual_value numeric(14,2) not null,
  source_type text not null default 'manual' check (source_type in ('manual', 'automatic')),
  source_status text not null default 'ready' check (source_status in ('ready', 'no_data', 'missing', 'error')),
  measured_at timestamptz not null default now(),
  measurement_day date not null default current_date,
  source_updated_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  unique (goal_id, measurement_day)
);

create index if not exists venture_goals_venture_period_idx
  on public.venture_goals (venture, period_start desc, period_end desc);
create index if not exists venture_goals_parent_idx
  on public.venture_goals (parent_goal_id);
create index if not exists venture_goals_metric_idx
  on public.venture_goals (venture, metric_key, period_type, period_start desc);
create index if not exists goal_actuals_goal_measured_idx
  on public.goal_actuals (goal_id, measured_at desc);

alter table public.venture_goals enable row level security;
alter table public.goal_actuals enable row level security;

drop policy if exists venture_goals_select on public.venture_goals;
create policy venture_goals_select on public.venture_goals for select using (private.current_user_has_venture(venture::text));
drop policy if exists venture_goals_insert on public.venture_goals;
create policy venture_goals_insert on public.venture_goals for insert with check (private.current_user_has_venture(venture::text));
drop policy if exists venture_goals_update on public.venture_goals;
create policy venture_goals_update on public.venture_goals for update using (private.current_user_has_venture(venture::text)) with check (private.current_user_has_venture(venture::text));
drop policy if exists venture_goals_delete on public.venture_goals;
create policy venture_goals_delete on public.venture_goals for delete using (private.current_user_has_venture(venture::text));

drop policy if exists goal_actuals_select on public.goal_actuals;
create policy goal_actuals_select on public.goal_actuals for select using (exists (select 1 from public.venture_goals g where g.id = goal_id and private.current_user_has_venture(g.venture::text)));
drop policy if exists goal_actuals_insert on public.goal_actuals;
create policy goal_actuals_insert on public.goal_actuals for insert with check (exists (select 1 from public.venture_goals g where g.id = goal_id and private.current_user_has_venture(g.venture::text)));
drop policy if exists goal_actuals_delete on public.goal_actuals;
create policy goal_actuals_delete on public.goal_actuals for delete using (exists (select 1 from public.venture_goals g where g.id = goal_id and private.current_user_has_venture(g.venture::text)));

create or replace function public.goal_metric_value(
  p_venture text,
  p_metric_key text,
  p_period_start date,
  p_period_end date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_venture public.venture;
  v_value numeric := 0;
  v_rows bigint := 0;
  v_updated timestamptz;
  v_key text := lower(trim(p_metric_key));
begin
  if (select auth.uid()) is null then raise exception 'authentication required'; end if;
  begin v_venture := p_venture::public.venture;
  exception when invalid_text_representation then raise exception 'unknown venture'; end;
  if not private.current_user_has_venture(v_venture::text) then raise exception 'access denied'; end if;
  if p_period_end < p_period_start then raise exception 'invalid goal period'; end if;

  case v_key
    when 'new_leads' then
      select count(*), count(*)::numeric, max(l.created_at) into v_rows, v_value, v_updated from public.leads l where l.venture = v_venture and l.created_at >= p_period_start and l.created_at < p_period_end + 1;
    when 'won_leads' then
      select count(*), count(*)::numeric, max(l.won_at) into v_rows, v_value, v_updated from public.leads l where l.venture = v_venture and l.won_at >= p_period_start and l.won_at < p_period_end + 1;
    when 'customers_created' then
      select count(*), count(*)::numeric, max(c.created_at) into v_rows, v_value, v_updated from public.customers c where c.venture = v_venture and c.created_at >= p_period_start and c.created_at < p_period_end + 1;
    when 'orders' then
      select count(*), count(*)::numeric, max(o.created_at) into v_rows, v_value, v_updated from public.orders o where o.venture = v_venture and o.created_at >= p_period_start and o.created_at < p_period_end + 1;
    when 'order_value' then
      select count(*), coalesce(sum(o.value), 0), max(o.created_at) into v_rows, v_value, v_updated from public.orders o where o.venture = v_venture and o.created_at >= p_period_start and o.created_at < p_period_end + 1;
    when 'income' then
      select count(*), coalesce(sum(f.amount), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture and f.type = 'einnahme' and f.entry_date between p_period_start and p_period_end;
    when 'expense' then
      select count(*), coalesce(sum(f.amount), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture and f.type = 'ausgabe' and f.entry_date between p_period_start and p_period_end;
    when 'balance' then
      select count(*), coalesce(sum(case when f.type = 'einnahme' then f.amount when f.type = 'ausgabe' then -f.amount else 0 end), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture and f.entry_date between p_period_start and p_period_end;
    when 'active_products' then
      select count(*), count(*) filter (where p.status = 'active')::numeric, max(p.updated_at) into v_rows, v_value, v_updated from public.products p where p.venture = v_venture;
    when 'open_tasks' then
      select count(*), count(*) filter (where t.status = 'open')::numeric, max(t.updated_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture and t.created_at < p_period_end + 1;
    when 'completed_tasks' then
      select count(*), count(*)::numeric, max(t.completed_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture and t.status = 'done' and t.completed_at >= p_period_start and t.completed_at < p_period_end + 1;
    when 'overdue_tasks' then
      select count(*), count(*)::numeric, max(t.updated_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture and t.status = 'open' and t.due_date < p_period_end and t.due_date is not null;
    when 'agent_runs' then
      select count(*), count(*)::numeric, max(r.started_at) into v_rows, v_value, v_updated from public.agent_runs r join public.agent_registry a on a.id = r.agent_id where coalesce(a.venture, case when a.scope_type = 'venture' then a.scope_id end) = v_venture::text and r.started_at >= p_period_start and r.started_at < p_period_end + 1;
    when 'failed_agent_runs' then
      select count(*), count(*)::numeric, max(r.started_at) into v_rows, v_value, v_updated from public.agent_runs r join public.agent_registry a on a.id = r.agent_id where coalesce(a.venture, case when a.scope_type = 'venture' then a.scope_id end) = v_venture::text and r.status = 'error' and r.started_at >= p_period_start and r.started_at < p_period_end + 1;
    else raise exception 'unsupported goal metric: %', p_metric_key;
  end case;

  return jsonb_build_object(
    'value', v_value,
    'status', case when v_rows > 0 then 'ready' else 'no_data' end,
    'rows', v_rows,
    'updated_at', v_updated,
    'source_type', 'automatic'
  );
end;
$$;

comment on table public.venture_goals is 'Versioned venture goals. One row is one metric target for one historical period.';
comment on table public.goal_actuals is 'Daily manual and automatic actual-value snapshots for goals, retaining historical results and source status.';
comment on function public.goal_metric_value(text, text, date, date) is 'Authenticated, venture-scoped automatic actual-value calculation for goal metrics.';
