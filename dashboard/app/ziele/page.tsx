"use client";

import { useEffect, useMemo, useState } from "react";
import { useVenture } from "@/context/VentureContext";
import { GOAL_DIRECTIONS, GOAL_METRICS, GOAL_PERIODS, calculateGoalResult, type GoalDirection, type GoalPeriod } from "@/lib/goals";

type Goal = {
  id: string; name: string; metric_key: keyof typeof GOAL_METRICS; period_type: GoalPeriod; period_start: string; period_end: string;
  target_value: number; unit: string; direction: GoalDirection; source_mode: "automatic" | "manual"; parent_goal_id?: string | null;
  actual?: { value: number | null; status: string; source_type: string; updated_at?: string | null }; variance: number | null; achievement: number | null;
};

const periodLabels: Record<GoalPeriod, string> = { week: "Woche", month: "Monat", quarter: "Quartal", year: "Jahr" };
const initialForm = { name: "", metric_key: "new_leads" as keyof typeof GOAL_METRICS, period_type: "month" as GoalPeriod, period_start: new Date().toISOString().slice(0, 8) + "01", period_end: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10), target_value: "", unit: "count", direction: "at_least" as GoalDirection, source_mode: "automatic", parent_goal_id: "", manual_actual_value: "", notes: "" };

function money(value: number | null, unit: string) { if (value === null) return "Nicht verfügbar"; return unit === "EUR" ? `${value.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR` : value.toLocaleString("de-DE"); }
function dateLabel(value: string) { return new Date(`${value}T00:00:00`).toLocaleDateString("de-DE"); }
function statusLabel(status: string) { return ({ ready: "Bereit", no_data: "Keine Daten", missing: "Fehlt", error: "Fehler" } as Record<string, string>)[status] ?? status; }

