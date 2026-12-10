// crm-bridge: nightly bridge from Insightly to HubSpot for the fields the email lists are built on.
//
//   mode "snapshot" (default)  Insightly -> table crm_bridge_contacts: one row per email address with
//                              language, the organisation's last membership year and industry category
//                              (which marks Industry Engagement Network affiliates), the Billing Province and Contact
//                              Province fields exactly as Insightly holds them, the province from the organisation's address,
//                              and whether Insightly says not to email the person (Do Not Email / Opted Out).
//   mode "push"                crm_bridge_contacts -> HubSpot contact properties, for contacts that already exist in
//                              HubSpot (matched by email). Never creates or deletes HubSpot contacts.
//   mode "create" (on request) adds to HubSpot the current member and affiliate contacts (membership year >= min_year,
//                              language set, not flagged do-not-email) that are missing there. Run by hand, not nightly.
//
// Runs from pg_cron (snapshot, then push a few minutes later, then a second push to finish anything left). A run is skipped if the same mode ran successfully in
// the last 20 minutes, so repeated calls are harmless. Results are written to crm_bridge_log.
// Secrets in this project: INSIGHTLY_API_KEY (already set), HUBSPOT_TOKEN (private app token; contacts read + write).
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = "https://api.na1.insightly.com/v3.1";
const HS = "https://api.hubapi.com";
const MIN_GAP_MS = 20 * 60 * 1000;
const TIME_BUDGET_MS = 240 * 1000;   // stop well inside the function's time limit; the next run continues
const MIN_CONTACTS = 1000;          // safety: never replace the snapshot with a suspiciously small pull
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const STRICT_EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/;   // what HubSpot accepts; anything else is reported, not sent
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cf = (o: any, n: string) => { const c = (o.CUSTOMFIELDS ?? []).find((x: any) => x.FIELD_NAME === n); const v = c?.FIELD_VALUE; return v == null ? "" : String(v).trim(); };
const prov = (s: string) => { const t = s.trim().toUpperCase(); const m: Record<string, string> = { ONTARIO: "ON", QUEBEC: "QC", "QUÉBEC": "QC", ALBERTA: "AB", "BRITISH COLUMBIA": "BC", MANITOBA: "MB", SASKATCHEWAN: "SK", "NOVA SCOTIA": "NS", "NEW BRUNSWICK": "NB", "NEWFOUNDLAND AND LABRADOR": "NL", NEWFOUNDLAND: "NL", "PRINCE EDWARD ISLAND": "PE", PEI: "PE", YUKON: "YT", "NORTHWEST TERRITORIES": "NT", NUNAVUT: "NU" }; return (m[t] ?? t).slice(0, 40); };

