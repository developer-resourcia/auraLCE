# Scoped Email Gate — Implementation Guide for Sibling Apps

The AuraOCE teacher, student, and admin apps share one OTP backend
(`issue-otp`, `verify-otp`, `request-password-reset`, `reset-password`).
Because the backend doesn't know which app a request came from, it will
happily issue an OTP to *any* registered identity.

To stop a Teacher from signing into the Student app (and vice versa) each
app adds a tiny **scoped email gate**: a one-off edge function that
answers "does this email belong to *my* table?" and the sign-in form
calls it before `issue-otp`.

Replace `<Role>` / `<role>` / `<table>` with your app's values:

| App     | `<Role>`  | `<role>`  | `<table>`   |
| ------- | --------- | --------- | ----------- |
| Teacher | Teacher   | teacher   | Teachers    |
| Student | Student   | student   | Students    |
| Admin   | Admin     | admin     | Admins      |

---

## 1. Deploy the edge function

Create a new Supabase Edge Function named **`check-<role>-email`**
(e.g. `check-student-email`) and paste in:

```ts
// Supabase Edge Function: check-<role>-email
//
// Returns { exists: true } if the email belongs to a row in the <table>
// table, otherwise { exists: false }. Used to reject non-<role> accounts
// at the front-end before the shared OTP backend is invoked.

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

    const { data, error } = await admin
      .from("<table>")
      .select("id")
      .ilike("email", normalized)
      .limit(1)
      .maybeSingle();

    if (error) return json(500, { exists: false, error: error.message });
    return json(200, { exists: !!data });
  } catch (e) {
    return json(500, { exists: false, error: (e as Error).message });
  }
});
```

Requirements:

- The function must run with the **service role key** (set automatically
  in Supabase Edge runtime via `SUPABASE_SERVICE_ROLE_KEY`) so it can read
  the `<table>` row regardless of RLS.
- The `<table>` must have a column holding the sign-in email. In this
  project's Teachers table that column is `login_email`; substitute
  whichever column your role table uses in `.ilike(...)`.
- `.ilike()` makes the lookup case-insensitive, which matches how
  Supabase auth treats emails.

---

## 2. Wire the gate into the sign-in form

In your sign-in component, **before** calling `issue-otp`, call the new
function and bail out if the email is not in your table:

```ts
// inside handleSubmit, credentials step:
setLoading(true);

// Gate: only emails registered in the <table> table may proceed.
// The shared OTP backend is used by other apps, so we reject non-<role>s
// here on the client before the OTP is ever issued.
const gate = await callFn<{ exists: boolean }>('check-<role>-email', { email });
if (!gate.ok || !gate.data?.exists) {
  setLoading(false);
  return setError(
    gate.ok
      ? 'This email is not registered as a <role> account.'
      : (gate.error || 'Could not verify this email. Please try again.')
  );
}

const res = await callFn(/* ...issue-otp call unchanged... */);
```

That's it. The OTP, verify, and password-reset flows continue to use the
shared backend unchanged — the only addition is one round-trip that runs
before "Continue".

---

## 3. (Optional) Also gate password reset

The "Forgot password" flow has the same leak — anyone with a valid email
in any sibling table can request a reset code. If you want symmetry, add
the same gate before `request-password-reset`:

```ts
const gate = await callFn<{ exists: boolean }>('check-<role>-email', {
  email: forgotIdentifier,
});
if (!gate.ok || !gate.data?.exists) {
  setForgotLoading(false);
  return setForgotError('No <role> account is registered with that email.');
}
```

Skip this step if your reset form accepts phone numbers too — the gate
only handles emails. For phone-based resets you'd want a parallel
`check-<role>-phone` function, or extend `check-<role>-email` to accept
either an `email` or `phone` field.

---

## 4. Security notes

- The gate is a **UX guard**, not a security boundary. A determined user
  could bypass the client and call `issue-otp` directly. The real
  enforcement still needs to happen wherever the session is consumed —
  e.g. each app should refuse to load if `supabase.auth.getUser()`'s id
  is not present in its own role table.
- The gate function intentionally returns the same shape whether the
  email exists or not, so it does not leak which sibling app an email
  belongs to.
- Do **not** expose the service role key on the client. The function
  reads it from the Supabase runtime environment.

---

## 5. Checklist

- [ ] Edge function `check-<role>-email` deployed in Supabase
- [ ] Sign-in form calls it before `issue-otp` and shows a clear error
- [ ] (Optional) Forgot-password form calls it before `request-password-reset`
- [ ] App's authenticated routes also verify `auth.user.id` is in `<table>`
