import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

type Period = "week" | "month" | "quarter" | "year";
type MetricValue = { value?: string };
type ReportRow = { dimensionValues?: Array<{ value?: string }>; metricValues?: MetricValue[] };

type DateRange = {
  start: string;
  end: string;
  label: string;
};

const PERIODS = new Set<Period>(["week", "month", "quarter", "year"]);
const PROPERTY_ENV: Record<string, string> = {
  online_first: "GA4_PROPERTY_ONLINE_FIRST",
  itaba: "GA4_PROPERTY_ITABA",
  blazed_outfitters: "GA4_PROPERTY_BLAZED_OUTFITTERS",
  brandary: "GA4_PROPERTY_BRANDARY",
  droplane: "GA4_PROPERTY_DROPLANE",
  worknest: "GA4_PROPERTY_WORKNEST",
};

// Public GA4 property IDs are safe defaults. Override them per deployment when needed.
const PROPERTY_DEFAULTS: Record<string, string> = {
  online_first: "428112397",
  itaba: "552991039",
  blazed_outfitters: "467741453",
};

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getDateRange(period: Period, asOf: string): DateRange {
  const end = new Date(`${asOf}T00:00:00.000Z`);
  const start = new Date(end);

  if (period === "week") {
    const day = start.getUTCDay() || 7;
    start.setUTCDate(start.getUTCDate() - day + 1);
  } else if (period === "month") {
    start.setUTCDate(1);
  } else if (period === "quarter") {
    start.setUTCMonth(Math.floor(start.getUTCMonth() / 3) * 3, 1);
  } else {
    start.setUTCMonth(0, 1);
  }

  return { start: dateOnly(start), end: dateOnly(end), label: `${dateOnly(start)} bis ${dateOnly(end)}` };
}

function env(name: string) {
  return process.env[name]?.trim().replace(/^['"]|['"]$/g, "") || "";
}

function metric(row: ReportRow | undefined, index: number) {
  return Number(row?.metricValues?.[index]?.value ?? 0) || 0;
}

function getPropertyId(venture: string) {
  const envName = PROPERTY_ENV[venture];
  return envName ? (env(envName) || PROPERTY_DEFAULTS[venture] || "").replace(/^properties\//, "") : "";
}

async function getAccessToken() {
  const clientId = env("GOOGLE_ANALYTICS_CLIENT_ID") || env("GOOGLE_CLIENT_ID");
  const clientSecret = env("GOOGLE_ANALYTICS_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET");
  const refreshToken = env("GOOGLE_ANALYTICS_REFRESH_TOKEN") || env("GOOGLE_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) return null;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Google OAuth token refresh failed (${response.status})`);
  const body = await response.json() as { access_token?: string };
  if (!body.access_token) throw new Error("Google OAuth response did not contain an access token");
  return body.access_token;
}

type Report = { rows?: ReportRow[]; totals?: ReportRow[] };

async function runReport(accessToken: string, propertyId: string, range: DateRange, dimension: string, metrics: string[], orderByMetric?: string): Promise<Report> {
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      dateRanges: [{ startDate: range.start, endDate: range.end }],
      dimensions: [{ name: dimension }],
      metrics: metrics.map((name) => ({ name })),
      orderBys: orderByMetric ? [{ metric: { metricName: orderByMetric }, desc: true }] : [{ dimension: { dimensionName: dimension } }],
      limit: 1000,
      metricAggregations: ["TOTAL"],
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Google Analytics report failed (${response.status}): ${detail.slice(0, 240)}`);
  }
  return response.json() as Promise<Report>;
}

export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const venture = params.get("venture") ?? "";
  const period = (params.get("period") ?? "month") as Period;
  const asOf = params.get("as_of") ?? dateOnly(new Date());

  if (!venture) return NextResponse.json({ error: "venture parameter required" }, { status: 400 });
  if (!PERIODS.has(period)) return NextResponse.json({ error: "invalid period" }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return NextResponse.json({ error: "invalid as_of date" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const propertyId = getPropertyId(venture);
  const range = getDateRange(period, asOf);
  if (!propertyId) {
    return NextResponse.json({ configured: false, status: "not_configured", venture, period: range, summary: null, trend: [] }, { headers: { "cache-control": "private, max-age=300" } });
  }

  try {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      return NextResponse.json({ configured: false, status: "not_configured", reason: "Google Analytics credentials are not configured", venture, propertyId, period: range, summary: null, trend: [] }, { headers: { "cache-control": "private, max-age=300" } });
    }

    const [dailyResult, sourceResult, countryResult] = await Promise.allSettled([
      runReport(accessToken, propertyId, range, "date", ["totalUsers", "newUsers", "sessions", "screenPageViews", "engagementRate"]),
      runReport(accessToken, propertyId, range, "sessionSourceMedium", ["totalUsers", "sessions", "screenPageViews"], "sessions"),
      runReport(accessToken, propertyId, range, "country", ["totalUsers", "sessions", "screenPageViews"], "sessions"),
    ]);
    if (dailyResult.status === "rejected") throw dailyResult.reason;
    if (sourceResult.status === "rejected") console.error("analytics source report:", sourceResult.reason);
    if (countryResult.status === "rejected") console.error("analytics country report:", countryResult.reason);

    const report = dailyResult.value;
    const rows = report.rows ?? [];
    const total = report.totals?.[0];
    const aggregate = (index: number) => total ? metric(total, index) : rows.reduce((sum, row) => sum + metric(row, index), 0);
    const engagementRate = total ? metric(total, 4) : rows.reduce((weighted, row) => weighted + metric(row, 4) * metric(row, 2), 0) / Math.max(1, rows.reduce((sum, row) => sum + metric(row, 2), 0));
    const trend = rows.map((row) => ({
      date: row.dimensionValues?.[0]?.value ?? "",
      users: metric(row, 0),
      newUsers: metric(row, 1),
      sessions: metric(row, 2),
      pageViews: metric(row, 3),
      engagementRate: metric(row, 4),
    }));
    const breakdown = (result: PromiseSettledResult<Report>) => result.status === "fulfilled"
      ? (result.value.rows ?? []).map((row) => ({
        name: row.dimensionValues?.[0]?.value || "(nicht zugeordnet)",
        users: metric(row, 0),
        sessions: metric(row, 1),
        pageViews: metric(row, 2),
      })).slice(0, 8)
      : [];

    const retrievedAt = new Date().toISOString();
    return NextResponse.json({
      configured: true,
      status: rows.length ? "ready" : "no_data",
      updated_at: retrievedAt,
      venture,
      propertyId,
      period: range,
      summary: {
        users: aggregate(0),
        newUsers: aggregate(1),
        sessions: aggregate(2),
        pageViews: aggregate(3),
        engagementRate,
      },
      trend,
      sources: breakdown(sourceResult),
      countries: breakdown(countryResult),
    }, { headers: { "cache-control": "private, max-age=900, stale-while-revalidate=3600" } });
  } catch (error) {
    console.error("analytics route:", error instanceof Error ? error.message : error);
    return NextResponse.json({ configured: true, status: "error", venture, propertyId, period: range, summary: null, trend: [], updated_at: new Date().toISOString(), error: "Analyticsdaten konnten nicht geladen werden" }, { status: 502, headers: { "cache-control": "private, max-age=60" } });
  }
}