async function insightlyAuth() {
  const key = (Deno.env.get("INSIGHTLY_API_KEY") ?? "").trim();
  if (!key) throw new Error("Missing Supabase secret INSIGHTLY_API_KEY");
  for (const a of ["Basic " + btoa(key + ":"), "Basic " + btoa(key)]) { const r = await fetch(`${BASE}/Instance`, { headers: { Authorization: a } }); if (r.ok) return a; }
  throw new Error("Insightly did not accept the API key");
}
async function pageAll(path: string, auth: string, max = 200000) {
  const out: any[] = [];
  for (let skip = 0; skip < max; skip += 500) {
    const sep = path.includes("?") ? "&" : "?";
    let r = await fetch(`${BASE}/${path}${sep}top=500&skip=${skip}`, { headers: { Authorization: auth } });
    if (r.status === 429) { await sleep(2000); r = await fetch(`${BASE}/${path}${sep}top=500&skip=${skip}`, { headers: { Authorization: auth } }); }
    if (!r.ok) throw new Error(`Insightly ${path} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const b = await r.json(); out.push(...b); if (b.length < 500) break;
  }
  return out;
}

async function snapshot() {
  const auth = await insightlyAuth();
  const orgs = await pageAll("Organisations", auth);
  const O = new Map<number, { name: string; lmy: number | null; cat: string; bill: string; addr: string }>();
  for (const o of orgs) {
    const y = Math.trunc(Number(cf(o, "Last_Membership_Year__c")) || 0);
    O.set(Number(o.ORGANISATION_ID), { name: String(o.ORGANISATION_NAME ?? "").slice(0, 200), lmy: y || null, cat: cf(o, "Industry_Category__c").slice(0, 120), bill: cf(o, "Province__c").slice(0, 40), addr: prov(String(o.ADDRESS_BILLING_STATE ?? "")) });
  }
  const contacts = await pageAll("Contacts", auth);
  // Marketing "prospects" carry the Do Not Email and Opted Out flags the Insightly lists honour
  let noEmail: any[] = [], prospectNote = "search";
  try {
    const a = await pageAll("Prospect/Search?field_name=DO_NOT_EMAIL&field_value=true", auth);
    const b = await pageAll("Prospect/Search?field_name=OPTED_OUT&field_value=true", auth);
    noEmail = [...a, ...b];
    if (noEmail.some((p) => !p.DO_NOT_EMAIL && !p.OPTED_OUT)) throw new Error("search returned unflagged rows");
  } catch (_e) {
    prospectNote = "full scan";
    noEmail = (await pageAll("Prospect", auth)).filter((p) => p.DO_NOT_EMAIL || p.OPTED_OUT);
  }
  const flags = new Map<string, { dne: boolean; out: boolean }>();
  for (const p of noEmail) {
    const e = String(p.EMAIL_ADDRESS ?? "").trim().toLowerCase(); if (!EMAIL.test(e)) continue;
    const f = flags.get(e) ?? { dne: false, out: false }; f.dne ||= !!p.DO_NOT_EMAIL; f.out ||= !!p.OPTED_OUT; flags.set(e, f);
  }
  const rows = new Map<string, Record<string, unknown>>();
  const stamp = new Date().toISOString();
  for (const c of contacts) {
    const email = String(c.EMAIL_ADDRESS ?? "").trim().toLowerCase(); if (!EMAIL.test(email)) continue;
    const o = O.get(Number(c.ORGANISATION_ID));
    const row = {
      email, insightly_contact_id: Number(c.CONTACT_ID) || null, full_name: [c.FIRST_NAME, c.LAST_NAME].filter(Boolean).join(" ").trim().slice(0, 200),
      org_id: o ? Number(c.ORGANISATION_ID) : null, org_name: o?.name ?? "", last_membership_year: o?.lmy ?? null, industry_category: o?.cat ?? "", billing_province: o?.bill ?? "", org_address_province: o?.addr ?? "",
      contact_province: cf(c, "Contact_Province__c").slice(0, 40), language: cf(c, "Language_of_Preference_Contact__c").slice(0, 40),
      do_not_email: !!flags.get(email)?.dne, opted_out: !!flags.get(email)?.out || !!c.EMAIL_OPTED_OUT, synced_at: stamp,
    };
    // the same email on two contacts: keep the one at the organisation with the most recent membership
    const prev = rows.get(email) as any;
    if (!prev || (Number(row.last_membership_year) || 0) > (Number(prev.last_membership_year) || 0)) rows.set(email, { ...row, do_not_email: row.do_not_email || !!prev?.do_not_email, opted_out: row.opted_out || !!prev?.opted_out });
    else { prev.do_not_email ||= row.do_not_email; prev.opted_out ||= row.opted_out; }
  }
  // people who opted out but are not CRM contacts: keep the flag so it still reaches HubSpot if the address is there
  for (const [email, f] of flags) if (!rows.has(email)) rows.set(email, { email, insightly_contact_id: null, full_name: "", org_id: null, org_name: "", last_membership_year: null, industry_category: "", billing_province: "", org_address_province: "", contact_province: "", language: "", do_not_email: f.dne, opted_out: f.out, synced_at: stamp });
  if (rows.size < MIN_CONTACTS) throw new Error(`Only ${rows.size} contacts with an email found; snapshot left unchanged (safety limit ${MIN_CONTACTS}).`);
  const all = [...rows.values()];
  for (let i = 0; i < all.length; i += 500) { const { error } = await db.from("crm_bridge_contacts").upsert(all.slice(i, i + 500), { onConflict: "email" }); if (error) throw new Error("snapshot: " + error.message); }
  const { error: e2, count } = await db.from("crm_bridge_contacts").delete({ count: "exact" }).lt("synced_at", stamp); if (e2) throw new Error("snapshot cleanup: " + e2.message);
  return { note: `${all.length} email addresses from ${contacts.length} contacts and ${orgs.length} organisations; ${flags.size} flagged not to email (${prospectNote}); ${count ?? 0} stale rows removed`, data: { emails: all.length, contacts: contacts.length, orgs: orgs.length, no_email: flags.size } };
}

const LANG: Record<string, [string, string]> = { english: ["english", "en"], french: ["french", "fr-ca"] };
function props(r: any) {
  const l = LANG[String(r.language ?? "").toLowerCase()];
  return {
    aia_language_preference: l ? l[0] : "", hs_language: l ? l[1] : "",
    aia_org_last_membership_year: r.last_membership_year == null ? "" : String(r.last_membership_year),
    aia_org_industry_category: r.industry_category ?? "", aia_org_billing_province: r.billing_province ?? "", aia_org_address_province: r.org_address_province ?? "", aia_contact_province: r.contact_province ?? "",
    aia_insightly_do_not_email: r.do_not_email || r.opted_out ? "true" : "false",
  };
}
async function hs(path: string, token: string, init: RequestInit = {}) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(HS + path, { ...init, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers ?? {}) } });
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
    return r;
  }
  throw new Error("HubSpot kept refusing " + path);
}
async function hubspotIds(token: string) {
  const ids = new Map<string, string>();
  for (let after = "", n = 0; n < 2000; n++) {
    const r = await hs(`/crm/v3/objects/contacts?limit=100&properties=email${after ? "&after=" + after : ""}`, token);
    if (!r.ok) throw new Error(`HubSpot contacts ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const b = await r.json();
    for (const c of b.results ?? []) { const e = String(c.properties?.email ?? "").trim().toLowerCase(); if (e) ids.set(e, String(c.id)); }
    after = b.paging?.next?.after ?? ""; if (!after) break;
  }
  return ids;
}
async function allRows() {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) { const { data, error } = await db.from("crm_bridge_contacts").select("*").order("email").range(from, from + 999); if (error) throw new Error(error.message); rows.push(...data!); if (data!.length < 1000) break; }
  return rows;
}
async function create(dry: boolean, minYear: number) {
  const token = (Deno.env.get("HUBSPOT_TOKEN") ?? "").trim();
  if (!token) throw new Error("Missing Supabase secret HUBSPOT_TOKEN");
  const ids = await hubspotIds(token), rows = await allRows();
  const want = rows.filter((r) => !ids.has(r.email) && (r.last_membership_year ?? 0) >= minYear && LANG[String(r.language ?? "").toLowerCase()] && !r.do_not_email && !r.opted_out);
  const add = want.filter((r) => STRICT_EMAIL.test(r.email)), bad = want.filter((r) => !STRICT_EMAIL.test(r.email)).map((r) => ({ org: r.org_name, insightly_contact_id: r.insightly_contact_id }));
  if (dry) return { note: `dry run: ${add.length} current contacts would be added to HubSpot; ${bad.length} skipped for a malformed email`, data: { to_add: add.length, bad_email: bad } };
  // one at a time: a batch is all-or-nothing, and one address HubSpot already holds (e.g. as a secondary email) would block the rest
  let done = 0, failed = 0, exists = 0, firstError = "";
  const stamp = new Date().toISOString(), t0 = Date.now(), existing: { org: string; hubspot_id: string }[] = [];
  for (const r of add) {
    if (Date.now() - t0 > TIME_BUDGET_MS) break;
    const n = String(r.full_name ?? "").trim(), k = n.indexOf(" ");
    const res = await hs("/crm/v3/objects/contacts", token, { method: "POST", body: JSON.stringify({ properties: { email: r.email, firstname: k > 0 ? n.slice(0, k) : n, lastname: k > 0 ? n.slice(k + 1) : "", company: r.org_name ?? "", ...props(r) } }) });
    const txt = await res.text();
    if (res.status === 409) {   // already in HubSpot under another address: give that record the list fields instead
      exists++; const m = txt.match(/Existing ID: (\d+)/); existing.push({ org: r.org_name, hubspot_id: m ? m[1] : "" });
      if (m) { const u = await hs(`/crm/v3/objects/contacts/${m[1]}`, token, { method: "PATCH", body: JSON.stringify({ properties: props(r) }) }); if (!u.ok) { failed++; firstError ||= `update ${u.status}: ${(await u.text()).slice(0, 200)}`; } }
      continue;
    }
    if (!res.ok) { failed++; firstError ||= `${res.status}: ${txt.slice(0, 300)}`; continue; }
    done++;
    await db.rpc("crm_bridge_mark_pushed", { rows: [{ email: r.email, hash: JSON.stringify(props(r)) }], at: stamp });
  }
  if (failed && !done && !exists) throw new Error(`HubSpot refused every new contact. First error ${firstError}`);
  return { note: `${done} contacts added to HubSpot, ${exists} already there under another address (list fields set on that record), ${failed} failed, ${bad.length} skipped for a malformed email in Insightly${firstError ? "; first error " + firstError : ""}`, data: { added: done, already_there: existing, failed, bad_email: bad } };
}
async function push(dry: boolean) {
  const token = (Deno.env.get("HUBSPOT_TOKEN") ?? "").trim();
  if (!token) throw new Error("Missing Supabase secret HUBSPOT_TOKEN");
  const ids = await hubspotIds(token);
  const rows = await allRows();
  const todo: { id: string; email: string; hash: string; properties: Record<string, string> }[] = [];
  let missing = 0;
  for (const r of rows) {
    const id = ids.get(r.email); if (!id) { missing++; continue; }
    const p = props(r), hash = JSON.stringify(p);
    if (r.pushed_hash !== hash) todo.push({ id, email: r.email, hash, properties: p });
  }
  if (dry) return { note: `dry run: ${ids.size} HubSpot contacts, ${rows.length} snapshot rows, ${todo.length} would be updated, ${missing} not in HubSpot`, data: { hubspot: ids.size, snapshot: rows.length, to_update: todo.length, not_in_hubspot: missing } };
  let done = 0, failed = 0, firstError = "", stopped = false;
  const stamp = new Date().toISOString(), t0 = Date.now();
  for (let i = 0; i < todo.length; i += 100) {
    if (Date.now() - t0 > TIME_BUDGET_MS) { stopped = true; break; }   // the rest is picked up by the next run
    const batch = todo.slice(i, i + 100);
    const r = await hs("/crm/v3/objects/contacts/batch/update", token, { method: "POST", body: JSON.stringify({ inputs: batch.map((b) => ({ id: b.id, properties: b.properties })) }) });
    if (!r.ok) { failed += batch.length; firstError ||= `${r.status}: ${(await r.text()).slice(0, 300)}`; continue; }
    done += batch.length;
    const { error } = await db.rpc("crm_bridge_mark_pushed", { rows: batch.map((b) => ({ email: b.email, hash: b.hash })), at: stamp });
    if (error) throw new Error("saving progress: " + error.message);
  }
  if (failed && !done) throw new Error(`HubSpot refused every update. First error ${firstError}`);
  const left = todo.length - done - failed;
  return { partial: stopped, note: `${done} HubSpot contacts updated, ${failed} failed, ${missing} snapshot emails not in HubSpot${stopped ? `; ${left} left for the next run` : ""}${firstError ? "; first error " + firstError : ""}`, data: { hubspot: ids.size, updated: done, failed, left, not_in_hubspot: missing } };
}

