// AIA Canada Research Hub: launch-morning load test (k6).
//
//   Run a small smoke test first:
//     k6 run -e PEAK=10 -e MINUTES=2 hub-load.js
//   Then the real thing (150 people at once, 15 minutes):
//     k6 run -e PEAK=150 -e MINUTES=15 hub-load.js
//   To include signed-in members, add test sign-in tokens (see README.md):
//     k6 run -e PEAK=150 -e MINUTES=15 -e TOKENS="eyJ...,eyJ..." hub-load.js
//
// What it does: two kinds of simulated people arrive together.
//   visitors (60%)  open the welcome page from the email, start Emily's video, look at the public home page
//   members  (40%)  load the hub the way a signed-in browser does, then read a few pages (needs TOKENS)
// What it does NOT do: ask for sign-in codes (those send real emails and call Insightly) or use Ask the Data
// (each question costs money). Test those separately and gently.
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const SITE = (__ENV.SITE || 'https://research.aiacanada.com').replace(/\/$/, '');
const SB = (__ENV.SUPABASE_URL || 'https://bbrdihxafpgexnfvkshl.supabase.co').replace(/\/$/, '');
const KEY = __ENV.SUPABASE_KEY || 'sb_publishable_UTBDPqTfwGQF-JU-sUIFrA_-x0Xd5KL';   // public key, same one the site ships
// ---- SETTINGS: in the Grafana Cloud script editor, change these two numbers for each run ----
const DEFAULT_PEAK = 10;      // people on the site at once: 10 for the smoke test, then 150, then 300
const DEFAULT_MINUTES = 4;    // length of the run: 4 for the smoke test, 15 for the real runs
// ---------------------------------------------------------------------------------------------
const PEAK = Number(__ENV.PEAK || DEFAULT_PEAK);
const MINUTES = Number(__ENV.MINUTES || DEFAULT_MINUTES);
const TOKENS = (__ENV.TOKENS || '').split(',').map(s => s.trim()).filter(Boolean);
const MEMBERS = TOKENS.length ? Math.round(PEAK * 0.4) : 0;
const VISITORS = PEAK - MEMBERS;
const ramp = n => [{ duration: '2m', target: n }, { duration: `${Math.max(1, MINUTES - 3)}m`, target: n }, { duration: '1m', target: 0 }];

export const options = {
  scenarios: Object.assign(
    { visitors: { executor: 'ramping-vus', exec: 'visitor', startVUs: 0, stages: ramp(VISITORS), gracefulRampDown: '20s' } },
    MEMBERS ? { members: { executor: 'ramping-vus', exec: 'member', startVUs: 0, stages: ramp(MEMBERS), gracefulRampDown: '20s' } } : {}),
  thresholds: {
    http_req_failed: ['rate<0.01'],                 // under 1% of requests fail
    page_load: ['p(95)<3000'],                      // pages come back in under 3 s for 95% of people
    api_call: ['p(95)<1500'],                       // database calls in under 1.5 s for 95%
    video_start: ['p(95)<4000'],                    // the first chunk of the video in under 4 s
    checks: ['rate>0.99'],
  },
  userAgent: 'AIA-ResearchHub-LoadTest/1.0 (k6)',
  // used only when the test runs in Grafana Cloud: send the traffic from Canada, like the members
  cloud: { name: 'Research Hub launch test', distribution: { montreal: { loadZone: 'amazon:ca:montreal', percent: 100 } } },
};

const pageLoad = new Trend('page_load', true), apiCall = new Trend('api_call', true), videoStart = new Trend('video_start', true), limited = new Rate('rate_limited');
const pause = (a, b) => sleep(a + Math.random() * (b - a));
const ok = (r, name) => { limited.add(r.status === 429); return check(r, { [name]: x => x.status >= 200 && x.status < 400 }); };

