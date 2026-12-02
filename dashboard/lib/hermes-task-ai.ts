import { INTERNAL_ACTION, MAX_ATTEMPTS, executeBoundedInternalAction, isTaskDue, shouldProcessTask, sortCandidates } from "./hermes-task-ai-core";

type Db = {
  from: (table: string) => any;
};

type Task = {
  id: string;
  venture: string;
  title: string;
  description: string | null;
  status: "open" | "in_progress" | "done";
  priority: "low" | "medium" | "high";
  due_date: string | null;
  ai_enabled: boolean;
  created_at: string;
};

export type HermesJobSummary = {
  selected: number;
  processed: number;
  paused: number;
  skipped: number;
  run_ids: string[];
};

function reviewTitle(title: string) {
  return /^\[Review\](?:\s|$)/i.test(title.trim()) ? title : `[Review] ${title}`;
}

async function one(query: any) {
  const result = await query;
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Bounded vertical slice: execute exactly one internal action and persist its
 * structured result. Email, payment, external-system, and domain writes remain blocked. */
export async function runHermesTaskJob(db: Db, options: { limit?: number; now?: Date; triggerSource?: "scheduled" | "resume" | "manual" } = {}): Promise<HermesJobSummary> {
  const now = options.now ?? new Date();
  const triggerSource = options.triggerSource ?? "scheduled";
  const limit = Math.max(1, Math.min(options.limit ?? 10, 100));
  const candidates = await one(db.from("tasks").select("id,venture,title,description,status,priority,due_date,ai_enabled,created_at").eq("ai_enabled", true).in("status", ["open", "in_progress"]));
  const eligible = sortCandidates((candidates ?? []).filter((task: Task) => shouldProcessTask(task) && isTaskDue(task, now)), now).slice(0, limit) as Task[];
  const summary: HermesJobSummary = { selected: eligible.length, processed: 0, paused: 0, skipped: 0, run_ids: [] };

  for (const task of eligible) {
    const activeRun = await one(db.from("task_ai_runs").select("id").eq("task_id", task.id).eq("status", "running").limit(1).maybeSingle());
    if (activeRun) { summary.skipped += 1; continue; }
    const activePlan = await one(db.from("task_ai_plans").select("*").eq("task_id", task.id).eq("status", "active").limit(1).maybeSingle());
    const plan = activePlan ?? await one(db.from("task_ai_plans").insert({
      task_id: task.id, venture: task.venture, status: "active", plan_version: 1,
      created_by_type: "hermes", started_at: now.toISOString(),
    }).select().single());
    const openSteps = await one(db.from("task_ai_plan_steps").select("*").eq("plan_id", plan.id).in("status", ["open", "in_progress"]).order("step_order", { ascending: true }));
    const step = (openSteps ?? []).find((candidate: { scheduled_for?: string | null }) => !candidate.scheduled_for || new Date(candidate.scheduled_for).getTime() <= now.getTime());
    if (!step && activePlan) {
      await one(db.from("task_ai_plans").update({ status: "completed", completed_at: now.toISOString() }).eq("id", plan.id));
      await one(db.from("tasks").update({ title: reviewTitle(task.title), status: "in_progress" }).eq("id", task.id));
      summary.processed += 1;
      continue;
    }
    const currentStep = step ?? await one(db.from("task_ai_plan_steps").insert({
      plan_id: plan.id, step_order: 1, title: task.title,
      instructions: task.description ?? "Aufgabe prüfen und Ergebnis für Review vorbereiten.",
      status: "open", scheduled_for: now.toISOString(), last_checkpoint: { phase: "created", at: now.toISOString() },
    }).select().single());
    const run = await one(db.from("task_ai_runs").insert({
      task_id: task.id, plan_id: plan.id, step_id: currentStep.id, status: "running",
      attempt: (currentStep.attempt_count ?? 0) + 1, trigger_source: triggerSource, agent_name: "Hermes", started_at: now.toISOString(),
    }).select().single());
    summary.run_ids.push(run.id);
    try {
      const attempt = (currentStep.attempt_count ?? 0) + 1;
      if (attempt > MAX_ATTEMPTS) throw new Error("Maximale Versuchsanzahl erreicht");
      const action = INTERNAL_ACTION;
      const structuredResult = executeBoundedInternalAction(action, task, now);
      await one(db.from("task_ai_plan_steps").update({ status: "done", attempt_count: attempt, completed_at: now.toISOString(), result_summary: "Hermes hat die interne Aktion ausgeführt; externe Aktionen bleiben blockiert.", last_checkpoint: { phase: "completed", action, at: now.toISOString() } }).eq("id", currentStep.id));
      await one(db.from("task_ai_results").insert({
        run_id: run.id, task_id: task.id, result_type: "internal_action_completed",
        summary: `Hermes hat die Aufgabe „${task.title}“ geprüft und die interne Aktion „${action}“ ausgeführt. Externe Aktionen wurden nicht ausgeführt.`,
        source_refs: structuredResult.evidence,
        executed: structuredResult.executed,
        created: structuredResult.created,
        prepared: structuredResult.prepared,
        blocked: structuredResult.blocked,
        next_steps: structuredResult.next_steps,
        evidence: structuredResult.evidence,
      }));
      await one(db.from("task_ai_runs").update({ status: "completed", finished_at: now.toISOString() }).eq("id", run.id));
      await one(db.from("task_ai_plans").update({ status: "completed", completed_at: now.toISOString() }).eq("id", plan.id));
      await one(db.from("tasks").update({ title: reviewTitle(task.title), status: "in_progress" }).eq("id", task.id));
      summary.processed += 1;
    } catch (error) {
      const attempt = (currentStep.attempt_count ?? 0) + 1;
      const paused = attempt >= MAX_ATTEMPTS;
      await one(db.from("task_ai_plan_steps").update({ status: paused ? "paused" : "open", attempt_count: attempt, blocked_reason: paused ? String(error) : null, last_checkpoint: { phase: paused ? "review" : "retry", at: new Date().toISOString() } }).eq("id", currentStep.id));
      await one(db.from("task_ai_runs").update({ status: paused ? "paused" : "failed", finished_at: new Date().toISOString(), error_message: String(error) }).eq("id", run.id));
      if (paused) { await one(db.from("tasks").update({ title: reviewTitle(task.title), status: "in_progress" }).eq("id", task.id)); summary.paused += 1; }
    }
  }
  return summary;
}
