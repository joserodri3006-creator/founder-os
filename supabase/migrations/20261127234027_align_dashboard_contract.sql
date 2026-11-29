create index if not exists customers_venture_created_idx
  on public.customers (venture, created_at);

create index if not exists leads_venture_won_idx
  on public.leads (venture, won_at)
  where won_at is not null;

create index if not exists tasks_venture_completed_idx
  on public.tasks (venture, completed_at)
  where completed_at is not null;

create index if not exists products_venture_status_idx
  on public.products (venture, status);

create index if not exists orders_venture_created_idx
  on public.orders (venture, created_at);

create index if not exists finance_entries_venture_date_type_idx
  on public.finance_entries (venture, entry_date, type);

create index if not exists agent_runs_agent_started_finished_idx
  on public.agent_runs (agent_id, started_at desc, finished_at);

create or replace function public.dashboard_venture_summary(
  p_venture text,
  p_period text default 'month',
  p_as_of date default current_date
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_venture public.venture;
  v_start date;
  v_end date;
  v_step interval;
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;

  begin
    v_venture := p_venture::public.venture;
  exception when invalid_text_representation then
    raise exception 'unknown venture';
  end;

  if not private.current_user_has_venture(v_venture::text) then
    raise exception 'access denied';
  end if;

  case lower(p_period)
    when 'week' then
      v_start := pg_catalog.date_trunc('week', p_as_of::timestamp)::date;
      v_end := v_start + 7;
      v_step := interval '1 day';
    when 'month' then
      v_start := pg_catalog.date_trunc('month', p_as_of::timestamp)::date;
      v_end := (v_start + interval '1 month')::date;
      v_step := interval '1 day';
    when 'quarter' then
      v_start := pg_catalog.date_trunc('quarter', p_as_of::timestamp)::date;
      v_end := (v_start + interval '3 months')::date;
      v_step := interval '1 month';
    when 'year' then
      v_start := pg_catalog.date_trunc('year', p_as_of::timestamp)::date;
      v_end := (v_start + interval '1 year')::date;
      v_step := interval '1 month';
    else
      raise exception 'period must be week, month, quarter or year';
  end case;

  with
  lead_stats as (
    select
      count(*) as total_rows,
      max(l.created_at) as updated_at,
      count(*) filter (where l.created_at >= v_start and l.created_at < v_end) as new_leads,
      count(*) filter (where l.won_at >= v_start and l.won_at < v_end) as won_leads,
      count(*) filter (where l.archived_at is null and l.status not in ('gewonnen', 'verloren')) as open_leads_total
    from public.leads l
    where l.venture = v_venture
  ),
  customer_stats as (
    select count(*) as total_rows, max(c.created_at) as updated_at, count(*) filter (where c.created_at >= v_start and c.created_at < v_end) as customers_created
    from public.customers c
    where c.venture = v_venture
      and c.created_at >= v_start
      and c.created_at < v_end
  ),
  task_stats as (
    select
      count(*) as total_rows,
      max(t.updated_at) as updated_at,
      count(*) filter (where t.created_at >= v_start and t.created_at < v_end) as created,
      count(*) filter (where t.completed_at >= v_start and t.completed_at < v_end) as completed,
      count(*) filter (where coalesce(t.status, '') not in ('done', 'completed', 'erledigt') and t.due_date < p_as_of) as overdue,
      count(*) filter (where coalesce(t.status, '') not in ('done', 'completed', 'erledigt')) as open_total
    from public.tasks t
    where t.venture = v_venture
  ),
  order_stats as (
    select
      count(*) as total_rows,
      max(o.created_at) as updated_at,
      count(*) as orders,
      coalesce(sum(o.value), 0) as order_value
    from public.orders o
    where o.venture = v_venture
      and o.created_at >= v_start
      and o.created_at < v_end
  ),
  product_stats as (
    select count(*) as total_rows, max(p.updated_at) as updated_at, count(*) filter (where p.status = 'active') as active_products
    from public.products p
    where p.venture = v_venture
  ),
  finance_stats as (
    select
      count(*) as total_rows,
      max(f.updated_at) as updated_at,
      coalesce(sum(f.amount) filter (where f.type = 'einnahme'), 0) as income,
      coalesce(sum(f.amount) filter (where f.type = 'ausgabe'), 0) as expense
    from public.finance_entries f
    where f.venture = v_venture
      and f.entry_date >= v_start
      and f.entry_date < v_end
  ),
  venture_agents as materialized (
    select a.*
    from public.agent_registry a
    where coalesce(a.venture, case when a.scope_type = 'venture' then a.scope_id end) = v_venture::text
  ),
  agent_stats as (
    select
      count(*) as registered,
      count(*) filter (where a.status = 'active') as active,
      count(*) filter (where a.agent_type = 'manager_agent' and a.status = 'active') as manager_agents,
      count(*) filter (where a.agent_type = 'ai_agent' and a.status = 'active') as ai_agents,
      count(*) filter (where a.agent_type in ('script', 'worker', 'automation') and a.status = 'active') as automations
    from venture_agents a
  ),
  agent_items as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'slug', a.slug,
          'name', a.name,
          'purpose', a.purpose,
          'role', a.role,
          'agent_type', a.agent_type,
          'status', a.status,
          'trigger_type', a.trigger_type,
          'schedule', a.schedule,
          'last_run_at', a.last_run_at,
          'last_status', a.last_status
        ) order by a.name
      ),
      '[]'::jsonb
    ) as items
    from venture_agents a
  ),
  run_stats as (
    select
      count(*) filter (where r.started_at >= v_start and r.started_at < v_end) as runs_in_period,
      count(*) filter (where r.started_at >= v_start and r.started_at < v_end and r.status = 'error') as failed_runs_in_period,
      max(r.started_at) as last_run_at,
      max(r.finished_at) as updated_at,
      round(avg(extract(epoch from (r.finished_at - r.started_at)) * 1000) filter (where r.finished_at is not null))::int as avg_duration_ms,
      count(*) > 0 as telemetry_ready
    from public.agent_runs r
    join venture_agents a on a.id = r.agent_id
  ),
  buckets as (
    select bucket::date as bucket_start
    from pg_catalog.generate_series(v_start::timestamp, (v_end - 1)::timestamp, v_step) as bucket
  ),
  lead_trend as (
    select
      (case when lower(p_period) in ('week', 'month')
        then pg_catalog.date_trunc('day', l.created_at)
        else pg_catalog.date_trunc('month', l.created_at)
      end)::date as bucket_start,
      count(*) as leads
    from public.leads l
    where l.venture = v_venture and l.created_at >= v_start and l.created_at < v_end
    group by 1
  ),
  order_trend as (
    select
      (case when lower(p_period) in ('week', 'month')
        then pg_catalog.date_trunc('day', o.created_at)
        else pg_catalog.date_trunc('month', o.created_at)
      end)::date as bucket_start,
      count(*) as orders
    from public.orders o
    where o.venture = v_venture and o.created_at >= v_start and o.created_at < v_end
    group by 1
  ),
  trend_json as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'bucket_start', b.bucket_start,
          'label', case when lower(p_period) in ('week', 'month')
            then pg_catalog.to_char(b.bucket_start, 'DD.MM.')
            else pg_catalog.to_char(b.bucket_start, 'MM.YYYY')
          end,
          'leads', coalesce(l.leads, 0),
          'orders', coalesce(o.orders, 0)
        ) order by b.bucket_start
      ),
      '[]'::jsonb
    ) as trend
    from buckets b
    left join lead_trend l using (bucket_start)
    left join order_trend o using (bucket_start)
  )
  select jsonb_build_object(
    'venture', v_venture::text,
    'period', jsonb_build_object(
      'dimension', lower(p_period),
      'from', v_start,
      'to_exclusive', v_end,
      'start', v_start,
      'end', v_end - 1,
      'as_of', p_as_of,
      'calendar_week', extract(week from p_as_of)::int,
      'calendar_quarter', extract(quarter from p_as_of)::int,
      'calendar_year', extract(year from p_as_of)::int
    ),
    'crm', jsonb_build_object(
      'new_leads', ls.new_leads,
      'won_leads', ls.won_leads,
      'customers_created', cs.customers_created,
      'open_leads_total', ls.open_leads_total
    ),
    'tasks', jsonb_build_object(
      'created', ts.created,
      'completed', ts.completed,
      'open_total', ts.open_total,
      'overdue', ts.overdue
    ),
    'commerce', jsonb_build_object(
      'orders', os.orders,
      'order_value', os.order_value,
      'active_products', ps.active_products,
      'readiness', case when os.total_rows > 0 then 'ready' else 'no_data' end,
      'note', 'Founder-OS-Aufträge; externe Shopdaten sind nicht Teil dieser Quelle'
    ),
    'finance', jsonb_build_object(
      'income', fs.income,
      'expense', fs.expense,
      'balance', fs.income - fs.expense,
      'readiness', case when fs.total_rows > 0 then 'ready' else 'no_data' end,
      'note', 'Erfasste finance_entries im Founder OS; keine externe Buchhaltung'
    ),
    'agents', jsonb_build_object(
      'registered', ast.registered,
      'active', ast.active,
      'manager_agents', ast.manager_agents,
      'ai_agents', ast.ai_agents,
      'automations', ast.automations,
      'runs_in_period', rs.runs_in_period,
      'failed_runs_in_period', rs.failed_runs_in_period,
      'last_run_at', rs.last_run_at,
      'avg_duration_ms', rs.avg_duration_ms,
      'telemetry_ready', rs.telemetry_ready,
      'items', ai.items,
      'note', case when rs.telemetry_ready
        then 'Zentrale Agentenlaufdaten vorhanden'
        else 'Agentenkatalog vorhanden; zentrale Lauf- und Fehlerprotokollierung ist noch nicht angeschlossen'
      end
    ),
    'trend', tj.trend,
    'data_quality', jsonb_build_object(
      'crm', case when ls.total_rows > 0 then 'ready' else 'no_data' end,
      'commerce', case when os.total_rows > 0 then 'ready' else 'no_data' end,
      'orders', case when os.total_rows > 0 then 'ready' else 'no_data' end,
      'finance', case when fs.total_rows > 0 then 'ready' else 'no_data' end,
      'woocommerce', 'not_included',
      'woocommerce_included', false,
      'agent_catalog', case when ast.registered > 0 then 'ready' else 'no_data' end,
      'agent_telemetry', case when rs.telemetry_ready then 'ready' else 'missing' end,
      'sources', jsonb_build_object(
        'crm', jsonb_build_object('status', case when ls.total_rows > 0 then 'ready' else 'no_data' end, 'updated_at', ls.updated_at, 'rows', ls.total_rows, 'reason', case when ls.total_rows > 0 then 'CRM-Daten vorhanden' else 'Keine CRM-Datensätze für dieses Venture' end),
        'tasks', jsonb_build_object('status', case when ts.total_rows > 0 then 'ready' else 'no_data' end, 'updated_at', ts.updated_at, 'rows', ts.total_rows, 'reason', case when ts.total_rows > 0 then 'Aufgabenbestand vorhanden' else 'Keine Aufgaben erfasst' end),
        'orders', jsonb_build_object('status', case when os.total_rows > 0 then 'ready' else 'no_data' end, 'updated_at', os.updated_at, 'rows', os.total_rows, 'reason', case when os.total_rows > 0 then 'Auftragsdaten vorhanden' else 'Keine Aufträge für dieses Venture' end),
        'products', jsonb_build_object('status', case when ps.total_rows > 0 then 'ready' else 'no_data' end, 'updated_at', ps.updated_at, 'rows', ps.total_rows, 'reason', case when ps.total_rows > 0 then 'Produktdaten vorhanden' else 'Keine Produkte erfasst' end),
        'finance', jsonb_build_object('status', case when fs.total_rows > 0 then 'ready' else 'no_data' end, 'updated_at', fs.updated_at, 'rows', fs.total_rows, 'reason', case when fs.total_rows > 0 then 'Finanzbuchungen vorhanden' else 'Keine Finanzbuchungen erfasst' end),
        'agents', jsonb_build_object('status', case when ast.registered > 0 then (case when rs.telemetry_ready then 'ready' else 'partial' end) else 'no_data' end, 'updated_at', rs.updated_at, 'rows', ast.registered, 'reason', case when ast.registered = 0 then 'Kein Agentenkatalog für dieses Venture' when rs.telemetry_ready then 'Katalog und Laufdaten vorhanden' else 'Katalog vorhanden, Laufdaten fehlen' end)
      )
    )
  ) into v_result
  from lead_stats ls
  cross join customer_stats cs
  cross join task_stats ts
  cross join order_stats os
  cross join product_stats ps
  cross join finance_stats fs
  cross join agent_stats ast
  cross join agent_items ai
  cross join run_stats rs
  cross join trend_json tj;

  return v_result;
end;
$$;