Deno.serve(async (req) => {
  let body: any = {}; try { body = await req.json(); } catch (_e) { /* no body */ }
  const mode = ["push", "create"].includes(body?.mode) ? body.mode : "snapshot", dry = body?.dry === true;
  const kind = mode + (dry ? "-dry" : "");
  if (mode === "create") {   // adding records is a by-hand step: it needs a short-lived token from hub_test_tokens
    const t = req.headers.get("x-run-token") ?? "";
    const { data: tok } = t ? await db.from("hub_test_tokens").select("token").eq("token", t).gt("expires_at", new Date().toISOString()).maybeSingle() : { data: null };
    if (!tok) return json({ error: "Not allowed" }, 401);
  }
  const { data: last } = await db.from("crm_bridge_log").select("at").eq("kind", kind).eq("ok", true).order("at", { ascending: false }).limit(1).maybeSingle();
  if (last && Date.now() - new Date(last.at).getTime() < MIN_GAP_MS && mode !== "create") return json({ skipped: true, last: last.at });
  const { data: row } = await db.from("crm_bridge_log").insert({ kind, note: "started" }).select("id").single();
  const work = (async () => {
    try {
      const r: any = mode === "push" ? await push(dry) : mode === "create" ? await create(dry, Math.trunc(Number(body?.min_year)) || 2026) : await snapshot();
      // a push that ran out of time is logged as not finished, so the next call is allowed to continue straight away
      await db.from("crm_bridge_log").update({ ok: !r.partial, note: r.note, data: r.data, at: new Date().toISOString() }).eq("id", row!.id);
    }
    catch (e) { await db.from("crm_bridge_log").update({ ok: false, note: String((e as Error).message ?? e).slice(0, 500), at: new Date().toISOString() }).eq("id", row!.id); }
  })();
  // @ts-ignore: EdgeRuntime exists on Supabase
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) { EdgeRuntime.waitUntil(work); return json({ started: true, kind, log_id: row!.id }, 202); }
  await work; return json({ done: true, kind, log_id: row!.id });
});
