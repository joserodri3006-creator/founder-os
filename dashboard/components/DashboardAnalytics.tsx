"use client";

import { useMemo } from "react";

type TrendPoint = {
  date: string;
  users: number;
  newUsers: number;
  sessions: number;
  pageViews: number;
  engagementRate: number;
};

type BreakdownPoint = { name: string; users: number; sessions: number; pageViews: number };

type AnalyticsData = {
  configured?: boolean;
  status?: "ready" | "no_data" | "not_configured" | "error";
  period?: { start?: string; end?: string; label?: string };
  summary?: { users: number; newUsers: number; sessions: number; pageViews: number; engagementRate: number } | null;
  trend?: TrendPoint[];
  sources?: BreakdownPoint[];
  countries?: BreakdownPoint[];
  updated_at?: string;
};

function numberLabel(value: number | undefined) {
  return (value ?? 0).toLocaleString("de-DE");
}
function metricLabel(data: AnalyticsData | null, value: number | undefined) {
  return data?.status === "ready" ? numberLabel(value) : "Nicht verfügbar";
}

function percentLabel(value: number | undefined) {
  return `${((value ?? 0) * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
}

function dateLabel(value: string) {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
}

function statusText(status: AnalyticsData["status"]) {
  if (status === "not_configured") return "Analytics ist für dieses Venture noch nicht konfiguriert";
  if (status === "no_data") return "Keine Analyticsdaten im ausgewählten Zeitraum";
  if (status === "error") return "Analyticsdaten konnten nicht geladen werden";
  return "GA4 · Besucher und Sitzungen";
}

export function DashboardAnalytics({ data, loading, error }: { data: AnalyticsData | null; loading: boolean; error: string | null }) {
  const points = data?.trend ?? [];
  const maxUsers = useMemo(() => Math.max(1, ...points.map((point) => point.users)), [points]);
  const summary = data?.summary;

  return (
    <section className="mb-7 rounded-2xl border border-[#D1D5E8] bg-white p-5 shadow-[0_2px_12px_rgba(27,42,94,0.08)] sm:p-6" aria-labelledby="website-analytics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96E]">Website</p>
          <h2 id="website-analytics" className="mt-1 text-lg font-semibold text-[#14193A]">Besucher und Website-Analytics</h2>
          <p className="mt-1 text-xs text-[#8A90A3]">{data?.period?.label ?? "GA4-Daten für den ausgewählten Zeitraum"}{data?.updated_at ? ` · Aktualisiert ${new Date(data.updated_at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}` : ""}</p>
        </div>
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${data?.status === "ready" ? "bg-[#EEF7F0] text-[#237A3B]" : "bg-[#FFF7E8] text-[#A16207]"}`}>
          {error ?? statusText(data?.status)}
        </span>
      </div>

      {loading ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Website-Analytics lädt">
          {[1, 2, 3, 4].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-[#F0F2F8]" />)}
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AnalyticsMetric label="Besucher" value={metricLabel(data, summary?.users)} />
            <AnalyticsMetric label="Neue Besucher" value={metricLabel(data, summary?.newUsers)} />
            <AnalyticsMetric label="Sitzungen" value={metricLabel(data, summary?.sessions)} />
            <AnalyticsMetric label="Seitenaufrufe" value={metricLabel(data, summary?.pageViews)} />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-[#6B7280]"><span>Besucherentwicklung</span><span>Engagement Rate: {percentLabel(summary?.engagementRate)}</span></div>
              {points.length ? <div className="flex h-28 items-end gap-1 border-b border-[#E6E8F0] px-1">{points.map((point) => <div key={point.date} className="group flex h-full flex-1 items-end" title={`${dateLabel(point.date)}: ${numberLabel(point.users)} Besucher`}><div className="w-full rounded-t bg-[#3A5BA0] transition group-hover:bg-[#C8A96E]" style={{ height: `${Math.max(4, (point.users / maxUsers) * 100)}%` }} /></div>)}</div> : <div className="flex h-28 items-center justify-center rounded-xl bg-[#F7F8FC] text-sm text-[#6B7280]">{statusText(data?.status)}</div>}
              {points.length > 1 && <div className="mt-2 flex justify-between text-[10px] text-[#8A90A3]"><span>{dateLabel(points[0].date)}</span><span>{dateLabel(points[points.length - 1].date)}</span></div>}
            </div>
            <div className="rounded-xl bg-[#F7F8FC] p-4 text-sm text-[#374151] lg:min-w-52">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Datenquelle</p>
              <p className="mt-2 font-medium text-[#14193A]">Google Analytics 4</p>
              <p className="mt-1 text-xs text-[#8A90A3]">Serverseitig abgerufen und nicht im Browser exponiert</p>
            </div>
          </div>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <BreakdownList title="Traffic-Quellen" subtitle="Quelle / Medium nach Sitzungen" items={data?.sources ?? []} />
            <BreakdownList title="Geografie" subtitle="Länder nach Sitzungen" items={data?.countries ?? []} />
          </div>
        </>
      )}
    </section>
  );
}

function AnalyticsMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-[#F7F8FC] p-3"><p className="text-xs text-[#6B7280]">{label}</p><p className="mt-2 text-xl font-semibold tabular-nums text-[#14193A]">{value}</p></div>;
}

function BreakdownList({ title, subtitle, items }: { title: string; subtitle: string; items: BreakdownPoint[] }) {
  return <div className="rounded-xl border border-[#EEF0F7] bg-[#FBFBFD] p-4">
    <div className="flex items-baseline justify-between gap-3"><div><h3 className="font-semibold text-[#14193A]">{title}</h3><p className="mt-1 text-[11px] text-[#8A90A3]">{subtitle}</p></div><span className="text-[11px] font-semibold uppercase tracking-wide text-[#C8A96E]">GA4</span></div>
    {items.length ? <div className="mt-4 divide-y divide-[#EEF0F7]">{items.map((item) => <div key={item.name} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 truncate text-[#374151]" title={item.name}>{item.name}</span><span className="shrink-0 text-right text-xs text-[#6B7280]">{numberLabel(item.sessions)} Sitzungen<br /><span className="text-[10px] text-[#8A90A3]">{numberLabel(item.users)} Besucher</span></span></div>)}</div> : <p className="mt-4 rounded-lg bg-white px-3 py-4 text-center text-sm text-[#6B7280]">Keine Daten im Zeitraum</p>}
  </div>;
}
