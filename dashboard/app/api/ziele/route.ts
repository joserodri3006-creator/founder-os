import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { asNumber, calculateGoalResult, GOAL_DIRECTIONS, GOAL_METRICS, GOAL_PERIODS, GOAL_SOURCES, isGoalMetric } from "@/lib/goals";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type GoalRow = Record<string, any>;

function validateGoal(body: GoalRow) {
  if (!body.venture || !body.name || !isGoalMetric(body.metric_key)) return "Venture, Name und eine unterstützte Kennzahl sind erforderlich";
  if (!GOAL_PERIODS.includes(body.period_type)) return "Ungültiger Zielzeitraum";
  if (!DATE_RE.test(body.period_start) || !DATE_RE.test(body.period_end) || body.period_end < body.period_start) return "Ungültiger Zielzeitraum";
  if (asNumber(body.target_value) === null || asNumber(body.target_value)! < 0) return "Soll-Wert muss eine nicht-negative Zahl sein";
  if (body.direction && !GOAL_DIRECTIONS.includes(body.direction)) return "Ungültige Zielrichtung";
  if (body.source_mode && !GOAL_SOURCES.includes(body.source_mode)) return "Ungültige Ist-Quelle";
  return null;
}

function latestManual(actuals: GoalRow[] | undefined) {
  return (actuals ?? []).filter((actual) => actual.source_type === "manual").sort((a, b) => String(b.measured_at).localeCompare(String(a.measured_at)))[0] ?? null;
}

async function enrichGoals(supabase: Awaited<ReturnType<typeof createClient>>, goals: GoalRow[]): Promise<GoalRow[]> {
  const automatic = goals.filter((goal) => goal.source_mode === "automatic");
  const specs = [...new Map(automatic.map((goal) => [`${goal.metric_key}|${goal.period_start}|${goal.period_end}`, goal])).values()];
  const calculated = await Promise.all(specs.map(async (goal) => {
    const { data, error } = await supabase.rpc("goal_metric_value", {
      p_venture: goal.venture,
      p_metric_key: goal.metric_key,
      p_period_start: goal.period_start,
      p_period_end: goal.period_end,
    });
    return { key: `${goal.metric_key}|${goal.period_start}|${goal.period_end}`, data: error ? { value: null, status: "error", error: error.message } : data };
  }));
  const values = new Map(calculated.map((item) => [item.key, item.data]));

  return goals.map((goal) => {
    const manual = goal.source_mode === "manual" ? latestManual(goal.goal_actuals) : null;
    const automaticValue = values.get(`${goal.metric_key}|${goal.period_start}|${goal.period_end}`);
    const result = manual
      ? { value: asNumber(manual.actual_value), status: manual.source_status ?? "ready", source_type: "manual", updated_at: manual.source_updated_at ?? manual.measured_at }
      : goal.source_mode === "manual"
        ? { value: null, status: "missing", source_type: "manual", updated_at: null }
        : { value: automaticValue?.status === "ready" ? asNumber(automaticValue?.value) : null, status: automaticValue?.status ?? "error", source_type: "automatic", updated_at: automaticValue?.updated_at ?? null, rows: automaticValue?.rows ?? 0 };
    const target = asNumber(goal.target_value) ?? 0;
    return {
      ...goal,
      goal_actuals: undefined,
      actual: result,
      ...calculateGoalResult(target, result.value, goal.direction),
    };
  });
}

export async function GET(req: NextRequest) {
  const venture = new URL(req.url).searchParams.get("venture");
  if (!venture) return NextResponse.json({ error: "venture ist erforderlich" }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { data, error } = await supabase.from("venture_goals").select("*, goal_actuals(id, actual_value, source_type, source_status, measured_at, source_updated_at, notes)").eq("venture", venture).order("period_start", { ascending: false }).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const enriched = await enrichGoals(supabase, data ?? []);
  const measuredAt = new Date().toISOString();
  const automaticSnapshots = enriched.filter((goal) => goal.source_mode === "automatic").map((goal) => ({ goal_id: goal.id, actual_value: goal.actual?.value ?? 0, source_type: "automatic", source_status: goal.actual?.status ?? "error", source_updated_at: goal.actual?.updated_at ?? null, measured_at: measuredAt, measurement_day: measuredAt.slice(0, 10) }));
  if (automaticSnapshots.length) {
    const { error: snapshotError } = await supabase.from("goal_actuals").upsert(automaticSnapshots, { onConflict: "goal_id,measurement_day" });
    if (snapshotError) console.error("goal_actuals snapshot:", snapshotError.message);
  }
  return NextResponse.json({ goals: enriched, metrics: Object.entries(GOAL_METRICS).map(([key, label]) => ({ key, label })) });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as GoalRow | null;
  if (!body) return NextResponse.json({ error: "Ungültiger JSON-Body" }, { status: 400 });
  const validationError = validateGoal(body);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const payload = { venture: body.venture, parent_goal_id: body.parent_goal_id || null, name: String(body.name).trim(), metric_key: body.metric_key, period_type: body.period_type, period_start: body.period_start, period_end: body.period_end, target_value: asNumber(body.target_value), unit: body.unit || "count", direction: body.direction || "at_least", source_mode: body.source_mode || "automatic", notes: body.notes || null };
  const { data: goal, error } = await supabase.from("venture_goals").insert(payload).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const manual = asNumber(body.manual_actual_value);
  if (payload.source_mode === "manual" && manual !== null) await supabase.from("goal_actuals").insert({ goal_id: goal.id, actual_value: manual, source_type: "manual", source_status: "ready", notes: body.manual_notes || null });
  return NextResponse.json({ goal }, { status: 201 });
}
