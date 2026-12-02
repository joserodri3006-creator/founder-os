import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getMcpAccess } from "@/lib/mcp-access";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const access = (await getMcpAccess(user.id)) ?? (user.email === "jose.rodri3006@gmail.com" ? { isFounder: true } : null);
  if (!access?.isFounder) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const venture = new URL(req.url).searchParams.get("venture");
  let taskQuery = supabaseAdmin.from("tasks").select("id,title,venture,status,ai_enabled,due_date").eq("ai_enabled", true).order("updated_at", { ascending: false }).limit(50);
  if (venture) taskQuery = taskQuery.eq("venture", venture);
  const [{ data: tasks }, { data: runs }, { data: results }] = await Promise.all([
    taskQuery,
    supabaseAdmin.from("task_ai_runs").select("id,task_id,status,agent_name,trigger_source,started_at,finished_at,error_message,created_at").order("created_at", { ascending: false }).limit(30),
    supabaseAdmin.from("task_ai_results").select("id,task_id,result_type,summary,executed,created,prepared,blocked,next_steps,evidence,created_at").order("created_at", { ascending: false }).limit(30),
  ]);
  const taskIds = new Set((tasks ?? []).map(task => task.id));
  const visibleRuns = (runs ?? []).filter(run => taskIds.has(run.task_id));
  const visibleResults = (results ?? []).filter(result => taskIds.has(result.task_id));
  return NextResponse.json({ tasks: tasks ?? [], runs: visibleRuns, results: visibleResults });
}
