import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-245303fc/health", (c) => {
  return c.json({ status: "ok" });
});

// Progress Tracking Endpoints

// Helper to get date string YYYY-MM-DD (UTC)
const getDateKey = (date: Date = new Date()) => {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// 1. Log Activity
app.post("/make-server-245303fc/progress/log", async (c) => {
  try {
    const { duration, type, timestamp, dateKey: clientDateKey, dayName, studentName } = await c.req.json();
    
    if (!studentName) {
      return c.json({ success: false, error: "Student name is required" }, 400);
    }
    
    // Prefer client-provided dateKey (YYYY-MM-DD) to respect user's timezone
    let dateKey = clientDateKey;
    if (!dateKey) {
        const date = new Date(timestamp);
        dateKey = getDateKey(date);
    }
    
    const key = `user:v2:stats:${dateKey}`;

    const currentData = await kv.get(key, studentName) || { total: 0, byType: {}, date: dateKey };
    
    // Update stats
    currentData.total = (currentData.total || 0) + duration;
    currentData.byType = currentData.byType || {};
    currentData.byType[type] = (currentData.byType[type] || 0) + duration;
    currentData.date = dateKey; // Ensure date is stored
    if (dayName) currentData.dayName = dayName; // Store day name for verification

    await kv.set(key, currentData, studentName);
    
    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// 2. Save Score
app.post("/make-server-245303fc/progress/score", async (c) => {
  try {
    const scoreData = await c.req.json();
    const { studentName, ...restScoreData } = scoreData;
    
    if (!studentName) {
      return c.json({ success: false, error: "Student name is required" }, 400);
    }
    
    const key = `user:v2:scores`;
    
    const scores = await kv.get(key, studentName) || [];
    scores.push({
      ...restScoreData,
      timestamp: Date.now() // Ensure server-side timestamp or trust client
    });
    
    await kv.set(key, scores, studentName);
    
    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// 3. Get Stats (Weekly, Monthly, All Time)
app.get("/make-server-245303fc/progress/stats", async (c) => {
  try {
    const period = c.req.query('period') || 'WEEKLY';
    const clientDate = c.req.query('date');
    const studentName = c.req.query('studentName');
    const weeklyGoalHours = parseFloat(c.req.query('weeklyGoalHours') || '4'); // Default to 4 if not provided
    
    if (!studentName) {
      return c.json({ success: false, error: "Student name is required" }, 400);
    }
    
    // Determine "now" based on client's local date (YYYY-MM-DD)
    let now;
    if (clientDate) {
        now = new Date(`${clientDate}T00:00:00Z`);
    } else {
        now = new Date();
    }
    
    // Determine range
    let keys = [];
    let labels = [];
    
    // For goal calculation - now based on weeklyGoalHours
    let goalSeconds = weeklyGoalHours * 3600; // default weekly

    if (period === 'MONTHLY') {
        // Monthly goal = 4 weeks * weekly goal
        goalSeconds = weeklyGoalHours * 4 * 3600;
        // Current Month (UTC)
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        
        for (let i = 1; i <= daysInMonth; i++) {
            const d = new Date(Date.UTC(year, month, i));
            keys.push(`user:v2:stats:${getDateKey(d)}`);
            labels.push(i.toString());
        }
    } else if (period === 'ALL_TIME') {
        goalSeconds = 0; // No limit/boundary for All Time
        // Current Year (Jan-Dec) (UTC)
        const year = now.getUTCFullYear();
        for (let m = 0; m < 12; m++) {
            const daysInM = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
            for (let d = 1; d <= daysInM; d++) {
                const date = new Date(Date.UTC(year, m, d));
                keys.push(`user:v2:stats:${getDateKey(date)}`);
            }
        }
        labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    } else {
        // WEEKLY (default)
        goalSeconds = weeklyGoalHours * 3600;
        const day = now.getUTCDay(); // UTC Day
        const diff = now.getUTCDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(now);
        monday.setUTCDate(diff); // Use setUTCDate
        monday.setUTCHours(0, 0, 0, 0); // UTC Midnight

        for (let i = 0; i < 7; i++) {
            const d = new Date(monday);
            d.setUTCDate(monday.getUTCDate() + i); // Use UTC Date
            keys.push(`user:v2:stats:${getDateKey(d)}`);
            labels.push(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]);
        }
    }

    // Fetch data
    const statsData = await kv.mget(keys, studentName);
    const scores = await kv.get(`user:v2:scores`, studentName) || [];

    // Aggregate Global Totals
    let totalSeconds = 0;
    const byType = { VIDEO: 0, READING: 0, PRACTICE_QUIZ: 0, EXERCISE: 0, GENERAL: 0 };
    
    // First pass: Global Totals
    statsData.forEach(stat => {
        if (stat && stat.byType) {
            Object.entries(stat.byType).forEach(([t, dur]) => {
                // @ts-ignore
                byType[t] = (byType[t] || 0) + dur;
                if (['VIDEO', 'READING', 'PRACTICE_QUIZ', 'EXERCISE'].includes(t)) {
                     totalSeconds += Number(dur);
                }
            });
        }
    });

    // Second pass: Chart Data
    let chartData = [];
    
    if (period === 'MONTHLY') {
        // Dynamic Calendar Weeks (Mon-Sun logic)
        const weeklyValues = [];
        let currentWeekIndex = 0;
        weeklyValues[0] = 0; // Initialize Week 1
        
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();

        statsData.forEach((stat, i) => {
            const dayOfMonth = i + 1;
            const d = new Date(Date.UTC(year, month, dayOfMonth));
            const dayOfWeek = d.getUTCDay(); // 0=Sun, 1=Mon...
            
            // Start a new week on Monday (unless it's the 1st day of month)
            if (dayOfWeek === 1 && dayOfMonth > 1) {
                currentWeekIndex++;
                weeklyValues[currentWeekIndex] = 0;
            }
            
            if (stat) {
               let p = 0;
               if (stat.byType) {
                   Object.entries(stat.byType).forEach(([t, dur]) => {
                       if (['VIDEO', 'READING', 'PRACTICE_QUIZ', 'EXERCISE'].includes(t)) {
                           p += Number(dur);
                       }
                   });
               }
               // Accumulate to current week
               if (typeof weeklyValues[currentWeekIndex] === 'undefined') weeklyValues[currentWeekIndex] = 0;
               weeklyValues[currentWeekIndex] += p;
            }
        });
        chartData = weeklyValues.map((val, i) => ({ name: `Week ${i + 1}`, value: val }));
        
    } else if (period === 'ALL_TIME') {
        const monthlyValues = new Array(12).fill(0);
        keys.forEach((key, i) => {
            const stat = statsData[i];
            if (stat) {
                const datePart = key.split(':').pop();
                const monthIndex = parseInt(datePart.split('-')[1]) - 1;
                
                let p = 0;
                if (stat.byType) {
                    Object.entries(stat.byType).forEach(([t, dur]) => {
                        if (['VIDEO', 'READING', 'PRACTICE_QUIZ', 'EXERCISE'].includes(t)) {
                            p += Number(dur);
                        }
                    });
                }
                if (monthIndex >= 0 && monthIndex < 12) {
                    monthlyValues[monthIndex] += p;
                }
            }
        });
        chartData = labels.map((name, i) => ({ name, value: monthlyValues[i] }));
        
    } else {
        // WEEKLY (Daily)
        chartData = labels.map((name, i) => {
            const stat = statsData[i];
            let p = 0;
            // Include captured day name for debugging if available
            const capturedDayName = stat?.dayName;
            
            if (stat && stat.byType) {
                Object.entries(stat.byType).forEach(([t, dur]) => {
                    if (['VIDEO', 'READING', 'PRACTICE_QUIZ', 'EXERCISE'].includes(t)) {
                        p += Number(dur);
                    }
                });
            }
            return { name, value: p, capturedDayName };
        });
    }

    return c.json({
        totalSeconds,
        goalSeconds,
        chartData,
        byType,
        recentScores: scores.sort((a, b) => b.timestamp - a.timestamp).slice(0, 10),
        period
    });

  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

Deno.serve(app.fetch);