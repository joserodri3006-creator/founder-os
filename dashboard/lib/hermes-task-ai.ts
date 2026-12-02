import Anthropic from "@anthropic-ai/sdk";
import { MAX_ATTEMPTS, isTaskDue, shouldProcessTask, sortCandidates } from "./hermes-task-ai-core";

type Db = {
  from: (table: string) => any;
  storage: any;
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

type ModelExecution = {
  summary: string;
  executed: string[];
  created: string[];
  prepared: string[];
  blocked: string[];
  next_steps: string[];
  evidence: string[];
};

async function executeTaskWithModel(task: Task, now: Date): Promise<ModelExecution> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY ist für die Aufgabenverarbeitung nicht konfiguriert.");
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: process.env.HERMES_TASK_AI_MODEL ?? "claude-sonnet-4-6",
    max_tokens: 5000,
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }],
    system: `Du bist Hermes, der ausführende Aufgabenagent von Founder OS. Bearbeite die folgende Founder-OS-Aufgabe wie eine konkrete Arbeitsanweisung aus einem Chat. Erzeuge ein nutzbares, fachlich konkretes Ergebnis statt nur zu beschreiben, was du tun würdest.\n\nRegeln:\n- Antworte auf Deutsch.\n- Erstelle den geforderten Inhalt direkt, wenn die Aufgabe einen Text, eine Analyse, einen Plan, eine Rechercheauswertung oder ein Konzept verlangt.\n- Nutze die Websuche, wenn aktuelle, externe oder ausdrücklich recherchierte Informationen erforderlich sind. Nenne die verwendeten Quellen am Ende des Ergebnisses.\n- Trenne klar zwischen Ergebnis, Annahmen und offenen Punkten.\n- Behaupte niemals, externe Daten recherchiert, E-Mails gesendet, Dateien geschrieben oder Systeme verändert zu haben, wenn dies nicht tatsächlich über ein Tool erfolgt ist.\n- Externe Aktionen werden in diesem Verarbeitungsschritt nicht ausgeführt; bereite sie höchstens als nächsten Schritt oder Entwurf vor.\n- Gib zuerst das eigentliche Ergebnis aus, danach Quellen und kurze offene Punkte.`,
    messages: [{
      role: "user",
      content: `Aufgabe:\nTitel: ${task.title}\nVenture: ${task.venture}\nPriorität: ${task.priority}\nFälligkeit: ${task.due_date ?? "keine"}\nBeschreibung:\n${task.description ?? "Keine zusätzliche Beschreibung."}\n\nErstelle jetzt das bestmögliche fachliche Ergebnis für diese Aufgabe.`,
    }],
  });
  const summary = response.content.filter((block) => block.type === "text").map((block) => block.text).join("\n\n").trim();
  if (!summary) throw new Error("Hermes hat kein verwertbares Aufgabenergebnis erzeugt.");
  return {
    summary,
    executed: ["task_reasoning_and_result_generation"],
    created: ["human_readable_task_result"],
    prepared: [],
    blocked: ["external_system_write", "email_send", "payment", "arbitrary_domain_write"],
    next_steps: ["Ergebnis in der Aufgabe prüfen und bei Bedarf bearbeiten oder freigeben."],
    evidence: [`task:${task.id}`, `venture:${task.venture}`, `model:${process.env.HERMES_TASK_AI_MODEL ?? "claude-sonnet-4-6"}`, `at:${now.toISOString()}`],
  };
}

async function createTaskResultDocument(db: Db, task: Task, content: string, now: Date) {
  const safeTitle = task.title.replace(/^\[Review\]\s*/i, "").replace(/[^a-zA-Z0-9äöüÄÖÜß]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "aufgabe";
  const filename = `Hermes-Ergebnis-${safeTitle}.md`;
  const storagePath = `task/${task.id}/hermes-${now.getTime()}.md`;
  const buffer = new TextEncoder().encode(content);
  const upload = await db.storage.from("attachments").upload(storagePath, buffer, { contentType: "text/markdown; charset=utf-8", upsert: false });
  if (upload.error) throw new Error(`Ergebnisdokument konnte nicht gespeichert werden: ${upload.error.message}`);
  try {
    const attachment = await one(db.from("attachments").insert({
      entity_type: "task",
      entity_id: task.id,
      filename,
      storage_path: storagePath,
      description: "Von Hermes erzeugtes fachliches Aufgabenergebnis",
      size_bytes: buffer.byteLength,
      mime_type: "text/markdown",
      venture: task.venture,
    }).select().single());
    return { attachment, filename };
  } catch (error) {
    await db.storage.from("attachments").remove([storagePath]);
    throw error;
  }
}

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
      const modelResult = await executeTaskWithModel(task, now);
      const document = await createTaskResultDocument(db, task, modelResult.summary, now);
      modelResult.created = [...modelResult.created, `document:${document.filename}`];
      await one(db.from("task_ai_plan_steps").update({ status: "done", attempt_count: attempt, completed_at: now.toISOString(), result_summary: "Hermes hat ein fachliches Ergebnis erzeugt; externe Aktionen bleiben blockiert.", last_checkpoint: { phase: "completed", action: "task_reasoning_and_result_generation", at: now.toISOString() } }).eq("id", currentStep.id));
      await one(db.from("task_ai_results").insert({
        run_id: run.id, task_id: task.id, result_type: "task_execution_completed",
        summary: modelResult.summary,
        source_refs: modelResult.evidence,
        executed: modelResult.executed,
        created: modelResult.created,
        prepared: modelResult.prepared,
        blocked: modelResult.blocked,
        next_steps: modelResult.next_steps,
        evidence: modelResult.evidence,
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
