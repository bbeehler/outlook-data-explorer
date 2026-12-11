/* ---------- Usage tracking and the admin Reporting page ----------
   Tracking: one short row per event through the hub_track database function (never breaks a page if it fails).
   Reporting: admins only, totals and organization-level figures only. Nothing on the page names a person. */
const USAGE_SID = (() => { try { let s = sessionStorage.getItem('hubSid'); if (!s) { s = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('hubSid', s); } return s; } catch { return ''; } })();
function usageTrack(kind, item, page) {
  try {
    if (typeof SB === 'undefined') return;
    SB.rpc('hub_track', { kind, page: page === undefined ? String(typeof current === 'string' ? current : '') : page, item: String(item || ''), lang: LANG === 'fr' ? 'fr' : 'en', sid: USAGE_SID }).then(() => {}, () => {});
  } catch { /* tracking must never break the page */ }
}
const USAGE_ADMIN_PAGES = ['reports', 'access', 'sponsors', 'usage', 'clutch-admin'];
// which report a page belongs to ('' for pages that are not part of a report)
function usageReportOf(id) {
  if (/^r:/.test(id)) return id.slice(2).split('~')[0];
  const t = TOPICS.find(x => x.id === id);
  return t && ['outlook', 'outlook-home'].includes(t.group) ? 'outlook-study-2025' : '';
}
{ let lastPage = null;
  const drawPage = render;                                   // every page render: count the visit once, and each new page once
  render = function () {
    const out = drawPage.apply(this, arguments);
    try {
      if (!document.body.classList.contains('is-gated') && typeof current === 'string') {
        const day = new Date().toISOString().slice(0, 10);
        let seen = null; try { seen = sessionStorage.getItem('hubVisit'); } catch { /* private mode */ }
        if (seen !== day) { try { sessionStorage.setItem('hubVisit', day); } catch { /* ignore */ } usageTrack('session', '', current); }
        if (current !== lastPage && !$('#q').value.trim()) { lastPage = current; if (!USAGE_ADMIN_PAGES.includes(current)) usageTrack('page', usageReportOf(current), current); }
      }
    } catch { /* ignore */ }
    return out;
  }; }
// chart actions: copy data, CSV, copy for AI (the figure is the card the button sits in)
{ const figOf = () => { const c = document.activeElement && document.activeElement.closest && document.activeElement.closest('article.card'); return c ? c.id.replace(/^fig-/, '') : ''; };
  const csv = saveCsv; saveCsv = function (ds) { usageTrack('chart_csv', ds && ds.id); return csv.apply(this, arguments); };
  const copy = copyText; copyText = function (txt, okMsg) {
    if (/^Data copied/.test(okMsg || '')) usageTrack('chart_copy', figOf()); else if (/starter prompt/.test(okMsg || '')) usageTrack('chart_ai', figOf());
    return copy.apply(this, arguments); }; }

/* ----- the Reporting page ----- */
const US = { from: null, to: null, staff: false, data: null, filter: '' };
const usDay = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const usN = v => Number(v || 0).toLocaleString(LANG === 'fr' ? 'fr-CA' : 'en-CA');
const usMoney = c => (Number(c || 0) / 100).toLocaleString(LANG === 'fr' ? 'fr-CA' : 'en-CA', { style: 'currency', currency: 'CAD' });
const usDate = s => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(LANG === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'short', day: 'numeric' }); };
const US_RESULT = { approved_member: 'Approved: member organization', approved_list: 'Approved: already on the access list', approved_admin: 'Approved: AIA Canada staff', approved_buyer: 'Approved: report buyer',
  denied_lapsed: 'Refused: membership has lapsed', denied_no_org: 'Refused: contact has no organization in Insightly', denied_not_found: 'Refused: email not found in Insightly', rate_limited: 'Refused: too many tries in an hour', error: 'Error while checking' };
