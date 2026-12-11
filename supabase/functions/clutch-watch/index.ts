// clutch-watch: brings the Clutch Used Car Pricing Report into the Research Hub (used with Clutch's permission).
//
// Every day (pg_cron) it reads https://www.clutch.ca/blog/posts/clutch-used-car-pricing-report, which always shows Clutch's
// latest report, and pulls the figures out of the page: the national average and its changes, the monthly national trend,
// average prices by province (from the report's Datawrapper map), prices by body style and region, the top-selling models
// and the budget picks. If the month is new, or Clutch has changed the figures for a month, the result is saved as a DRAFT
// in public.hub_clutch. Nothing reaches members until an admin publishes the draft in the hub.
//
// Calls:
//   POST {}                        the daily check (no sign-in needed; it only reads Clutch and saves drafts; at most every 30 min)
//   POST {"force":true}            admins: check now, even if a check ran recently
//   POST {"url":"https://..."}     admins: read one specific report page (an earlier month's archived page)
//   POST {"dry":true, ...}         admins: read and return what was found, without saving
// "Admins" means a signed-in hub admin, or a one-time run token (x-run-token, from public.hub_test_tokens) for loading history by hand.
//
// Optional secrets for email alerts (a new draft, or a page that could not be read):
//   RESEND_API_KEY, CLUTCH_ALERT_TO (comma-separated), CLUTCH_ALERT_FROM (a sender on a domain verified in Resend)
import { createClient } from "jsr:@supabase/supabase-js@2";

const LATEST = "https://www.clutch.ca/blog/posts/clutch-used-car-pricing-report";
const UA = "Mozilla/5.0 (compatible; AIA-Canada-Research-Hub/1.0; +https://research.aiacanada.com)";
const MIN_GAP_MS = 30 * 60 * 1000;
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const db = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthNo = (name: string) => { const n = name.toLowerCase(); const i = MONTHS.findIndex((m) => m === n || m.slice(0, 3) === n.slice(0, 3)); return i < 0 ? 0 : i + 1; };
const pad = (n: number) => String(n).padStart(2, "0");
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&rsquo;|&#39;/g, "’").replace(/&rsquo;/g, "’").replace(/\s+/g, " ").trim();
const money = (s: string) => { const m = String(s).replace(/[,\s]/g, "").match(/-?\$?(-?\d+(?:\.\d+)?)/); if (!m) return null; const v = parseFloat(m[1]); return /^\s*[-−]/.test(String(s)) && v > 0 ? -v : v; };
const pct = (s: string) => { const t = String(s).replace(/−/g, "-").replace(/[\s+]/g, ""); const m = t.match(/(-?\d+(?:\.\d+)?)%/); return m ? +(parseFloat(m[1]) / 100).toFixed(5) : null; };
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(+v.replace(/,/g, "")) ? +v.replace(/,/g, "") : null);

