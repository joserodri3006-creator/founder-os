import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { getMcpAccess } from "@/lib/mcp-access";

const SECRET_CONFIG_KEYS = new Set(["hermes_task_ai_job_secret"]);

type RequiredAccess = "view" | "edit";

async function requireSettingsAccess(required: RequiredAccess) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const access = (await getMcpAccess(user.id)) ?? {
    isFounder: user.email === "jose.rodri3006@gmail.com",
    roles: [],
  };
  const permitted = access.isFounder || access.roles.some((role) => {
    const permission = role.permissions?.settings ?? "none";
    return permission === "edit" || (permission === "view" && required === "view");
  });
  if (!permitted) return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { user, access };
}

export async function GET() {
  const auth = await requireSettingsAccess("view");
  if ("response" in auth) return auth.response;

  const { data, error } = await supabaseAdmin
    .from("system_config")
    .select("key, value, description")
    .order("key");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json((data ?? []).filter((entry) => !SECRET_CONFIG_KEYS.has(entry.key)));
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSettingsAccess("edit");
  if ("response" in auth) return auth.response;

  const { key, value } = await req.json();
  if (!key) return NextResponse.json({ error: "key erforderlich" }, { status: 400 });

  const { error } = await supabaseAdmin
    .from("system_config")
    .upsert({ key, value: String(value) }, { onConflict: "key" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
