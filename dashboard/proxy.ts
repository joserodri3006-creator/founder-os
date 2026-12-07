import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

// /mcp, /oauth und /.well-known sind öffentlich erreichbar, weil externe MCP-Clients (ChatGPT, Claude) dort ohne
// Founder-OS-Session ankommen. /mcp schützt sich per OAuth-Bearer-Token, /oauth/authorize per Founder-Passwort.
const PUBLIC_PAGE_PREFIXES = ["/login", "/auth", "/invite", "/online-first", "/brandary", "/bewerten", "/mcp", "/oauth", "/.well-known"];
const PUBLIC_API_PREFIXES = ["/api/health", "/api/invite", "/api/public", "/api/internal/hermes-task-ai"];

type PermissionLevel = "edit" | "view" | "none";
type Section = "leads" | "customers" | "orders" | "products" | "drafts" | "invoices" | "reviews" | "settings";

const API_SECTIONS: Array<{ prefix: string; section: Section }> = [
  { prefix: "/api/leads", section: "leads" },
  { prefix: "/api/lead-tags", section: "leads" },
  { prefix: "/api/kunden", section: "customers" },
  { prefix: "/api/customer-tags", section: "customers" },
  { prefix: "/api/auftraege", section: "orders" },
  { prefix: "/api/drafts", section: "drafts" },
  { prefix: "/api/reviews", section: "reviews" },
  { prefix: "/api/produkte", section: "products" },
  { prefix: "/api/produkt-", section: "products" },
  { prefix: "/api/steuerklassen", section: "settings" },
  { prefix: "/api/payment-models", section: "settings" },
  { prefix: "/api/team", section: "settings" },
  { prefix: "/api/outreach-templates", section: "settings" },
  { prefix: "/api/config", section: "settings" },
  { prefix: "/api/itaba-banner", section: "settings" },
  { prefix: "/api/attachments", section: "orders" },
];
// /api/tasks bedient sowohl Leads als auch Kunden (polymorph) — bewusst nicht auf
// eine einzelne Section gemappt (wie attachments), stattdessen nur Venture-scoped
// via VENTURE_SCOPED_LIST_PATHS. Zugriff ist damit wie /api/dashboard: jeder
// authentifizierte Nutzer, aber strikt auf das eigene Venture beschränkt.
// Diese Routen lesen ventureübergreifend (z.B. Reporting via generierter SQL) und
// sind deshalb bewusst NICHT über API_SECTIONS/Permissions freigebbar — nur Founder.
const FOUNDER_ONLY_API_PREFIXES = ["/api/reporting", "/api/jarvis"];

const VENTURE_SCOPED_LIST_PATHS = new Set([
  "/api/dashboard",
  "/api/leads",
  "/api/kunden",
  "/api/auftraege",
  "/api/drafts",
  "/api/produkte",
  "/api/tasks",
  "/api/ziele",
]);

function startsWithAny(pathname: string, prefixes: string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isProtectedPath(pathname: string) {
  if (pathname.startsWith("/api/")) {
    return !startsWithAny(pathname, PUBLIC_API_PREFIXES);
  }

  return !startsWithAny(pathname, PUBLIC_PAGE_PREFIXES);
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!isProtectedPath(pathname)) return NextResponse.next();

  let response = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
          response = NextResponse.next({ request: req });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    if (!pathname.startsWith("/api/")) return response;

    const { data: role } = await supabase
      .from("user_venture_roles")
      .select("role,venture,permissions")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (role?.role === "founder" || user.email === "jose.rodri3006@gmail.com") {
      return response;
    }

    if (startsWithAny(pathname, FOUNDER_ONLY_API_PREFIXES)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const requestedVenture = req.nextUrl.searchParams.get("venture");
    if (role?.venture && requestedVenture && requestedVenture !== role.venture) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (role?.venture && req.method === "GET" && VENTURE_SCOPED_LIST_PATHS.has(pathname) && !requestedVenture) {
      return NextResponse.json({ error: "venture is required" }, { status: 400 });
    }
    if (
      role?.venture
      && req.method !== "GET"
      && req.headers.get("content-type")?.includes("application/json")
    ) {
      const body = await req.clone().json().catch(() => null) as { venture?: string } | null;
      if (body?.venture && body.venture !== role.venture) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const mapped = API_SECTIONS.find(({ prefix }) => pathname.startsWith(prefix));
    if (!mapped) return response;

    const required: Exclude<PermissionLevel, "none"> =
      req.method === "GET" || req.method === "HEAD" ? "view" : "edit";
    const assigned = (role?.permissions?.[mapped.section] ?? "none") as PermissionLevel;
    const permitted = assigned === "edit" || (assigned === "view" && required === "view");

    if (permitted) return response;
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
