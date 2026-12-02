const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dashboard = path.resolve(__dirname, '..');
const root = path.resolve(dashboard, '..');
const configRoute = fs.readFileSync(path.join(dashboard, 'app/api/config/route.ts'), 'utf8');
const hermesRoute = fs.readFileSync(path.join(dashboard, 'app/api/internal/hermes-task-ai/route.ts'), 'utf8');
const settingsPage = fs.readFileSync(path.join(dashboard, 'app/einstellungen/page.tsx'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261130_task_ai_automation.sql'), 'utf8');


test('Hermes job secret is seeded idempotently without a real value', () => {
  assert.match(migration, /hermes_task_ai_job_secret/);
  assert.match(migration, /INSERT INTO public\.system_config/);
  assert.match(migration, /ON CONFLICT \(key\) DO NOTHING/);
  assert.doesNotMatch(migration, /hermes_task_ai_job_secret[^\n]*[A-Za-z0-9]{20,}/);
});

test('config API authenticates settings access and never returns secret-valued rows', () => {
  assert.match(configRoute, /createClient/);
  assert.match(configRoute, /getMcpAccess/);
  assert.match(configRoute, /permissions\?\.settings/);
  assert.match(configRoute, /hermes_task_ai_job_secret/);
  assert.match(configRoute, /filter\(/);
});

test('settings UI edits the Hermes secret without loading or rendering its current value', () => {
  assert.match(settingsPage, /hermes_task_ai_job_secret/);
  assert.match(settingsPage, /type=\"password\"/);
  assert.match(settingsPage, /Hermes Job Secret/);
  assert.match(settingsPage, /saveKey\("hermes_task_ai_job_secret"/);
  assert.match(settingsPage, /HIDDEN_KEYS[^\n]*hermes_task_ai_job_secret/);
});

test('Hermes endpoint prefers the deployment secret and retains database fallback', () => {
  assert.match(hermesRoute, /process\.env\.HERMES_TASK_AI_JOB_SECRET/);
  assert.match(hermesRoute, /system_config/);
  assert.match(hermesRoute, /hermes_task_ai_job_secret/);
  assert.match(hermesRoute, /Bearer/);
  assert.match(hermesRoute, /if \(process\.env\.HERMES_TASK_AI_JOB_SECRET\)/);
  assert.doesNotMatch(hermesRoute, /console\.(log|error|warn).*secret/i);
});
