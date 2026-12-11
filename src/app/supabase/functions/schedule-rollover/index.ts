// Supabase Edge Function: schedule-rollover
//
// Advances the start_date of recurring rows in Class_Schedule whose current
// occurrence has fully elapsed, so the same row flips back to PENDING/ONGOING
// when the next occurrence comes around.
//
// Deploy as a new function named "schedule-rollover".
// Invoke: POST https://<project>.supabase.co/functions/v1/schedule-rollover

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

type RepeatUnit = "DAY" | "WEEK" | "MONTH";

const fmtDate = (d: Date) => {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const addDays = (d: Date, n: number) => {
  const out = new Date(d);
  out.setUTCDate(out.getUTCDate() + n);
  return out;
};

const addMonths = (d: Date, n: number) => {
  const out = new Date(d);
  out.setUTCMonth(out.getUTCMonth() + n);
  return out;
};

// Step one occurrence forward according to the recurrence rule.
const stepOnce = (
  current: Date,
  unit: RepeatUnit,
  interval: number,
  days: number[],
): Date => {
  const step = Math.max(1, interval);
  if (unit === "DAY") return addDays(current, step);
  if (unit === "MONTH") return addMonths(current, step);
  // WEEK
  if (!days || days.length === 0) return addDays(current, 7 * step);
  // days: 0=Sun..6=Sat. Find next selected weekday after `current`.
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const curDow = current.getUTCDay();
  const nextSameWeek = sorted.find((d) => d > curDow);
  if (nextSameWeek !== undefined) {
    return addDays(current, nextSameWeek - curDow);
  }
  // Otherwise jump to the first selected day of the next interval-week.
  const daysToNextWeekStart = 7 - curDow + sorted[0] + 7 * (step - 1);
  return addDays(current, daysToNextWeekStart);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  try {
    const { data: rows, error } = await admin
      .from("Class_Schedule")
      .select(
        "id, start_date, start_time, duration_min, repeat, repeat_interval, repeat_unit, repeat_days, repeat_until",
      )
      .eq("repeat", true);

    if (error) {
      return new Response(
        JSON.stringify({ ok: false, error: error.message }),
        { status: 500, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }

    const now = Date.now();
    let advanced = 0;
    let skipped = 0;

    for (const r of rows ?? []) {
      const startISO = `${r.start_date}T${r.start_time}`;
      let next = new Date(startISO);
      const durationMs = (r.duration_min ?? 60) * 60000;
      const until = r.repeat_until
        ? new Date(`${r.repeat_until}T23:59:59`).getTime()
        : Infinity;

      // Already in the future or currently running — leave alone.
      if (next.getTime() + durationMs > now) {
        skipped++;
        continue;
      }

      const unit = (r.repeat_unit as RepeatUnit) ?? "WEEK";
      const interval = r.repeat_interval ?? 1;
      const days = Array.isArray(r.repeat_days) ? (r.repeat_days as number[]) : [];

      // Step until we land on an occurrence whose end is in the future.
      let safety = 0;
      while (next.getTime() + durationMs <= now && safety < 5000) {
        next = stepOnce(next, unit, interval, days);
        safety++;
      }

      if (next.getTime() > until || safety >= 5000) {
        skipped++;
        continue;
      }

      const newDate = fmtDate(next);
      if (newDate === r.start_date) {
        skipped++;
        continue;
      }

      const { error: updErr } = await admin
        .from("Class_Schedule")
        .update({ start_date: newDate })
        .eq("id", r.id);

      if (updErr) skipped++;
      else advanced++;
    }

    return new Response(
      JSON.stringify({ ok: true, advanced, skipped, scanned: rows?.length ?? 0 }),
      { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, error: (e as Error).message }),
      { status: 500, headers: { ...cors, "Content-Type": "application/json" } },
    );
  }
});
