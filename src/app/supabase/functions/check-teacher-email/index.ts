// Supabase Edge Function: check-teacher-email
//
// Returns { exists: true } if the email belongs to a row in the Teachers
// or Aura_Teachers table, otherwise { exists: false }. Used by the AuraOCE 
// teacher app to reject non-teacher accounts at the front-end before the OTP 
// step runs, so other apps that share the same auth backend are not affected.
//
// Deploy as a new function named "check-teacher-email".
// Invoke: POST https://<project>.supabase.co/functions/v1/check-teacher-email
// Body:   { "email": "you@school.gh" }

import { createClient } from "jsr:@supabase/supabase-js@2";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const { email } = (await req.json().catch(() => ({}))) as { email?: string };
    const normalized = (email ?? "").trim().toLowerCase();
    if (!normalized) return json(400, { exists: false, error: "Email required." });

    // Check both the old Teachers table and the new Aura_Teachers table
    const [oldTableResult, newTableResult] = await Promise.all([
      admin
        .from("Teachers")
        .select("id")
        .ilike("login_email", normalized)
        .limit(1)
        .maybeSingle(),
      admin
        .from("Aura_Teachers")
        .select("id")
        .ilike("login_email", normalized)
        .limit(1)
        .maybeSingle(),
    ]);

    // If either query has an error, return it
    if (oldTableResult.error && newTableResult.error) {
      return json(500, { 
        exists: false, 
        error: `Both queries failed: ${oldTableResult.error.message}; ${newTableResult.error.message}` 
      });
    }

    // Return true if the email exists in either table
    const exists = !!oldTableResult.data || !!newTableResult.data;
    return json(200, { exists });
  } catch (e) {
    return json(500, { exists: false, error: (e as Error).message });
  }
});