-- A3-01 Hermes plan-based task processing.
-- Idempotent schema; existing task_ai_automation_history remains the approval audit.
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_enabled_at timestamptz,
  ADD COLUMN IF NOT EXISTS ai_enabled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS tasks_ai_enabled_idx ON public.tasks(venture, status, due_date, priority)
  WHERE ai_enabled = true;

CREATE TABLE IF NOT EXISTS public.task_ai_automation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  venture venture NOT NULL,
  ai_enabled boolean NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_type text NOT NULL DEFAULT 'user' CHECK (changed_by_type IN ('user', 'assistant')),
  source text NOT NULL DEFAULT 'dashboard' CHECK (source IN ('dashboard', 'mcp', 'api')),
  task_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_ai_automation_history_task_idx ON public.task_ai_automation_history(task_id, created_at DESC);
ALTER TABLE public.task_ai_automation_history DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.task_ai_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  venture venture NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','completed','completed_with_open_steps','paused','cancelled')),
  plan_version integer NOT NULL DEFAULT 1 CHECK (plan_version > 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_by_type text NOT NULL DEFAULT 'hermes' CHECK (created_by_type IN ('user','hermes','assistant')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.task_ai_plan_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.task_ai_plans(id) ON DELETE CASCADE,
  step_order integer NOT NULL CHECK (step_order > 0),
  parent_step_id uuid REFERENCES public.task_ai_plan_steps(id) ON DELETE SET NULL,
  title text NOT NULL,
  instructions text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','skipped','paused')),
  scheduled_for timestamptz,
  completed_at timestamptz,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0 AND attempt_count <= 2),
  skip_reason text,
  blocked_reason text,
  result_summary text,
  source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_checkpoint jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, step_order)
);

CREATE TABLE IF NOT EXISTS public.task_ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.task_ai_plans(id) ON DELETE CASCADE,
  step_id uuid REFERENCES public.task_ai_plan_steps(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('queued','running','waiting_for_confirmation','waiting_for_input','completed','failed','paused','cancelled')),
  attempt integer NOT NULL DEFAULT 1 CHECK (attempt > 0 AND attempt <= 2),
  trigger_source text NOT NULL CHECK (trigger_source IN ('scheduled','resume','manual')),
  agent_name text NOT NULL DEFAULT 'Hermes',
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.task_ai_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.task_ai_runs(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  result_type text NOT NULL,
  summary text NOT NULL,
  source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  external_reference jsonb,
  rule_version_id uuid,
  executed jsonb NOT NULL DEFAULT '[]'::jsonb,
  created jsonb NOT NULL DEFAULT '[]'::jsonb,
  prepared jsonb NOT NULL DEFAULT '[]'::jsonb,
  blocked jsonb NOT NULL DEFAULT '[]'::jsonb,
  next_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.task_ai_results
  ADD COLUMN IF NOT EXISTS executed jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS created jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS prepared jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS blocked jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS next_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS evidence jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.task_ai_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venture venture NOT NULL,
  task_type text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  current_version integer NOT NULL DEFAULT 1 CHECK (current_version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venture, task_type)
);

CREATE TABLE IF NOT EXISTS public.task_ai_rule_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES public.task_ai_rules(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  rule_content jsonb NOT NULL,
  source_task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  confirmed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  confirmed_by_type text CHECK (confirmed_by_type IN ('user','assistant')),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  change_reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule_id, version)
);

ALTER TABLE public.task_ai_results
  DROP CONSTRAINT IF EXISTS task_ai_results_rule_version_id_fkey;
ALTER TABLE public.task_ai_results
  ADD CONSTRAINT task_ai_results_rule_version_id_fkey
  FOREIGN KEY (rule_version_id) REFERENCES public.task_ai_rule_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS task_ai_plans_task_idx ON public.task_ai_plans(task_id, status);
CREATE INDEX IF NOT EXISTS task_ai_steps_due_idx ON public.task_ai_plan_steps(status, scheduled_for);
CREATE INDEX IF NOT EXISTS task_ai_runs_task_idx ON public.task_ai_runs(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS task_ai_results_task_idx ON public.task_ai_results(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS task_ai_rules_lookup_idx ON public.task_ai_rules(venture, task_type, status);

ALTER TABLE public.task_ai_plans DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_ai_plan_steps DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_ai_runs DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_ai_results DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_ai_rules DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_ai_rule_versions DISABLE ROW LEVEL SECURITY;

-- Secret used by the local Hermes scheduler. The value is intentionally empty
-- until a Founder enters a real secret in Einstellungen; never commit secrets.
INSERT INTO public.system_config (key, value, description)
VALUES (
  'hermes_task_ai_job_secret',
  '',
  'Bearer secret for the internal Hermes task scheduler; write-only in dashboard config responses.'
)
ON CONFLICT (key) DO NOTHING;
