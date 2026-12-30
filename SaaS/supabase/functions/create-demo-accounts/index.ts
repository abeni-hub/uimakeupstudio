import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const PASSWORD = "Demo-BeautyOS-2026";

const ACCOUNTS = [
  { email: "superadmin@beautyos.app", full_name: "BeautyOS Platform Owner", slug: "platform", role: "platform_owner", position: "Platform Owner" },
  { email: "owner@uandimakeup.com", full_name: "Ada Obi", slug: "uandimakeup", role: "salon_owner", position: "Owner" },
  { email: "manager@uandimakeup.com", full_name: "Grace Nwosu", slug: "uandimakeup", role: "general_manager", position: "General Manager" },
  { email: "receptionist@uandimakeup.com", full_name: "Bisi Adebayo", slug: "uandimakeup", role: "receptionist", position: "Front Desk" },
  { email: "artist@uandimakeup.com", full_name: "Ngozi Eze", slug: "uandimakeup", role: "makeup_artist", position: "Senior Makeup Artist" },
  { email: "accountant@uandimakeup.com", full_name: "Tunde Bakare", slug: "uandimakeup", role: "accountant", position: "Accountant" },
  { email: "owner@lumieresalon.com", full_name: "Amina Bello", slug: "lumieresalon", role: "salon_owner", position: "Owner" },
];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // resolve tenant ids once
    const tenants = new Map<string, string>();
    for (const slug of ["uandimakeup", "lumieresalon"]) {
      const { data } = await admin.from("tenants").select("id, slug").eq("slug", slug).maybeSingle();
      if (data) tenants.set(data.slug, data.id);
    }

    const results: { email: string; ok: boolean; note?: string }[] = [];

    for (const a of ACCOUNTS) {
      let userId: string | null = null;

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: a.email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: a.full_name },
      });
      if (created?.user?.id) {
        userId = created.user.id;
      } else if (createErr && !createErr.message.includes("already been registered") && !createErr.message.includes("already exists")) {
        results.push({ email: a.email, ok: false, note: createErr.message });
        continue;
      } else {
        // find existing user by email (first page is enough for demo scale)
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        userId = list?.users.find((u) => u.email === a.email)?.id ?? null;
        if (userId) {
          // reset password to the known demo value so the panel always works
          await admin.auth.admin.updateUserById(userId, { password: PASSWORD });
        }
      }

      if (!userId) {
        results.push({ email: a.email, ok: false, note: "could not resolve user id" });
        continue;
      }

      const tenantId = a.slug === "platform" ? null : tenants.get(a.slug) ?? null;
      if (a.slug !== "platform" && !tenantId) {
        results.push({ email: a.email, ok: false, note: `tenant ${a.slug} missing` });
        continue;
      }

      const { error: profileErr } = await admin.from("profiles").upsert({
        id: userId,
        full_name: a.full_name,
        tenant_id: tenantId,
        role: a.role,
        status: "active",
      });
      if (profileErr) {
        results.push({ email: a.email, ok: false, note: profileErr.message });
        continue;
      }

      if (tenantId) {
        const { error: empErr } = await admin
          .from("employees")
          .upsert(
            { tenant_id: tenantId, profile_id: userId, position: a.position, is_active: true },
            { onConflict: "profile_id" }
          );
        if (empErr) {
          results.push({ email: a.email, ok: false, note: empErr.message });
          continue;
        }
      }

      results.push({ email: a.email, ok: true });
    }

    return new Response(JSON.stringify({ ok: true, password: PASSWORD, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