// key-sorted JSON, so a month read twice gives the same hash whatever order Postgres stores the keys in
function stable(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v as object).sort().map((k) => JSON.stringify(k) + ":" + stable((v as any)[k])).join(",") + "}";
  return JSON.stringify(v);
}
async function sha(s: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

async function get(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,text/csv,*/*" }, redirect: "follow" });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return await r.text();
}
function csvRows(s: string) {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

// ---------- reading one report page ----------
async function parse(html: string, url: string) {
  const warn: string[] = [];
  const out: any = { source_url: url };

  // the month the report covers
  const m = html.match(/National average selling price,\s*([A-Z][a-z]+)\.?\s+(\d{4})/) || html.match(/Clutch Used Car Pricing Report \(([A-Z][a-z]+)\.?\s+(\d{4})\)/) || html.match(/>\s*([A-Z][a-z]+) (\d{4}) at a glance/);
  if (!m || !monthNo(m[1])) throw new Error("Could not find which month the report covers");
  const mo = monthNo(m[1]), yr = +m[2];
  out.month = `${yr}-${pad(mo)}`;
  out.label = `${MONTHS[mo - 1][0].toUpperCase()}${MONTHS[mo - 1].slice(1)} ${yr}`;
  const pub = html.match(/>Published<\/div>\s*<div[^>]*>([^<]+)</), upd = html.match(/>Updated<\/div>\s*<div[^>]*>([^<]+)</);
  out.published = pub ? pub[1].trim() : null; out.updated = upd ? upd[1].trim() : null;

  // headline figures
  const cells: Record<string, string> = {};
  for (const c of html.matchAll(/class="label">([^<]+)<\/div>\s*<div class="value">([^<]+)<\/div>/g)) cells[c[1].trim().toLowerCase()] = c[2].trim();
  out.national = { avg: money(cells["average price"] ?? ""), mom: pct(cells["mom price"] ?? ""), yoy: pct(cells["yoy price"] ?? "") };

  // charts drawn with Chart.js keep their numbers in the page: find the national monthly trend
  const cfgs: any[] = [];
  for (const c of html.matchAll(/var CFG\s*=\s*(\{[\s\S]*?\});\s*\n/g)) { try { cfgs.push(JSON.parse(c[1])); } catch { /* not plain JSON */ } }
  const monthLabel = (s: string) => { const x = String(s).match(/^([A-Z][a-z]{2})[a-z]*\.? ?'?(\d{2}|\d{4})$/); if (!x || !monthNo(x[1])) return null; const y = x[2].length === 2 ? 2000 + +x[2] : +x[2]; return `${y}-${pad(monthNo(x[1]))}`; };
  const trend = cfgs.filter((c) => c?.type === "line" && Array.isArray(c?.data?.labels) && c.data.labels.length >= 12 && c.data.labels.every((l: string) => monthLabel(l)) && c.data.datasets?.length === 1)
    .map((c) => ({ c, vals: (c.data.datasets[0].data || []).map(num) }))
    .filter((x) => x.vals.length === x.c.data.labels.length && x.vals.every((v: number | null) => v != null && v > 15000 && v < 80000))
    .sort((a, b) => (/national/i.test(b.c.data.datasets[0].label || "") ? 1 : 0) - (/national/i.test(a.c.data.datasets[0].label || "") ? 1 : 0) || b.vals.length - a.vals.length)[0];
  if (trend) out.trend = { months: trend.c.data.labels.map(monthLabel), vals: trend.vals.map((v: number) => Math.round(v * 100) / 100) };
  else warn.push("Monthly national trend not found");

  // the same model at the same age and mileage, a year apart (a horizontal bar chart of the best-selling models)
  const blocks: { cfg: any; before: string; script: string }[] = [];
  for (const c of html.matchAll(/var CFG\s*=\s*(\{[\s\S]*?\});\s*\n/g)) {
    try { const i = c.index ?? 0, end = html.indexOf("</script>", i); blocks.push({ cfg: JSON.parse(c[1]), before: html.slice(Math.max(0, i - 4000), i), script: html.slice(i, end < 0 ? i + 20000 : end) }); } catch { /* not plain JSON */ }
  }
  const lastSub = (s: string) => { const all = [...s.matchAll(/class="subtitle">([^<]+)</g)]; return all.length ? text(all[all.length - 1][1]) : ""; };
  const same = blocks.find((b) => b.cfg?.type === "bar" && b.cfg?.options?.indexAxis === "y" && b.cfg?.data?.datasets?.length === 1 && Array.isArray(b.cfg.data.labels)
    && b.cfg.data.labels.length >= 3 && !b.cfg.data.labels.some((l: string) => monthLabel(l)) && /same (model|age)/i.test(lastSub(b.before)));
  if (same) {
    const vals = same.cfg.data.datasets[0].data.map(num);
    if (vals.every((v: number | null) => v != null)) out.same_age = { labels: same.cfg.data.labels.map(String), vals, unit: vals.some((v: number) => Math.abs(v) >= 50) ? "$" : "%", subtitle: lastSub(same.before) };
  }
  if (!out.same_age) warn.push("Same-age, same-mileage model chart not found");

  // the price spread: what a sale cost at each point of the price range, this year against a year earlier
  const spreadBlk = blocks.find((b) => Array.isArray(b.cfg?.data?.labels) && b.cfg.data.labels.some((l: string) => /median/i.test(String(l))));
  if (spreadBlk) {
    const labels = spreadBlk.cfg.data.labels.map(String);
    const arrs: { ym: string; label: string; vals: number[] }[] = [];
    for (const a of spreadBlk.script.matchAll(/var\s+\w+\s*=\s*(\[[^\]]*\])/g)) {
      let v: unknown; try { v = JSON.parse(a[1]); } catch { continue; }
      if (!Array.isArray(v) || v.length !== labels.length) continue;
      const ps = v.map((x) => String(x).replace(/\u00a0/g, " ").trim().match(/^([A-Z][a-z]{2})[a-z]*\.?\s+(\d{4})\s+\$\s*([\d,]+(?:\.\d+)?)$/));
      if (ps.some((x) => !x || !monthNo(x[1]))) continue;
      const first = ps[0]!; arrs.push({ ym: `${first[2]}-${pad(monthNo(first[1]))}`, label: `${first[1]} ${first[2]}`, vals: ps.map((x) => +x![3].replace(/,/g, "")) });
    }
    arrs.sort((x, y) => x.ym.localeCompare(y.ym));
    if (arrs.length >= 2) { const pv = arrs[0], cu = arrs[arrs.length - 1]; out.spread = { labels, prev_label: pv.label, prev: pv.vals, cur_label: cu.label, cur: cu.vals }; }
  }
  if (!out.spread) warn.push("Price spread (cheapest 10% to top 5%) not found");

  // fall back to the trend for the headline average if the summary box is missing
  if (out.national.avg == null && out.trend && out.trend.months.at(-1) === out.month) out.national.avg = Math.round(out.trend.vals.at(-1));
  if (out.national.avg == null || out.national.avg < 15000 || out.national.avg > 80000) throw new Error("Could not read the national average price");
  if (out.trend) {
    const i = out.trend.months.indexOf(out.month);
    if (i < 0) warn.push("The monthly trend does not include the report month");
    else if (Math.abs(out.trend.vals[i] - out.national.avg) / out.national.avg > 0.01) warn.push("The monthly trend and the headline average differ by more than 1%");
  }
  if (out.national.mom == null) warn.push("Month-over-month change not found");
  if (out.national.yoy == null) warn.push("Year-over-year change not found");

  // tables: body style by region, and the budget picks
  out.regions = [];
  for (const t of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const tb = t[0], head = (tb.match(/<thead[\s\S]*?<\/thead>/) || [""])[0];
    if (/>\s*SUV\s*</.test(head) && />\s*Truck\s*</.test(head) && />\s*Car\s*</.test(head)) {
      for (const r of tb.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
        const c = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => text(x[1]));
        if (c.length >= 7 && money(c[1]) != null) out.regions.push({ region: c[0], suv: money(c[1]), suv_yoy: pct(c[2]), car: money(c[3]), car_yoy: pct(c[4]), truck: money(c[5]), truck_yoy: pct(c[6]) });
      }
      break;
    }
  }
  if (!out.regions.length) warn.push("Body style by region table not found");

  out.budget = [];
  for (const b of html.matchAll(/class="chart-label">([^<]*Under[^<]*)<\/div>\s*<table[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/g)) {
    const rows = [...b[2].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => text(x[1])))
      .filter((c) => c.length >= 4).map((c) => ({ model: c[1], price: money(c[2]), share: pct(c[3]) })).filter((x) => x.model && x.price != null);
    if (rows.length) out.budget.push({ tier: text(b[1]), rows });
  }
  if (!out.budget.length) warn.push("Budget picks not found");

  // top-selling models: a list kept in the page's script
  const mm = html.match(/var models\s*=\s*(\[[\s\S]*?\]\]);/);
  out.models = [];
  if (mm) { try { out.models = JSON.parse(mm[1]).map((r: any[]) => ({ model: String(r[0]), share: pct(String(r[1])), price: num(r[2]), mom: num(r[3]) == null ? null : +(num(r[3])! / 100).toFixed(5), yoy: num(r[4]) == null ? null : +(num(r[4])! / 100).toFixed(5) })).filter((x: any) => x.model && x.price != null); } catch { /* ignore */ } }
  if (!out.models.length) warn.push("Top-selling models not found");

  // provinces: the report's map is a Datawrapper chart; its data is published as a CSV next to it
  out.provinces = [];
  const dw = html.match(/datawrapper-vis-([A-Za-z0-9]+)/) || html.match(/datawrapper\.dwcdn\.net\/([A-Za-z0-9]+)\//);
  if (dw) {
    try {
      const idx = await get(`https://datawrapper.dwcdn.net/${dw[1]}/`);
      const ver = (idx.match(new RegExp(`dwcdn\\.net/${dw[1]}/(\\d+)/`)) || [])[1];
      const rows = csvRows(await get(`https://datawrapper.dwcdn.net/${dw[1]}/${ver ? ver + "/" : ""}dataset.csv`));
      const head = rows[0].map((x) => x.trim().toLowerCase());
      const col = (rx: RegExp) => head.findIndex((x) => rx.test(x));
      const ci = { name: col(/province|region/), avg: col(/avg|average/), mom: col(/^mom\s*%|mom %/), yoy: col(/^yoy\s*%|yoy %/) };
      if (ci.name >= 0 && ci.avg >= 0) {
        for (const r of rows.slice(1)) {
          const avg = num(r[ci.avg]); if (avg == null) continue;
          const p = (i: number) => (i >= 0 && num(r[i]) != null ? +(num(r[i])! / 100).toFixed(5) : null);
          out.provinces.push({ name: r[ci.name].trim().replace(/^Qu[ée]bec$/, "Quebec"), avg: Math.round(avg * 100) / 100, mom: p(ci.mom), yoy: p(ci.yoy) });
        }
      }
      out.provinces_chart = dw[1];
    } catch (e) { warn.push("Province map data could not be read: " + (e as Error).message); }
  }
  if (!out.provinces.length) warn.push("Province averages not found");
  return { data: out, warnings: warn };
}

