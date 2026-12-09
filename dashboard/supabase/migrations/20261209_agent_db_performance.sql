-- Founder OS Agent-/Task-DB-Performance
-- Idempotente Indizes für häufige Auth-/Agent-Queries sowie aktualisierte Statistiken.

CREATE INDEX IF NOT EXISTS user_venture_roles_user_id_idx
  ON public.user_venture_roles (user_id);

CREATE INDEX IF NOT EXISTS task_ai_results_created_at_idx
  ON public.task_ai_results (created_at DESC);

ANALYZE public.user_venture_roles;
ANALYZE public.task_ai_results;
ANALYZE public.task_ai_plans;
ANALYZE public.task_ai_plan_steps;
ANALYZE public.tasks;
