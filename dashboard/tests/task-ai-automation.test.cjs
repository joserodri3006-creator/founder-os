const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261130_task_ai_automation.sql'), 'utf8');
const taskRoute = fs.readFileSync(path.join(__dirname, '../app/api/tasks/[id]/route.ts'), 'utf8');
const mcpRoute = fs.readFileSync(path.join(__dirname, '../app/mcp/route.ts'), 'utf8');
const taskList = fs.readFileSync(path.join(__dirname, '../components/TasksList.tsx'), 'utf8');
const taskPage = fs.readFileSync(path.join(__dirname, '../app/aufgaben/page.tsx'), 'utf8');
const taskAiRoute = fs.readFileSync(path.join(__dirname, '../app/api/tasks/[id]/ai/route.ts'), 'utf8');
const taskAiPanel = fs.readFileSync(path.join(__dirname, '../components/TaskAiAutomationPanel.tsx'), 'utf8');
const migrationRoute = fs.readFileSync(path.join(__dirname, '../app/api/internal/hermes-task-ai/route.ts'), 'utf8');
const hermesService = fs.readFileSync(path.join(__dirname, '../lib/hermes-task-ai.ts'), 'utf8');
const taskAiRunRoute = fs.readFileSync(path.join(__dirname, '../app/api/tasks/ai/run/route.ts'), 'utf8');
const taskAiDashboardRoute = fs.readFileSync(path.join(__dirname, '../app/api/tasks/ai/dashboard/route.ts'), 'utf8');
const taskAiDashboard = fs.readFileSync(path.join(__dirname, '../components/HermesTaskDashboard.tsx'), 'utf8');

test('A3-01 migration defaults AI automation off and stores audit history', () => {
  assert.match(migration, /ai_enabled boolean NOT NULL DEFAULT false/);
  assert.match(migration, /ai_enabled_at timestamptz/);
  assert.match(migration, /ai_enabled_by uuid/);
  assert.match(migration, /task_ai_automation_history/);
  assert.match(migration, /changed_by_type.*assistant/);
  for (const table of ['task_ai_plans', 'task_ai_plan_steps', 'task_ai_runs', 'task_ai_results', 'task_ai_rules', 'task_ai_rule_versions']) {
    assert.match(migration, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}`));
  }
});

test('A3-01 dashboard exposes the flag, toggle, and list filter', () => {
  assert.match(taskRoute, /"ai_enabled"/);
  assert.match(taskRoute, /task_ai_automation_history/);
  assert.match(taskList, /KI-Automatisierung/);
  assert.match(taskPage, /KI freigegeben/);
  assert.match(taskPage, /ai_enabled/);
  assert.match(taskList, /role=\"switch\"/);
  assert.match(taskList, /KI freigegeben/);
  assert.match(taskAiPanel, /Hermes-Verarbeitung/);
  assert.match(taskAiPanel, /Review erforderlich/);
});

test('A3-01 UI reads existing Hermes plan, step, run and approval history data', () => {
  for (const table of ['task_ai_plans', 'task_ai_plan_steps', 'task_ai_runs', 'task_ai_automation_history']) {
    assert.match(taskAiRoute, new RegExp(`from\\(\"${table}\"\\)`));
  }
  assert.match(taskAiPanel, /Plan-Schritte/);
  assert.match(taskAiPanel, /Chronik anzeigen/);
});

test('A3-01 MCP task tooling reads and writes the authorized flag', () => {
  assert.match(mcpRoute, /ai_enabled: z\.boolean\(\)\.optional\(\)/);
  assert.match(mcpRoute, /required_scope: "tasks:write"/);
  assert.match(mcpRoute, /changed_by_type: "assistant"/);
  assert.match(mcpRoute, /task_ai_automation_history/);
});

test('Hermes execution results are visible and manually triggerable from the task overview', () => {
  assert.match(hermesService, /triggerSource/);
  assert.match(hermesService, /task_execution_completed/);
  assert.match(hermesService, /task_reasoning_and_result_generation/);
  assert.match(hermesService, /createTaskResultDocument/);
  assert.match(hermesService, /entity_type: "task"/);
  assert.match(taskAiRunRoute, /triggerSource: "manual"/);
  assert.match(taskAiRunRoute, /getMcpAccess/);
  assert.match(taskAiDashboardRoute, /task_ai_runs/);
  assert.match(taskAiDashboardRoute, /task_ai_results/);
  assert.match(taskAiDashboard, /Jetzt starten/);
  assert.match(taskAiDashboard, /Letztes Ergebnis/);
  assert.match(taskAiDashboard, /setInterval/);
  assert.match(taskAiPanel, /Was wurde gemacht/);
});