function page(path, name) { const r = http.get(SITE + path, { tags: { name } }); pageLoad.add(r.timings.duration); ok(r, name); return r; }
function file(path, name) { const r = http.get(SITE + path, { tags: { name } }); ok(r, name); return r; }
function api(method, path, body, token, name) {
  const headers = { apikey: KEY, 'content-type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = http.request(method, SB + path, body ? JSON.stringify(body) : null, { headers, tags: { name } });
  apiCall.add(r.timings.duration); ok(r, name); return r;
}
// rows the test writes are tagged so they can be deleted afterwards (see README.md)
const track = (kind, pg, item, lang, token) => api('POST', '/rest/v1/rpc/hub_track', { kind, page: pg, item: item || '', lang, sid: `loadtest-${__VU}-${__ITER}` }, token, 'rpc hub_track');

export function visitor() {
  const fr = Math.random() < 0.25, lang = fr ? 'fr' : 'en';
  group('welcome page', () => {
    page('/welcome/' + (fr ? '?lang=fr' : ''), 'welcome page');
    file('/config.js', 'config.js');
    file(fr ? '/welcome/emily-chung-fr.jpg' : '/welcome/emily-chung.jpg', 'video poster');
    file(fr ? '/welcome/emily-chung-fr.vtt' : '/welcome/emily-chung.en.vtt', 'captions');
    track('welcome_view', 'welcome', '', lang);
  });
  pause(2, 6);
  if (Math.random() < 0.7) group('Emily video', () => {
    // a browser streams the video in pieces: the first 2 MB, then more while it plays
    const src = SITE + (fr ? '/welcome/emily-chung-fr.mp4' : '/welcome/emily-chung.mp4');
    const first = http.get(src, { headers: { Range: 'bytes=0-2097151' }, tags: { name: 'video first chunk' }, responseType: 'none' });
    videoStart.add(first.timings.duration); ok(first, 'video first chunk');
    track('welcome_play', 'welcome', '', lang);
    pause(8, 20);
    if (Math.random() < 0.6) { const rest = http.get(src, { headers: { Range: 'bytes=2097152-10485759' }, tags: { name: 'video later chunk' }, responseType: 'none' }); ok(rest, 'video later chunk'); pause(10, 25); }
  });
  if (Math.random() < 0.3) group('demo clip', () => {
    const r = http.get(`${SITE}/assets/help/overview-${lang}.mp4`, { headers: { Range: 'bytes=0-1048575' }, tags: { name: 'demo clip' }, responseType: 'none' }); ok(r, 'demo clip');
    track('welcome_demo', 'welcome', 'overview', lang); pause(5, 15);
  });
  if (Math.random() < 0.5) group('public home page', () => {
    page('/', 'home page');
    api('POST', '/rest/v1/rpc/hub_catalog', {}, null, 'rpc hub_catalog');
    api('GET', '/rest/v1/hub_sponsors?select=id,name,url,alt,alt_fr,logo_path,sort,active,created_at&order=sort.asc,created_at.asc', null, null, 'sponsors');
    file('/provinces/data.json', 'provinces data');
    track('landing_view', 'landing', '', lang);
    pause(5, 20);
  });
  pause(1, 4);
}

export function member() {
  const token = TOKENS[(__VU - 1) % TOKENS.length], fr = Math.random() < 0.25, lang = fr ? 'fr' : 'en';
  let reports = [];
  group('hub first load', () => {
    page('/', 'home page');
    file('/config.js', 'config.js');
    api('POST', '/rest/v1/rpc/hub_access', {}, token, 'rpc hub_access');
    api('GET', '/rest/v1/outlook_figures?select=payload&edition=eq.2025&order=sort.asc', null, token, 'outlook figures');
    api('POST', '/rest/v1/rpc/outlook_is_admin', {}, token, 'rpc outlook_is_admin');
    const rep = api('GET', '/rest/v1/hub_reports?select=id,slug,title,series,published_on,summary,key_findings,source_url,status,sections,lang,pair_id,pair_builtin&status=eq.published&order=published_on.desc.nullslast', null, token, 'reports list');
    try { reports = rep.json() || []; } catch (e) { reports = []; }
    file('/economy/data.json', 'economy data'); file('/cities/data.json', 'cities data');
    if (reports.length) api('GET', `/rest/v1/hub_figures?select=payload,report_id,sort&report_id=in.(${reports.map(r => r.id).join(',')})&hidden=eq.false&order=sort.asc&offset=0&limit=1000`, null, token, 'report figures');
    api('GET', '/rest/v1/hub_sponsors?select=id,name,url,alt,alt_fr,logo_path,sort,active,created_at&order=sort.asc,created_at.asc', null, token, 'sponsors');
    track('session', 'home', '', lang, token); track('page', 'home', '', lang, token);
  });
  // reading: pages after the first load need no new data, so only the usage counts go to the server
  const n = 3 + Math.floor(Math.random() * 6);
  for (let i = 0; i < n; i++) {
    pause(8, 30);
    const r = reports.length ? reports[Math.floor(Math.random() * reports.length)] : null;
    if (r) track('page', 'r:' + r.slug, r.slug, lang, token); else track('page', 'macro', '', lang, token);
    if (Math.random() < 0.15) track('chart_csv', r ? 'r:' + r.slug : 'macro', 'loadtest', lang, token);
  }
  if (Math.random() < 0.2) group('help video', () => {
    const v = http.get(`${SITE}/assets/help/overview-${lang}.mp4`, { headers: { Range: 'bytes=0-1048575' }, tags: { name: 'demo clip' }, responseType: 'none' }); ok(v, 'demo clip');
    track('help_video', 'help', 'overview', lang, token); pause(10, 30);
  });
  pause(2, 8);
}
