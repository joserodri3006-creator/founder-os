import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { runHermesTaskJob } from "@/lib/hermes-task-ai";

export const runtime = "nodejs";

async function loadHermesJobSecret() {
  const { data, error } = await supabaseAdmin
    .from("system_config")
    .select("value")
    .eq("key", "hermes_task_ai_job_secret")
    .maybeSingle();

  // Keep the environment variable as a temporary compatibility path for deployments
  // that have not applied the settings migration yet.
  if (!error && typeof data?.value === "string" && data.value.length > 0) return data.value;
  return process.env.HERMES_TASK_AI_JOB_SECRET;
}

export async function POST(req: NextRequest) {
  const expected = await loadHermesJobSecret();
  const authorization = req.headers.get("authorization");
  if (!expected || authorization !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runHermesTaskJob(supabaseAdmin, {
      limit: Number(process.env.HERMES_TASK_AI_JOB_LIMIT ?? 10),
    });
    return NextResponse.json(summary);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Hermes job failed" }, { status: 500 });
  }
}