const US_FEATURE = [['chart_copy', 'Copy data'], ['chart_csv', 'Download CSV'], ['chart_ai', 'Copy for AI'], ['chart_pop', 'Pop out a chart'], ['builder_add', 'Add to Report Studio'], ['builder_export', 'Report Studio downloads'], ['help_video', 'Help video plays']];
const US_PAGE = { home: 'Home', help: 'Help and demos', rstudio: 'Report Studio', provinces: 'Vehicles by province', jobs: 'Auto care jobs', macro: 'Economic indicators', cities: 'Cities', usedprices: 'Used vehicle prices' };
function usReportName(slug) {
  if (slug === 'outlook-study-2025') return 'Outlook Study 2025';
  const r = (typeof REPORTS !== 'undefined' ? REPORTS : []).find(x => x.slug === slug);
  return r ? r.title : slug;
}
function usPageName(id) {
  if (US_PAGE[id]) return tr(US_PAGE[id]);
  if (/^studio/.test(id)) return tr('Data Studio');
  const t = TOPICS.find(x => x.id === id); return t ? (t.label || t.name) : id;
}
function usVideoName(id) { const c = (typeof HELP_CLIPS !== 'undefined' ? HELP_CLIPS : []).find(x => x.id === id); return c ? c[LANG === 'fr' ? 'fr' : 'en'].t : id; }
// a plain table: heads = [label, ...], rows = [[cell, ...]]; numbers are right-aligned and never translated
function usTable(heads, rows, empty) {
  if (!rows.length) return h('p', { class: 'gate-muted' }, empty || 'Nothing in this period yet.');
  const cell = (v, i) => typeof v === 'number' ? h('td', { class: 'num', 'data-noi18n': '' }, usN(v)) : (v && v.nodeType ? h('td', {}, v) : h('td', i === 0 ? { 'data-noi18n': '' } : {}, String(v == null ? '' : v)));
  return h('div', { class: 'tbl-wrap us-tbl' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map((x, i) => h('th', i && rows[0] && typeof rows[0][i] === 'number' ? { class: 'num' } : {}, x)))),
    h('tbody', {}, rows.map(r => h('tr', {}, r.map(cell))))));
}
const usTile = (v, l, s) => h('div', { class: 'sp-stat' }, h('b', { 'data-noi18n': '' }, typeof v === 'number' ? usN(v) : v), h('span', {}, l), s ? h('span', { class: 'gate-muted us-sub', 'data-noi18n': '' }, s) : null);
const usPanel = (id, title, ...kids) => h('section', { class: 'panel us-panel', 'aria-labelledby': id }, h('h2', { id }, title), ...kids.filter(Boolean));
function usSections(D) {
  // every section as { title, heads, rows } so the page and the CSV come from the same numbers
  const N = D.now, R = D.range, W = D.welcome || {}, en = W.en || {}, fr = W.fr || {}, F = D.features || {};
  const sum = k => Number(en[k] || 0) + Number(fr[k] || 0);
  const vids = {}; for (const v of D.help_videos || []) { const o = vids[v.video] = vids[v.video] || { en: 0, fr: 0 }; o[v.lang === 'fr' ? 'fr' : 'en'] += Number(v.plays); }
  return {
    weekly: { title: 'Week by week', heads: ['Week of', 'Active organizations', 'Active people', 'Page views', 'First sign-ins', 'Questions asked'],
      rows: (D.weekly || []).map(w => [usDate(w.week), Number(w.orgs), Number(w.people), Number(w.views), Number(w.first_sign_ins), Number(w.questions)]) },
    orgs: { title: 'By organization', heads: ['Organization', 'People with access', 'Active people', 'Visits', 'Page views', 'Most-viewed report', 'Last active'],
      rows: (D.orgs || []).map(o => [/^\(/.test(o.org) ? tr(o.org) : o.org, Number(o.with_access), Number(o.people), Number(o.visits), Number(o.views), o.top_report ? usReportName(o.top_report) : '', usDate(o.last)]) },
    funnel: { title: 'Launch funnel', heads: ['Step', 'English', 'French', 'Total'],
      rows: [['Welcome page visitors', 'visitors'], ['Played Emily’s video', 'plays'], ['Watched it to the end', 'finished'], ['Clicked through to sign in', 'sign_in_clicks'], ['Demo video plays on the welcome page', 'demo_plays']]
        .map(([l, k]) => [tr(l), Number(en[k] || 0), Number(fr[k] || 0), sum(k)]) },
    reports: { title: 'Reports', heads: ['Report', 'Page views', 'Organizations', 'People'], rows: (D.reports || []).map(r => [usReportName(r.report), Number(r.views), Number(r.orgs), Number(r.people)]) },
    pages: { title: 'Other pages', heads: ['Page', 'Page views', 'Organizations', 'People'], rows: (D.pages || []).map(r => [usPageName(r.page), Number(r.views), Number(r.orgs), Number(r.people)]) },
    features: { title: 'Features', heads: ['Feature', 'Times used', 'Organizations', 'People'], rows: US_FEATURE.map(([k, l]) => [tr(l), Number((F[k] || {}).n || 0), Number((F[k] || {}).orgs || 0), Number((F[k] || {}).people || 0)]) },
    videos: { title: 'Help and demo videos', heads: ['Video', 'English plays', 'French plays'], rows: Object.entries(vids).map(([id, o]) => [usVideoName(id), o.en, o.fr]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2])) },
    access: { title: 'Sign-in requests', heads: ['Result', 'Requests'], rows: Object.entries((D.access || {}).by_result || {}).map(([k, n]) => [tr(US_RESULT[k] || k), Number(n)]).sort((a, b) => b[1] - a[1]) },
    refused: { title: 'Organizations refused', heads: ['Organization', 'Reason', 'Requests'], rows: ((D.access || {}).refused_orgs || []).map(o => [o.org, tr(US_RESULT[o.result] || o.result), Number(o.n)]) },
    sales: { title: 'Purchases by report', heads: ['Report', 'Purchases', 'Revenue'], rows: ((D.sales || {}).by_report || []).map(r => [usReportName(String(r.report || '').replace(/^r:/, '')), Number(r.n), h('span', { 'data-noi18n': '' }, usMoney(r.cents))]) },
    sponsors: { title: 'Sponsor logo clicks', heads: ['Sponsor', 'Clicks', 'From the French side', 'While signed in'], rows: (D.sponsors || []).map(s => [s.sponsor, Number(s.clicks), Number(s.fr), Number(s.signed_in)]) },
    summary: { title: 'Summary', heads: ['Measure', 'Value'], rows: [
      ['Member organizations (current)', Number(N.member_orgs)], ['Organizations with at least one person signed in, all time', Number(N.orgs_signed_in_ever)], ['People who have signed in, all time', Number(N.signed_in_ever)],
      ['People with access', Number(N.people_with_access)], ['Active organizations in the period', Number(R.active_orgs)], ['Active people in the period', Number(R.active_people)],
      ['People who came back on another day', Number(R.returning_people)], ['Visits', Number(R.visits)], ['Page views', Number(R.page_views)], ['First sign-ins in the period', Number(R.first_sign_ins)],
      ['Ask the Data questions', Number(D.ask.questions)], ['Organizations that asked a question', Number(D.ask.orgs)], ['Questions that failed', Number(D.ask.failed)],
      ['Active subscriptions today', Number(N.active_subscriptions)], ['Reports saved in Report Studio, all time', Number(N.saved_builder_reports)]].map(([l, v]) => [tr(l), v]) },
  };
}
function usCsv(D) {
  const S = usSections(D), q = v => { const s = v && v.nodeType ? v.textContent : String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [[tr('AIA Canada Research Hub: usage report')], [tr('Period'), D.from, D.to], [tr('AIA Canada staff included'), D.include_staff ? tr('Yes') : tr('No')], []];
  for (const k of ['summary', 'weekly', 'orgs', 'funnel', 'reports', 'pages', 'features', 'videos', 'access', 'refused', 'sales', 'sponsors']) {
    const s = S[k]; out.push([tr(s.title)], s.heads.map(x => tr(x)), ...s.rows, []);
  }
  return '\ufeff' + out.map(r => r.map(q).join(',')).join('\r\n');
}
async function renderUsage(main) {
  const today = new Date();
  if (!US.to) { US.to = usDay(today); US.from = usDay(new Date(today.getTime() - 29 * 86400000)); }
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Admin'), h('h1', {}, 'Reporting'),
    h('p', {}, 'How the Research Hub is being used. Every figure is a total or is shown by organization. No one person’s activity appears here.')));
  const reload = () => { US.data = null; if (current === 'usage') render(); };
  const preset = (days, label) => h('button', { type: 'button', class: 'act', 'aria-pressed': String(US.to === usDay(today) && US.from === usDay(new Date(today.getTime() - (days - 1) * 86400000))),
    onclick: () => { US.to = usDay(today); US.from = usDay(new Date(today.getTime() - (days - 1) * 86400000)); reload(); } }, label);
  const dFrom = h('input', { type: 'date', id: 'usFrom', value: US.from, max: usDay(today), onchange: e => { if (e.target.value) { US.from = e.target.value; if (US.from > US.to) US.to = US.from; reload(); } } });
  const dTo = h('input', { type: 'date', id: 'usTo', value: US.to, max: usDay(today), onchange: e => { if (e.target.value) { US.to = e.target.value; if (US.to < US.from) US.from = US.to; reload(); } } });
  const staff = h('input', { type: 'checkbox', id: 'usStaff', onchange: e => { US.staff = e.target.checked; reload(); } }); staff.checked = US.staff;
  const csvBtn = h('button', { type: 'button', class: 'act', disabled: true, onclick: () => { if (US.data && DOWNLOADS) DOWNLOADS.save({ filename: `research-hub-usage-${US.from}-to-${US.to}.csv`, data: usCsv(US.data) }); } }, 'Download CSV');
  main.append(h('div', { class: 'panel us-controls' },
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Period' }, preset(7, 'Last 7 days'), preset(30, 'Last 30 days'), preset(90, 'Last 90 days'), preset(365, 'Last 12 months')),
    h('div', { class: 'us-dates' }, h('label', { for: 'usFrom' }, 'From'), dFrom, h('label', { for: 'usTo' }, 'To'), dTo,
      h('label', { class: 'us-check', for: 'usStaff' }, staff, h('span', {}, 'Include AIA Canada staff'))),
    h('div', { class: 'chips us-out' }, csvBtn, h('button', { type: 'button', class: 'act', onclick: () => window.print() }, 'Print'))));
  const body = h('div', { class: 'us-body' }, h('p', { class: 'gate-muted', role: 'status' }, 'Loading…'));
  main.append(body);
  if (!US.data) {
    const want = US.from + US.to + US.staff;
    const { data, error } = await SB.rpc('hub_usage_report', { d_from: US.from, d_to: US.to, include_staff: US.staff });
    if (current !== 'usage' || want !== US.from + US.to + US.staff) return;
    if (error || !data) { body.replaceChildren(h('p', { role: 'alert' }, 'The report could not be loaded. Try again in a moment.')); return; }
    US.data = data;
  }
  const D = US.data, S = usSections(D), N = D.now, R = D.range;
  csvBtn.disabled = !DOWNLOADS;
  const since = D.tracking_since ? String(D.tracking_since).slice(0, 10) : null;
  const note = !since ? 'Page and feature tracking has just been switched on, so views and feature counts start from today. Sign-ins, questions, purchases and sponsor clicks go back further.'
    : (since > D.from ? h('span', {}, h('span', {}, 'Page and feature tracking started on '), h('span', { 'data-noi18n': '' }, usDate(since)), h('span', {}, '. Before that date, only sign-ins, questions, purchases and sponsor clicks were recorded.')) : null);
  const filter = h('input', { class: 'tsearch', type: 'search', placeholder: tr('Filter organizations'), 'aria-label': tr('Filter organizations'), value: US.filter });
  const orgBox = h('div', {});
  const drawOrgs = () => { const f = US.filter.trim().toLowerCase(); orgBox.replaceChildren(usTable(S.orgs.heads, S.orgs.rows.filter(r => !f || String(r[0]).toLowerCase().includes(f)), 'No organization has used the hub in this period yet.')); };
  filter.addEventListener('input', () => { US.filter = filter.value; drawOrgs(); }); drawOrgs();
  const max = Math.max(1, ...(D.weekly || []).map(w => Number(w.views)));
  const bars = (D.weekly || []).length > 1 ? h('div', { class: 'us-bars', role: 'img', 'aria-label': tr('Page views by week') }, (D.weekly || []).map(w =>
    h('div', { class: 'us-bar', title: usDate(w.week) + ': ' + usN(w.views) }, h('i', { style: `height:${Math.round(Number(w.views) / max * 100)}%` }), h('span', { 'data-noi18n': '' }, usDate(w.week).replace(/,? \d{4}$/, ''))))) : null;
  const sales = D.sales || {}, rep = (sales.by_kind || {}).report || {}, sub = (sales.by_kind || {}).subscription || {};
  const lang = D.language || {};
  body.replaceChildren(
    note ? h('p', { class: 'us-note' }, note) : null,
    usPanel('usAdopt', 'Adoption',
      h('div', { class: 'sp-stats' },
        usTile(Number(N.orgs_signed_in_ever), 'Organizations signed in, all time', tr('of') + ' ' + usN(N.member_orgs) + ' ' + tr('member organizations')),
        usTile(Number(N.signed_in_ever), 'People signed in, all time', tr('of') + ' ' + usN(N.people_with_access) + ' ' + tr('with access so far')),
        usTile(Number(R.active_orgs), 'Active organizations in this period'),
        usTile(Number(R.active_people), 'Active people in this period'),
        usTile(Number(R.returning_people), 'Came back on another day'),
        usTile(Number(R.first_sign_ins), 'First sign-ins in this period')),
      h('h3', {}, 'Week by week'), bars, usTable(S.weekly.heads, S.weekly.rows)),
    usPanel('usOrgs', 'By organization', h('p', { class: 'gate-muted' }, 'Organizations that used the hub in this period. “Active people” is a count; names are not shown.'), filter, orgBox),
    usPanel('usFunnel', 'Launch funnel', h('p', { class: 'gate-muted' }, 'From the welcome page to the hub. Email sends, opens and clicks are in HubSpot.'),
      usTable(S.funnel.heads, S.funnel.rows),
      h('div', { class: 'sp-stats' }, usTile(Number(R.active_people), 'People who used the hub in this period'), usTile(Number(D.landing_views), 'Visits to the public home page'))),
    usPanel('usUse', 'What people use',
      h('h3', {}, 'Reports'), usTable(S.reports.heads, S.reports.rows),
      h('h3', {}, 'Other pages'), usTable(S.pages.heads, S.pages.rows),
      h('h3', {}, 'Features'), usTable(S.features.heads, S.features.rows),
      h('h3', {}, 'Help and demo videos'), usTable(S.videos.heads, S.videos.rows, 'No video plays in this period yet.'),
      h('h3', {}, 'Language'), h('div', { class: 'sp-stats' }, usTile(Number(lang.en || 0), 'People using the hub in English'), usTile(Number(lang.fr || 0), 'People using the hub in French'))),
    usPanel('usAsk', 'Ask the Data', h('p', { class: 'gate-muted' }, 'Counts only. The questions themselves are not stored.'),
      h('div', { class: 'sp-stats' }, usTile(Number(D.ask.questions), 'Questions asked'), usTile(Number(D.ask.people), 'People who asked'), usTile(Number(D.ask.orgs), 'Organizations that asked'), usTile(Number(D.ask.failed), 'Questions that failed'))),
    usPanel('usAccess', 'Sign-in requests', usTable(S.access.heads, S.access.rows, 'No sign-in requests in this period.'),
      h('h3', {}, 'Organizations refused'), usTable(S.refused.heads, S.refused.rows, 'No one was refused in this period.')),
    usPanel('usSales', 'Sales to non-members', h('p', { class: 'gate-muted' }, 'From the purchase records in the hub. For refunds and payouts, use Stripe.'),
      h('div', { class: 'sp-stats' }, usTile(Number(rep.n || 0), 'Single reports sold', usMoney(rep.cents)), usTile(Number(sub.n || 0), 'New subscriptions', usMoney(sub.cents)),
        usTile(Number(N.active_subscriptions), 'Active subscriptions today'), usTile(Number(sales.granted_free || 0), 'Access granted at no charge')),
      S.sales.rows.length ? usTable(S.sales.heads, S.sales.rows) : null),
    usPanel('usSponsors', 'Sponsor logo clicks', usTable(S.sponsors.heads, S.sponsors.rows, 'No sponsor logo was clicked in this period.')));
}
