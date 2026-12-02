import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { runHermesTaskJob } from "@/lib/hermes-task-ai";
import { getMcpAccess } from "@/lib/mcp-access";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const access = (await getMcpAccess(user.id)) ?? (user.email === "jose.rodri3006@gmail.com" ? { isFounder: true } : null);
  if (!access?.isFounder) {
    return NextResponse.json({ error: "Nur Founder dürfen Hermes manuell starten." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const limit = Number(body?.limit ?? 10);
  const summary = await runHermesTaskJob(supabaseAdmin, { limit, triggerSource: "manual" });
  return NextResponse.json(summary);
}