async function alert(subject: string, body: string) {
  const key = Deno.env.get("RESEND_API_KEY"), to = Deno.env.get("CLUTCH_ALERT_TO"), from = Deno.env.get("CLUTCH_ALERT_FROM");
  if (!key || !to || !from) return;
  try {
    await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: to.split(",").map((x) => x.trim()).filter(Boolean), subject, text: body }) });
  } catch { /* the log still has it */ }
}
const log = (ok: boolean, mode: string, month: string | null, msg: string) => db.from("hub_clutch_log").insert({ ok, mode, month: month ? month + "-01" : null, msg: msg.slice(0, 1000) });

async function isAdmin(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  const u = createClient(SB_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await u.rpc("outlook_is_admin");
  return !error && data === true;
}

async function tokenOk(req: Request) {
  const t = req.headers.get("x-run-token") ?? "";
  if (t.length < 24) return false;
  const { data } = await db.from("hub_test_tokens").select("token").eq("token", t).gt("expires_at", new Date().toISOString()).limit(1);
  return !!data?.length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
  const admin = (body.force || body.url || body.dry) ? (await tokenOk(req)) || (await isAdmin(req)) : false;
  if ((body.force || body.url || body.dry) && !admin) return json({ error: "Admins only" }, 403);
  const url = body.url ? String(body.url) : LATEST;
  if (!/^https:\/\/(www\.)?clutch\.ca\/blog\/posts\/clutch-used-car-pricing-report[a-z0-9-]*$/.test(url)) return json({ error: "Only Clutch Used Car Pricing Report pages can be read" }, 400);
  const mode = body.dry ? "dry" : body.url ? "url" : body.force ? "force" : "check";

  if (mode === "check") {
    const { data: last } = await db.from("hub_clutch_log").select("ran_at").eq("ok", true).in("mode", ["check", "force"]).order("ran_at", { ascending: false }).limit(1);
    if (last?.length && Date.now() - new Date(last[0].ran_at).getTime() < MIN_GAP_MS) return json({ skipped: "checked in the last 30 minutes" });
  }

  let parsed;
  try { parsed = await parse(await get(url), url); }
  catch (e) {
    const msg = (e as Error).message;
    await log(false, mode, null, msg);
    if (mode === "check") await alert("Research Hub: the Clutch used car report could not be read", `The daily check could not read ${url}.\n\n${msg}\n\nNothing was changed in the hub. Clutch may have changed the page layout.`);
    return json({ error: msg }, 502);
  }
  const { data, warnings } = parsed;
  if (mode === "dry") return json({ data, warnings });

  const hash = await sha(stable(data));
  const { data: row } = await db.from("hub_clutch").select("month,data,draft_hash").eq("month", data.month + "-01").maybeSingle();
  const pubHash = row?.data ? await sha(stable(row.data)) : null;
  if (hash === pubHash || hash === row?.draft_hash) {
    await log(true, mode, data.month, `No change for ${data.label}`);
    return json({ month: data.month, changed: false, warnings });
  }
  const { error } = await db.from("hub_clutch").upsert({ month: data.month + "-01", draft: data, draft_hash: hash, draft_at: new Date().toISOString(), warnings, source_url: url, updated_at: new Date().toISOString() }, { onConflict: "month" });
  if (error) { await log(false, mode, data.month, "Saving the draft failed: " + error.message); return json({ error: error.message }, 500); }
  const what = row?.data ? `Clutch revised the figures for ${data.label}` : `New month: ${data.label}`;
  await log(true, mode, data.month, `${what}; draft saved${warnings.length ? ` (${warnings.length} part(s) not found)` : ""}`);
  await alert(`Research Hub: Clutch used car prices for ${data.label} are ready to review`,
    `${what}.\nNational average: $${Math.round(data.national.avg).toLocaleString("en-CA")}.\n${warnings.length ? "\nNot found on the page:\n- " + warnings.join("\n- ") + "\n" : ""}\nReview and publish it in the Research Hub: Admin > Used vehicle prices.\nhttps://research.aiacanada.com/#clutch-admin`);
  return json({ month: data.month, changed: true, revised: !!row?.data, warnings });
});
