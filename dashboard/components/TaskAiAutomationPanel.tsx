"use client";

import { useEffect, useState } from "react";

type AiData = {
  ai_enabled: boolean;
  plan: { status: string; plan_version: number; created_at: string; updated_at: string } | null;
  steps: { id: string; step_order: number; title: string; status: string; result_summary: string | null; blocked_reason: string | null }[];
  runs: { id: string; status: string; agent_name: string; trigger_source: string; created_at: string; error_message: string | null }[];
  results: { id: string; summary: string; executed: string[]; created: string[]; prepared: string[]; blocked: string[]; next_steps: string[]; evidence: string[]; created_at: string }[];
  history: { id: string; ai_enabled: boolean; changed_by_type: string; source: string; task_status: string; created_at: string }[];
};

const planLabels: Record<string, string> = {
  draft: "Plan wird vorbereitet", active: "Plan aktiv", completed: "Plan abgeschlossen",
  completed_with_open_steps: "Abgeschlossen, offene Schritte", paused: "Pausiert", cancelled: "Abgebrochen",
};
const runLabels: Record<string, string> = {
  queued: "Warteschlange", running: "Läuft", waiting_for_confirmation: "Wartet auf Bestätigung",
  waiting_for_input: "Wartet auf Eingabe", completed: "Abgeschlossen", failed: "Fehlgeschlagen", paused: "Pausiert", cancelled: "Abgebrochen",
};
const stepLabels: Record<string, string> = { open: "Offen", in_progress: "In Arbeit", done: "Erledigt", skipped: "Übersprungen", paused: "Wartet auf Prüfung" };

function humanAction(value: string) {
  if (value === "internal_task_checkpoint") return "Interne Aufgabenprüfung";
  if (value === "structured_internal_result") return "Strukturiertes Ergebnis gespeichert";
  if (value.startsWith("document:")) return `Ergebnisdokument erstellt: ${value.slice("document:".length)}`;
  return value.replaceAll("_", " ");
}

export default function TaskAiAutomationPanel({ taskId, enabled }: { taskId: string; enabled: boolean }) {
  const [data, setData] = useState<AiData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`/api/tasks/${taskId}/ai`, { cache: "no-store" }).then(async (res) => {
      if (!res.ok) throw new Error();
      setData(await res.json());
    }).catch(() => setError(true));
  }, [taskId]);

  const latestRun = data?.runs?.[0];
  const reviewNeeded = latestRun?.status === "waiting_for_confirmation" || latestRun?.status === "waiting_for_input" || data?.plan?.status === "completed_with_open_steps";
  const completedSteps = data?.steps.filter(step => step.status === "done").length ?? 0;

  return (
    <section className="mb-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3" aria-label="Hermes-Verarbeitung">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-indigo-950">Hermes-Verarbeitung</h3>
          <p className="mt-0.5 text-xs text-indigo-800/75">KI-Freigabe, Verarbeitung und menschliche Review bleiben getrennt.</p>
        </div>
        <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${enabled ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>
          {enabled ? "KI freigegeben" : "Manuell"}
        </span>
      </div>

      {error ? <p className="mt-3 text-xs text-gray-500">Verarbeitungsdaten konnten nicht geladen werden.</p> : !data ? <p className="mt-3 text-xs text-gray-500">Verarbeitungsdaten werden geladen…</p> : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-md bg-white/80 p-2"><p className="text-[10px] uppercase tracking-wide text-gray-500">Plan</p><p className="mt-1 text-xs font-medium text-gray-900">{data.plan ? planLabels[data.plan.status] ?? data.plan.status : "Noch kein Plan"}</p></div>
            <div className="rounded-md bg-white/80 p-2"><p className="text-[10px] uppercase tracking-wide text-gray-500">Schritte</p><p className="mt-1 text-xs font-medium text-gray-900">{completedSteps}/{data.steps.length} erledigt</p></div>
            <div className="rounded-md bg-white/80 p-2"><p className="text-[10px] uppercase tracking-wide text-gray-500">Verarbeitung</p><p className="mt-1 text-xs font-medium text-gray-900">{latestRun ? runLabels[latestRun.status] ?? latestRun.status : "Noch nicht gestartet"}</p></div>
          </div>

          {reviewNeeded && <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-900">Review erforderlich: Hermes wartet auf eine menschliche Bestätigung oder Eingabe.</p>}
          {data.steps.length > 0 && <div className="mt-3"><p className="mb-1 text-xs font-medium text-indigo-950">Plan-Schritte</p><ol className="space-y-1">{data.steps.map(step => <li key={step.id} className="flex items-center gap-2 text-xs text-gray-700"><span className="w-5 text-gray-400">{step.step_order}.</span><span className={step.status === "done" ? "line-through text-gray-400" : ""}>{step.title}</span><span className="ml-auto text-[10px] text-gray-500">{stepLabels[step.status] ?? step.status}</span></li>)}</ol></div>}
          {data.results.length > 0 && <details className="mt-3" open><summary className="cursor-pointer text-xs font-semibold text-indigo-950">Was wurde gemacht? ({data.results.length})</summary><div className="mt-2 space-y-2">{data.results.map(result => <article key={result.id} className="rounded-md border border-indigo-100 bg-white p-2.5 text-[11px] text-gray-700"><div className="font-medium whitespace-pre-wrap leading-5 text-gray-900">{result.summary}</div><p className="mt-1"><strong>Interne Schritte:</strong> {result.executed.concat(result.created).map(humanAction).join(" · ") || "keine"}</p><p><strong>Externe Aktionen:</strong> keine ausgeführt</p><p><strong>Nächster Schritt:</strong> {result.next_steps.join(" ") || "Aufgabe prüfen"}</p><p className="mt-1 text-[10px] text-gray-400">{new Date(result.created_at).toLocaleString("de-DE")}</p></article>)}</div></details>}
          {data.history.length > 0 && <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-indigo-900">Chronik anzeigen ({data.history.length})</summary><ul className="mt-2 space-y-1 text-[11px] text-gray-600">{data.history.map(entry => <li key={entry.id}>{new Date(entry.created_at).toLocaleString("de-DE")}: {entry.ai_enabled ? "KI freigegeben" : "KI deaktiviert"} · {entry.changed_by_type === "assistant" ? "Hermes" : "Mensch"}</li>)}</ul></details>}
        </>
      )}
    </section>
  );
}
