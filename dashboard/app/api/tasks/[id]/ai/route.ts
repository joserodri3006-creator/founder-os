import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { canUseSection, getMcpAccess } from "@/lib/mcp-access";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const access = (await getMcpAccess(user.id)) ?? (user.email === "jose.rodri3006@gmail.com" ? { isFounder: true, roles: [] } : null);
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (user.email === "jose.rodri3006@gmail.com") access.isFounder = true;

  const { data: task } = await supabaseAdmin.from("tasks").select("id,venture,entity_type,ai_enabled").eq("id", id).maybeSingle();
  if (!task || !canUseSection(access, task.venture, task.entity_type === "lead" ? "leads" : "customers", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [{ data: plan }, { data: runs }, { data: history }, { data: results }] = await Promise.all([
    supabaseAdmin.from("task_ai_plans").select("*").eq("task_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabaseAdmin.from("task_ai_runs").select("*").eq("task_id", id).order("created_at", { ascending: false }).limit(8),
    supabaseAdmin.from("task_ai_automation_history").select("id,ai_enabled,changed_by_type,source,task_status,created_at").eq("task_id", id).order("created_at", { ascending: false }).limit(8),
    supabaseAdmin.from("task_ai_results").select("id,result_type,summary,executed,created,prepared,blocked,next_steps,evidence,created_at").eq("task_id", id).order("created_at", { ascending: false }).limit(8),
  ]);

  const steps = plan
    ? (await supabaseAdmin.from("task_ai_plan_steps").select("*").eq("plan_id", plan.id).order("step_order", { ascending: true })).data ?? []
    : [];
  return NextResponse.json({ ai_enabled: task.ai_enabled, plan: plan ?? null, steps, runs: runs ?? [], results: results ?? [], history: history ?? [] });
}
