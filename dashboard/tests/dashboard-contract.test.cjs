const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dashboard = path.resolve(__dirname, '..');
const repo = path.resolve(dashboard, '..');
const readDashboard = (file) => fs.readFileSync(path.join(dashboard, file), 'utf8');
const readRepo = (file) => fs.readFileSync(path.join(repo, file), 'utf8');

test('dashboard supports the deployed RPC field names and a real retry', () => {
  const page = readDashboard('app/dashboard/page.tsx');
  assert.match(page, /period\?\.from/);
  assert.match(page, /period\?\.to_exclusive/);
  assert.match(page, /open_total/);
  assert.match(page, /runs_in_period/);
  assert.match(page, /setReloadKey/);
  assert.doesNotMatch(page, /setAsOf\(asOf\)/);
});

test('dashboard exposes the agreed business and agent metrics', () => {
  const page = readDashboard('app/dashboard/page.tsx');
  for (const label of [
    'Gewonnene Leads',
    'Neue Kunden',
    'Offene Leads',
    'Erstellte Aufgaben',
    'Erledigte Aufgaben',
    'Aktive Produkte',
    'Einnahmen',
    'Ausgaben',
  ]) assert.match(page, new RegExp(label));
  assert.match(page, /agents\.items/);
  assert.match(page, /last_run_at/);
});

test('dashboard renders freshness and distinguishes zero from unavailable data', () => {
  const page = readDashboard('app/dashboard/page.tsx');
  assert.match(page, /sources = quality\.sources/);
  assert.match(page, /updated_at/);
  assert.match(page, /Nicht verfügbar/);
  assert.match(page, /valueState/);
});

test('dashboard RPC exposes source-level status and agent run statistics', () => {
  const migration = readRepo('supabase/migrations/20261127234027_align_dashboard_contract.sql');
  assert.match(migration, /'sources', jsonb_build_object/);
  assert.match(migration, /'updated_at'/);
  assert.match(migration, /'missing'/);
  assert.match(migration, /avg_duration_ms/);
  assert.match(migration, /orders_venture_created_idx/);
  assert.match(migration, /finance_entries_venture_date_type_idx/);
});

test('agent API uses the authenticated Supabase client and RLS', () => {
  const route = readDashboard('app/api/agenten/route.ts');
  assert.match(route, /createClient/);
  assert.match(route, /auth\.getUser/);
  assert.doesNotMatch(route, /supabaseAdmin/);
});

test('dashboard migration adds the full period, trend and agent contract', () => {
  const migration = readRepo('supabase/migrations/20261127234027_align_dashboard_contract.sql');
  assert.match(migration, /'start', v_start/);
  assert.match(migration, /'end', v_end - 1/);
  assert.match(migration, /'items', ai\.items/);
  assert.match(migration, /'trend', tj\.trend/);
  assert.match(migration, /customers_venture_created_idx/);
});

test('goal management exposes editable periods, hierarchy, source status and variance', () => {
  const page = readDashboard('app/ziele/page.tsx');
  const route = readDashboard('app/api/ziele/route.ts');
  const migration = readRepo('supabase/migrations/20261130090000_goals.sql');
  for (const value of ['Woche', 'Monat', 'Quartal', 'Jahr', 'Soll', 'Ist', 'Abweichung', 'Zielerreichung']) assert.match(page, new RegExp(value));
  assert.match(route, /goal_metric_value/);
  assert.match(route, /manual_actual_value/);
  assert.match(migration, /parent_goal_id/);
  assert.match(migration, /goal_actuals/);
  assert.match(migration, /period_type/);
});

test('goal actuals can be rewritten on the same day', () => {
  const route = readDashboard('app/api/ziele/[id]/route.ts');
  const migration = readRepo('supabase/migrations/20261130110000_goals_fixes.sql');
  assert.match(route, /from\("goal_actuals"\)\.upsert\(/);
  assert.match(route, /onConflict: "goal_id,measurement_day"/);
  assert.match(route, /parent_goal_id \|\| null/);
  assert.match(migration, /on public\.goal_actuals for update/);
});

test('goal metrics count open tasks like the dashboard', () => {
  const migration = readRepo('supabase/migrations/20261130110000_goals_fixes.sql');
  assert.doesNotMatch(migration, /t\.status = 'open'/);
  assert.match(migration, /when v_rows = 0 then 'no_data'/);
});
