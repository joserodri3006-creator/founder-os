import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { asNumber, GOAL_DIRECTIONS, GOAL_PERIODS, GOAL_SOURCES, isGoalMetric } from "@/lib/goals";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json().catch(() => null) as Record<string, any> | null;
  if (!body) return NextResponse.json({ error: "Ungültiger JSON-Body" }, { status: 400 });
  if (body.metric_key !== undefined && !isGoalMetric(body.metric_key)) return NextResponse.json({ error: "Ungültige Kennzahl" }, { status: 400 });
  if (body.period_type !== undefined && !GOAL_PERIODS.includes(body.period_type)) return NextResponse.json({ error: "Ungültiger Zielzeitraum" }, { status: 400 });
  if ((body.period_start !== undefined && !DATE_RE.test(body.period_start)) || (body.period_end !== undefined && !DATE_RE.test(body.period_end))) return NextResponse.json({ error: "Ungültiges Datum" }, { status: 400 });
  if (body.target_value !== undefined && (asNumber(body.target_value) === null || asNumber(body.target_value)! < 0)) return NextResponse.json({ error: "Soll-Wert muss eine nicht-negative Zahl sein" }, { status: 400 });
  if (body.direction !== undefined && !GOAL_DIRECTIONS.includes(body.direction)) return NextResponse.json({ error: "Ungültige Zielrichtung" }, { status: 400 });
  if (body.source_mode !== undefined && !GOAL_SOURCES.includes(body.source_mode)) return NextResponse.json({ error: "Ungültige Ist-Quelle" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const fields = ["venture", "parent_goal_id", "name", "metric_key", "period_type", "period_start", "period_end", "target_value", "unit", "direction", "source_mode", "notes"] as const;
  const updates: Record<string, any> = {};
  for (const field of fields) if (body[field] !== undefined) updates[field] = field === "target_value" ? asNumber(body[field]) : body[field];
  // Das Formular sendet "" fuer "Keines"; die uuid-Spalte braucht null.
  if (updates.parent_goal_id !== undefined) updates.parent_goal_id = updates.parent_goal_id || null;
  if (updates.period_start && updates.period_end && updates.period_end < updates.period_start) return NextResponse.json({ error: "Ungültiger Zielzeitraum" }, { status: 400 });
  if (Object.keys(updates).length) {
    const { error } = await supabase.from("venture_goals").update(updates).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (body.manual_actual_value !== undefined && body.source_mode !== "automatic") {
    const actual = asNumber(body.manual_actual_value);
    if (actual === null) return NextResponse.json({ error: "Ist-Wert muss eine Zahl sein" }, { status: 400 });
    // Ein Wert je Ziel und Tag: ein weiterer Eintrag am selben Tag ersetzt den bisherigen.
    const measuredAt = new Date().toISOString();
    const { error } = await supabase.from("goal_actuals").upsert({ goal_id: id, actual_value: actual, source_type: "manual", source_status: "ready", source_updated_at: null, measured_at: measuredAt, measurement_day: measuredAt.slice(0, 10), notes: body.manual_notes || null }, { onConflict: "goal_id,measurement_day" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const { data, error } = await supabase.from("venture_goals").select("*").eq("id", id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { error } = await supabase.from("venture_goals").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
