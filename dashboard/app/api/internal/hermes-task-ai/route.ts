import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { runHermesTaskJob } from "@/lib/hermes-task-ai";

export const runtime = "nodejs";

async function loadHermesJobSecret() {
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