export default function ZielePage() {
  const { venture } = useVenture();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!venture) return;
    setLoading(true); setError(null);
    try {
      const response = await fetch(`/api/ziele?venture=${encodeURIComponent(venture)}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Ziele konnten nicht geladen werden");
      setGoals(body.goals ?? []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ziele konnten nicht geladen werden"); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [venture]);

  const parents = useMemo(() => goals.filter((goal) => goal.id !== editingId), [goals, editingId]);
  function update<K extends keyof typeof initialForm>(key: K, value: (typeof initialForm)[K]) { setForm((current) => ({ ...current, [key]: value })); }
  function edit(goal: Goal) {
    setEditingId(goal.id);
    setForm({ name: goal.name, metric_key: goal.metric_key, period_type: goal.period_type, period_start: goal.period_start, period_end: goal.period_end, target_value: String(goal.target_value), unit: goal.unit, direction: goal.direction, source_mode: goal.source_mode, parent_goal_id: goal.parent_goal_id ?? "", manual_actual_value: goal.actual?.source_type === "manual" && goal.actual.value !== null ? String(goal.actual.value) : "", notes: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function reset() { setEditingId(null); setForm({ ...initialForm }); }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!venture) return;
    setSaving(true); setError(null);
    const payload = { ...form, venture, target_value: Number(form.target_value), manual_actual_value: form.manual_actual_value === "" ? undefined : Number(form.manual_actual_value) };
    try {
      const response = await fetch(editingId ? `/api/ziele/${editingId}` : "/api/ziele", { method: editingId ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Ziel konnte nicht gespeichert werden");
      reset(); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ziel konnte nicht gespeichert werden"); }
    finally { setSaving(false); }
  }
  async function remove(goal: Goal) {
    if (!window.confirm(`Ziel „${goal.name}" wirklich löschen?`)) return;
    const response = await fetch(`/api/ziele/${goal.id}`, { method: "DELETE" });
    if (!response.ok) { const body = await response.json(); setError(body.error ?? "Ziel konnte nicht gelöscht werden"); return; }
    await load();
  }

  return <div className="mx-auto max-w-7xl px-4 py-5 sm:p-8">
    <header className="mb-7"><p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C8A96E]">Founder OS · Steuerung</p><h1 className="text-[30px] font-light tracking-tight text-[#14193A]" style={{ fontFamily: "var(--font-serif)" }}>Ziele und Soll-Ist-Vergleich</h1><p className="mt-1 text-sm text-[#6B7280]">Ziele für {venture} erfassen, mit operativen Teilzielen verknüpfen und historisch auswerten.</p></header>
    {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    <form onSubmit={save} className="mb-8 rounded-2xl border border-[#D1D5E8] bg-white p-5 shadow-sm sm:p-6"><div className="mb-5 flex items-center justify-between"><div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96E]">{editingId ? "Ziel bearbeiten" : "Neues Ziel"}</p><h2 className="mt-1 text-lg font-semibold text-[#14193A]">Soll-Wert hinterlegen</h2></div>{editingId && <button type="button" onClick={reset} className="text-sm font-medium text-[#3A5BA0]">Abbrechen</button>}</div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"><Field label="Bezeichnung"><input required value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="z. B. Monatsumsatz" /></Field><Field label="Kennzahl"><select value={form.metric_key} onChange={(e) => update("metric_key", e.target.value as keyof typeof GOAL_METRICS)}>{Object.entries(GOAL_METRICS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field label="Zeitraum"><select value={form.period_type} onChange={(e) => update("period_type", e.target.value as GoalPeriod)}>{GOAL_PERIODS.map((period) => <option key={period} value={period}>{periodLabels[period]}</option>)}</select></Field><Field label="Soll-Wert"><input required type="number" min="0" step="0.01" value={form.target_value} onChange={(e) => update("target_value", e.target.value)} /></Field><Field label="Von"><input required type="date" value={form.period_start} onChange={(e) => update("period_start", e.target.value)} /></Field><Field label="Bis"><input required type="date" value={form.period_end} onChange={(e) => update("period_end", e.target.value)} /></Field><Field label="Einheit"><select value={form.unit} onChange={(e) => update("unit", e.target.value)}><option value="count">Anzahl</option><option value="EUR">EUR</option><option value="percent">Prozent</option></select></Field><Field label="Richtung"><select value={form.direction} onChange={(e) => update("direction", e.target.value as GoalDirection)}><option value="at_least">Mindestens Soll</option><option value="at_most">Höchstens Soll</option></select></Field><Field label="Ist-Quelle"><select value={form.source_mode} onChange={(e) => update("source_mode", e.target.value)}><option value="automatic">Automatisch aus Datenquelle</option><option value="manual">Manueller Ist-Wert</option></select></Field><Field label="Übergeordnetes Ziel"><select value={form.parent_goal_id} onChange={(e) => update("parent_goal_id", e.target.value)}><option value="">Keines</option>{parents.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select></Field>{form.source_mode === "manual" && <Field label="Manueller Ist-Wert"><input type="number" min="0" step="0.01" value={form.manual_actual_value} onChange={(e) => update("manual_actual_value", e.target.value)} placeholder="z. B. 12500" /></Field>}</div>
      <div className="mt-5 flex justify-end"><button disabled={saving} className="rounded-lg bg-[#1B2A5E] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Speichert…" : editingId ? "Ziel aktualisieren" : "Ziel speichern"}</button></div>
    </form>
    <section className="rounded-2xl border border-[#D1D5E8] bg-white shadow-sm"><div className="border-b border-[#EEF0F7] px-5 py-4 sm:px-6"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96E]">Historie</p><h2 className="mt-1 text-lg font-semibold text-[#14193A]">Ziele, Ist-Werte und Abweichungen</h2><p className="mt-1 text-xs text-[#8A90A3]">Historische Zielperioden bleiben erhalten und werden aus den hinterlegten Quellen erneut berechnet.</p></div>{loading ? <div className="p-8 text-center text-sm text-[#6B7280]">Ziele werden geladen…</div> : goals.length === 0 ? <div className="p-8 text-center text-sm text-[#6B7280]">Noch keine Ziele für dieses Venture hinterlegt.</div> : <div className="divide-y divide-[#EEF0F7]">{goals.map((goal) => { const hasActual = goal.actual?.status === "ready" && goal.actual.value !== null && goal.actual.value !== undefined; const actualValue = hasActual ? goal.actual?.value ?? null : null; const result = calculateGoalResult(Number(goal.target_value), actualValue, goal.direction); return <article key={goal.id} className="grid gap-4 px-5 py-5 lg:grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_0.9fr_auto] lg:items-center sm:px-6"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#14193A]">{goal.name}</h3><span className="rounded-full bg-[#EEF0F7] px-2 py-0.5 text-[10px] font-semibold text-[#1B2A5E]">{periodLabels[goal.period_type]}</span></div><p className="mt-1 text-xs text-[#8A90A3]">{GOAL_METRICS[goal.metric_key]} · {dateLabel(goal.period_start)} bis {dateLabel(goal.period_end)}{goal.parent_goal_id ? " · Teilziel" : ""}</p></div><Metric label="Soll" value={money(Number(goal.target_value), goal.unit)} /><Metric label="Ist" value={money(actualValue, goal.unit)} /><Metric label="Abweichung" value={result.variance === null ? "Nicht verfügbar" : money(result.variance, goal.unit)} /><Metric label="Zielerreichung" value={result.achievement === null ? statusLabel(goal.actual?.status ?? "missing") : `${result.achievement.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`} /><div className="flex gap-2 lg:justify-end"><button onClick={() => edit(goal)} className="rounded-lg border border-[#D1D5E8] px-3 py-2 text-xs font-semibold text-[#1B2A5E]">Bearbeiten</button><button onClick={() => remove(goal)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">Löschen</button></div></article>; })}</div>}</section>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="text-xs font-semibold text-[#4B5563]">{label}<span className="mt-1 block">{children}</span></label>; }
function Metric({ label, value }: { label: string; value: string }) { return <div><p className="text-[11px] text-[#8A90A3]">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums text-[#14193A]">{value}</p></div>; }
