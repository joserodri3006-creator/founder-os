"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Task = { id: string; title: string; venture: string; status: string; ai_enabled: boolean; due_date: string | null };
type Run = { id: string; task_id: string; status: string; trigger_source: string; started_at: string; finished_at: string | null; error_message: string | null };
type Result = { id: string; task_id: string; summary: string; executed: string[]; blocked: string[]; next_steps: string[]; created_at: string };

const runLabels: Record<string, string> = { running: "Wird gerade ausgeführt", completed: "Erfolgreich abgeschlossen", failed: "Fehlgeschlagen", paused: "Wartet auf Prüfung" };
const triggerLabels: Record<string, string> = { scheduled: "Automatisch", manual: "Manuell gestartet", resume: "Fortgesetzt" };

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "—";
}

export default function HermesTaskDashboard({ venture }: { venture: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/tasks/ai/dashboard?venture=${encodeURIComponent(venture)}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Dashboard konnte nicht geladen werden.");
    const data = await res.json();
    setTasks(data.tasks ?? []); setRuns(data.runs ?? []); setResults(data.results ?? []);
  }, [venture]);

  useEffect(() => { void load().catch(e => setError(e.message)); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => { void load().catch(() => undefined); }, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const latestRun = runs[0];
  const activeRun = runs.find(run => run.status === "running");
  const latestResult = results[0];
  const visibleTasks = useMemo(() => new Map(tasks.map(task => [task.id, task])), [tasks]);
  const displayRuns = runs.filter(run => visibleTasks.has(run.task_id));

  async function startJob() {
    setRunning(true); setError("");
    try {
      const res = await fetch("/api/tasks/ai/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limit: 10 }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Job konnte nicht gestartet werden.");
      await load(); setExpanded(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Job konnte nicht gestartet werden."); }
    finally { setRunning(false); }
  }

  return <section className="mb-5 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2.5 shadow-sm" aria-label="Hermes-Aufgabenagent">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="mr-auto flex min-w-0 items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${activeRun || running ? "animate-pulse bg-amber-500" : "bg-emerald-500"}`} />
        <strong className="text-xs text-indigo-950">Hermes-Aufgabenagent</strong>
        <span className="text-[11px] text-indigo-800/70">{activeRun || running ? "Job läuft…" : latestRun ? `${runLabels[latestRun.status] ?? latestRun.status} · ${formatDate(latestRun.started_at)}` : "Noch kein Lauf"}</span>
      </div>
      <span className="text-[11px] text-indigo-800/70">07:00 · 13:00 · 19:00 Uhr</span>
      <span className="text-[11px] text-indigo-800/70">{tasks.length} freigegebene Aufgaben · {runs.length} Läufe · {results.length} Ergebnisse</span>
      <button type="button" onClick={() => setExpanded(v => !v)} className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-900">{expanded ? "Details schließen" : "Details"}</button>
      <button type="button" disabled={running || Boolean(activeRun)} onClick={startJob} className="rounded-md bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{running || activeRun ? "Läuft…" : "Jetzt starten"}</button>
    </div>
    {error && <p className="mt-2 text-[11px] text-red-700">{error}</p>}
    {expanded && <div className="mt-3 grid gap-2 border-t border-indigo-100 pt-3 md:grid-cols-2">
      <div className="rounded-lg bg-white/80 p-2.5 text-[11px] text-gray-700"><p className="mb-1 font-semibold text-indigo-950">Letzter Lauf</p><p>Status: {latestRun ? runLabels[latestRun.status] ?? latestRun.status : "Noch kein Lauf"}</p><p>Gestartet: {formatDate(latestRun?.started_at)}</p><p>Auslöser: {latestRun ? triggerLabels[latestRun.trigger_source] ?? latestRun.trigger_source : "—"}</p>{latestRun?.error_message && <p className="mt-1 text-red-700">Hinweis: {latestRun.error_message}</p>}</div>
      <div className="rounded-lg bg-white/80 p-2.5 text-[11px] text-gray-700"><p className="mb-1 font-semibold text-indigo-950">Letztes Ergebnis</p>{latestResult ? <><div className="whitespace-pre-wrap leading-5">{latestResult.summary}</div><p className="mt-1">Interner Schritt: Aufgabe geprüft und Ergebnis dokumentiert</p><p>Externe Aktionen: keine ausgeführt</p></> : <p>Noch kein Ergebnis vorhanden.</p>}</div>
      <div className="md:col-span-2"><p className="mb-1 text-[11px] font-semibold text-indigo-950">Verarbeitete Aufgaben</p><ul className="space-y-1">{displayRuns.slice(0, 8).map(run => <li key={run.id} className="flex flex-wrap gap-2 rounded-md bg-white/70 px-2 py-1.5 text-[11px] text-gray-700"><span>{runLabels[run.status] ?? run.status}</span><Link href={`/aufgaben#task-${run.task_id}`} className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-950">{visibleTasks.get(run.task_id)!.title}</Link><span className="ml-auto text-gray-400">{formatDate(run.started_at)}</span></li>)}</ul></div>
    </div>}
  </section>;
}
