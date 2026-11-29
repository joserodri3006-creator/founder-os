-- Korrekturen zum Zielmanagement (20261130090000_goals.sql).
-- 1) goal_actuals braucht eine UPDATE-Policy, sonst scheitert der Upsert des Tageswerts.
-- 2) Offene/ueberfaellige Aufgaben zaehlen auch "in Bearbeitung" (wie das Dashboard).
--    Heute oder spaeter faellige Aufgaben sind noch nicht ueberfaellig.
-- 3) "no_data" nur, wenn die Quelle fuer das Venture nie Datensaetze hatte oder der
--    Zeitraum noch nicht begonnen hat. Ein Zeitraum ohne Treffer liefert 0.

begin;

drop policy if exists goal_actuals_update on public.goal_actuals;
create policy goal_actuals_update on public.goal_actuals for update
  using (exists (select 1 from public.venture_goals g where g.id = goal_id and private.current_user_has_venture(g.venture::text)))
  with check (exists (select 1 from public.venture_goals g where g.id = goal_id and private.current_user_has_venture(g.venture::text)));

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
  v_rows bigint := 0; -- Datensaetze der Quelle insgesamt, nicht nur im Zeitraum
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
      select count(*), count(*) filter (where l.created_at >= p_period_start and l.created_at < p_period_end + 1), max(l.created_at) into v_rows, v_value, v_updated from public.leads l where l.venture = v_venture;
    when 'won_leads' then
      select count(*), count(*) filter (where l.won_at >= p_period_start and l.won_at < p_period_end + 1), max(l.won_at) into v_rows, v_value, v_updated from public.leads l where l.venture = v_venture;
    when 'customers_created' then
      select count(*), count(*) filter (where c.created_at >= p_period_start and c.created_at < p_period_end + 1), max(c.created_at) into v_rows, v_value, v_updated from public.customers c where c.venture = v_venture;
    when 'orders' then
      select count(*), count(*) filter (where o.created_at >= p_period_start and o.created_at < p_period_end + 1), max(o.created_at) into v_rows, v_value, v_updated from public.orders o where o.venture = v_venture;
    when 'order_value' then
      select count(*), coalesce(sum(o.value) filter (where o.created_at >= p_period_start and o.created_at < p_period_end + 1), 0), max(o.created_at) into v_rows, v_value, v_updated from public.orders o where o.venture = v_venture;
    when 'income' then
      select count(*), coalesce(sum(f.amount) filter (where f.type = 'einnahme' and f.entry_date between p_period_start and p_period_end), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture;
    when 'expense' then
      select count(*), coalesce(sum(f.amount) filter (where f.type = 'ausgabe' and f.entry_date between p_period_start and p_period_end), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture;
    when 'balance' then
      select count(*), coalesce(sum(case when f.type = 'einnahme' then f.amount when f.type = 'ausgabe' then -f.amount else 0 end) filter (where f.entry_date between p_period_start and p_period_end), 0), max(f.updated_at) into v_rows, v_value, v_updated from public.finance_entries f where f.venture = v_venture;
    when 'active_products' then
      select count(*), count(*) filter (where p.status = 'active'), max(p.updated_at) into v_rows, v_value, v_updated from public.products p where p.venture = v_venture;
    when 'open_tasks' then
      select count(*), count(*) filter (where coalesce(t.status, '') not in ('done', 'completed', 'erledigt') and t.created_at < p_period_end + 1), max(t.updated_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture;
    when 'completed_tasks' then
      select count(*), count(*) filter (where t.status = 'done' and t.completed_at >= p_period_start and t.completed_at < p_period_end + 1), max(t.completed_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture;
    when 'overdue_tasks' then
      select count(*), count(*) filter (where coalesce(t.status, '') not in ('done', 'completed', 'erledigt') and t.due_date < least(p_period_end, current_date)), max(t.updated_at) into v_rows, v_value, v_updated from public.tasks t where t.venture = v_venture;
    when 'agent_runs' then
      select count(*), count(*) filter (where r.started_at >= p_period_start and r.started_at < p_period_end + 1), max(r.started_at) into v_rows, v_value, v_updated from public.agent_runs r join public.agent_registry a on a.id = r.agent_id where coalesce(a.venture, case when a.scope_type = 'venture' then a.scope_id end) = v_venture::text;
    when 'failed_agent_runs' then
      select count(*), count(*) filter (where r.status = 'error' and r.started_at >= p_period_start and r.started_at < p_period_end + 1), max(r.started_at) into v_rows, v_value, v_updated from public.agent_runs r join public.agent_registry a on a.id = r.agent_id where coalesce(a.venture, case when a.scope_type = 'venture' then a.scope_id end) = v_venture::text;
    else raise exception 'unsupported goal metric: %', p_metric_key;
  end case;

  return jsonb_build_object(
    'value', v_value,
    'status', case
      when v_rows = 0 then 'no_data'
      -- Bestandskennzahlen gelten auch vorab, alle anderen erst ab Zeitraumbeginn
      when p_period_start > current_date and v_key not in ('active_products', 'open_tasks') then 'no_data'
      else 'ready'
    end,
    'rows', v_rows,
    'updated_at', v_updated,
    'source_type', 'automatic'
  );
end;
$$;

commit;
