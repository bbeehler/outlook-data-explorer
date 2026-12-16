/* ---------- AIA Canada Research Hub: sections, research reports, economy, links between sources, report manager ---------- */
const BASE_TOPICS = TOPICS.filter(t => !['home', 'access'].includes(t.id)).map(t => ({ ...t, group: 'outlook' }));
let REPORTS = [], ECON = null, CITIES = null;
const OUTLOOK_TAGS = { sector: ['labour', 'technicians', 'independent-shops'], vehicles: ['vehicles-on-road', 'vehicle-sales', 'vehicle-age'],
  ev: ['ev', 'vehicle-sales'], demand: ['maintenance', 'service-choice', 'driving', 'parts'], economy: ['inflation', 'repair-prices', 'household-finances'], intl: ['ev'] };
const isCarfax = r => /carfax\.ca/i.test((r && r.source_url) || '');
let CARFAX_R = null;
const sourceOf = d => d.topic === 'usedprices' ? 'clutch' : d.topic === 'macro' || d.topic === 'cities' ? 'macro' : String(d.topic).startsWith('r:') ? 'report' : 'outlook';
const tagsOf = d => d.tags || OUTLOOK_TAGS[d.topic] || [];
const fmtDate = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-CA', { year: 'numeric', month: 'long' }) : '';
QUESTIONS.splice(0, QUESTIONS.length,
  'Are repair prices rising faster than overall inflation?',
  'Where do Canadians get their vehicles serviced, and why?',
  'How fast is EV adoption growing, and what do EV owners think about maintenance?',
  'How many people work in automotive repair, and how are wages changing?',
  'How many vehicles are on Canadian roads, and how old are they?',
  'What do the latest research reports say about trust in repair shops?');

const OUTLOOK_HERE = LANG === 'en';   // the built-in Outlook Study 2025 is in English only, so it is shown on the English side only
let RAWSEC = {};   // section keys of every published report, both languages, in order
let PAIR_REDIRECT = {};   // report in the other language -> its version in the viewer's language
async function loadHub() {
  const [rep, econ, cities] = await Promise.all([
    SB.from('hub_reports').select('id,slug,title,series,published_on,summary,key_findings,source_url,status,sections,lang,pair_id,pair_builtin').eq('status', 'published').order('published_on', { ascending: false, nullsFirst: false }),
    fetch('economy/data.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('cities/data.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
    loadClutch(),
  ]);
  CITIES = cities && Array.isArray(cities.cities) ? cities : null;
  REPORTS = rep.data || [];
  // Languages: each side of the hub shows only the reports in its own language. A report with no version in the viewer's
  // language is not shown at all. PAIR_REDIRECT sends a link to the other-language version to this language's version.
  { const byId = Object.fromEntries(REPORTS.map(r => [r.id, r])); PAIR_REDIRECT = {};
    RAWSEC = Object.fromEntries(REPORTS.map(r => ['r:' + r.slug, (Array.isArray(r.sections) ? r.sections : []).filter(x => x && x.key).map(x => x.key)]));
    for (const r of REPORTS) { const p = r.pair_id && byId[r.pair_id];
      if ((r.lang || 'en') !== LANG && p && (p.lang || 'en') === LANG) PAIR_REDIRECT['r:' + r.slug] = 'r:' + p.slug; }
    // The built-in Outlook Study 2025 is English. A French report linked to it is its French version.
    const ofr = REPORTS.find(r => r.pair_builtin === 'outlook' && r.lang === 'fr');
    if (ofr && LANG === 'fr') for (const id of ['outlook', ...BASE_TOPICS.map(t => t.id)]) PAIR_REDIRECT[id] = 'r:' + ofr.slug;
    if (ofr && LANG === 'en') PAIR_REDIRECT['r:' + ofr.slug] = 'outlook';
    REPORTS = REPORTS.filter(r => (r.lang || 'en') === LANG);
    // CARFAX Canada's Used Vehicle Market Insights sit under Macro data, not with AIA Canada's own research
    CARFAX_R = REPORTS.find(isCarfax) || null; }
  ECON = econ;
  let figs = [];
  if (REPORTS.length) {
    for (let from = 0; ; from += 1000) {
      const { data } = await SB.from('hub_figures').select('payload,report_id,sort').in('report_id', REPORTS.map(r => r.id)).eq('hidden', false).order('sort').range(from, from + 999);
      figs = figs.concat(data || []); if (!data || data.length < 1000) break;
    }
  }
  const order = Object.fromEntries(REPORTS.map((r, i) => [r.id, i]));
  figs = figs.filter(f => order[f.report_id] !== undefined);
  figs.sort((a, b) => order[a.report_id] - order[b.report_id] || a.sort - b.sort);
  const outlook = OUTLOOK_HERE ? DS.filter(d => sourceOf(d) === 'outlook') : [];   // the Outlook Study exists in English only
  // Reports with sections get one page per section (topic r:<slug>~<section key>); charts without a known section go to "Other findings".
  for (const r of REPORTS) {
    const secs = Array.isArray(r.sections) ? r.sections.filter(x => x && x.key) : [];
    const keys = new Set(secs.map(x => x.key));
    const mine = figs.filter(f => f.report_id === r.id);
    if (secs.length && mine.some(f => !keys.has(f.payload.section))) secs.push({ key: 'other', name: 'Other findings', blurb: 'Charts not yet placed in a section.' });
    r._sections = secs.filter(x => mine.some(f => (keys.has(f.payload.section) ? f.payload.section : 'other') === x.key));
    r._keys = keys;
  }
  const topicOf = (r, p) => r._sections.length ? `r:${r.slug}~${r._keys.has(p.section) ? p.section : 'other'}` : 'r:' + r.slug;
  const reportFigs = figs.map(f => { const r = REPORTS.find(x => x.id === f.report_id); return { ...f.payload, topic: topicOf(r, f.payload), source: isCarfax(r) ? `CARFAX Canada, ${r.title}` : `AIA Canada, ${r.title}` }; });
  const macro = ((ECON && ECON.datasets) || []).map(frData);   // the hub's own data follows the viewer's language
  DS = [...outlook, ...reportFigs, ...macro, ...cityRankings().map(frData), ...clutchDatasets().map(frData)];
  const seen = new Set(); DS = DS.filter(d => !seen.has(d.id) && seen.add(d.id));
  BYID = Object.fromEntries(DS.map(d => [d.id, d]));
  TOPICS.splice(0, TOPICS.length,
    { id: 'home', name: 'Overview', blurb: '' },
    ...REPORTS.flatMap(r => [{ id: 'r:' + r.slug, name: r.title, label: r.title, group: 'research', blurb: r.summary, report: r },
      ...r._sections.map((sec, i) => ({ id: `r:${r.slug}~${sec.key}`, name: sec.name, label: `${r.title}: ${sec.name}`, group: 'research-sec', parent: 'r:' + r.slug, blurb: sec.blurb, report: r, section: sec, index: i }))]),
    { id: 'outlook', name: 'Overview', group: 'outlook-home', blurb: 'The 2025 Outlook Study, prepared with EY: the size of Canada\u2019s auto care sector, vehicles on the road, EVs, demand for repair, prices and how Canada compares.' },
    ...BASE_TOPICS,
    { id: 'macro', name: 'Economic indicators', group: 'economy', blurb: 'Prices, vehicle sales, jobs, wages and interest rates from Statistics Canada and the Bank of Canada, updated twice a month.' },
    { id: 'cities', name: 'Cities', label: 'Economy: Cities', group: 'economy-sec', blurb: 'Population, age, jobs, income, how people get to work and EV adoption for every census metropolitan area, from Statistics Canada.' },
    { id: 'usedprices', name: 'Used vehicle prices', label: 'Macro data: Used vehicle prices', group: 'economy-sec', blurb: 'What used vehicles sell for each month, nationally, by province, by body style and for the best-selling models, from Clutch\u2019s Used Car Pricing Report.' },
    { id: 'reports', name: 'Research reports', group: 'admin', blurb: '' },
    { id: 'access', name: 'Manage access', group: 'admin', blurb: '' },
    { id: 'sponsors', name: 'Sponsors', group: 'admin', blurb: '' },
    { id: 'usage', name: 'Reporting', group: 'admin', blurb: '' },
    { id: 'clutch-admin', name: 'Used vehicle prices (Clutch)', group: 'admin', blurb: '' });
  try { await loadStudio(); studioPrefetch(); } catch { STUDIO.list = []; }
}

/* ---------- pop out: open any chart or table large, over the page ---------- */
const POP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
const POP_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function closePop() {
  const el = document.querySelector('.card.popped'); document.body.classList.remove('pop-open');
  if (!el) return; el.classList.remove('popped'); const b = el.querySelector('.pop-btn'); if (b) { b.innerHTML = POP_ICON + '<span>' + tr('Pop out') + '</span>'; b.setAttribute('aria-pressed', 'false'); b.focus({ preventScroll: true }); }
  window.dispatchEvent(new Event('resize'));
}
// Under a chart: keep the two actions people use most in view (Add to Report Studio, Explain) and put the rest under "More".
const MORE_ICON = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
function tidyActs(acts, ds) {
  const all = [...acts.children], keep = all.filter(b => b.classList.contains('rs-add') || b.classList.contains('ai'));
  const rest = all.filter(b => !keep.includes(b));
  // a link straight to this chart
  rest.push(h('button', { type: 'button', class: 'act', html: ICON.copy + tr('Copy link'), title: tr('Copies a link that opens the hub at this chart'), onclick: () => copyText(linkTo(ds.id), 'Link copied.') }));
  if (!keep.length && rest.length <= 4) { acts.replaceChildren(...rest); return; }   // nothing to feature: show everything, as before
  const menu = h('div', { class: 'more-menu', role: 'menu' }, rest);
  for (const b of rest) { b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => { det.open = false; }); }
  const det = h('details', { class: 'more' }, h('summary', { class: 'act', 'aria-label': tr('More actions'), html: MORE_ICON + '<span>' + tr('More') + '</span>' }), menu);
  acts.replaceChildren(...keep, det);
}
document.addEventListener('click', e => { for (const d of document.querySelectorAll('details.more[open]')) if (!d.contains(e.target)) d.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') for (const d of document.querySelectorAll('details.more[open]')) { d.open = false; const sm = d.querySelector('summary'); if (sm) sm.focus(); } });
function popButton(el) {
  el.classList.add('can-pop');
  const on = el.classList.contains('popped');
  el.append(h('button', { type: 'button', class: 'pop-btn', 'aria-pressed': String(on), html: (on ? POP_X : POP_ICON) + '<span>' + tr(on ? 'Close' : 'Pop out') + '</span>', onclick: e => {
    e.stopPropagation();
    if (el.classList.contains('popped')) return closePop();
    closePop(); el.classList.add('popped'); document.body.classList.add('pop-open'); usageTrack('chart_pop', (el.id || '').replace(/^fig-/, ''));
    const b = el.querySelector('.pop-btn'); b.innerHTML = POP_X + '<span>' + tr('Close') + '</span>'; b.setAttribute('aria-pressed', 'true');
    window.dispatchEvent(new Event('resize'));
  } }));
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.card.popped')) closePop(); });
document.addEventListener('mousedown', e => { const el = document.querySelector('.card.popped'); if (el && !el.contains(e.target) && !e.target.closest('#drawer,.toast')) closePop(); });

/* ---------- rail and pages ---------- */
function railButton(t, cls, count) {
  const n = count != null ? count : t.group === 'research' ? DS.filter(d => d.topic === t.id || d.topic.startsWith(t.id + '~')).length : DS.filter(d => d.topic === t.id).length;
  return h('button', { type: 'button', class: cls || null, 'aria-current': String(current === t.id), title: t.name, onclick: () => { closeNav(); go(t.id); } },
    h('span', { class: 'rname' }, t.name), n && t.id !== 'defs' ? h('span', { class: 'count' }, n) : null);
}
// a report in the menu, with its sections listed under it while you're inside that report
function railReport(t) {
  const open = current === t.id || current.startsWith(t.id + '~');
  const subs = open ? TOPICS.filter(x => x.parent === t.id).map(x => railButton(x, 'sub')) : [];
  return [railButton(t, 'rep' + (open ? ' open' : '')), ...subs];
}
// opens the "How to use the hub" guide on the home page (left-menu shortcut and footer link)
function openHowTo(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
    closeNav(); if (current !== TOPICS[0].id) go(TOPICS[0].id);
    setTimeout(() => { const d = document.getElementById('howto'); if (!d) return; d.open = true; d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); const sm = d.querySelector('summary'); if (sm) sm.focus({ preventScroll: true }); }, 60);
}

function render() {
  closePop();
  RSEQ++;
  LAZY.clear();
  const rail = $('#rail');
  const pickAny = currentReport();
  const pick = pickAny && (pickAny.kind === 'research' || pickAny.kind === 'outlook') ? pickAny : null;
  const inSrc = pickAny && pickAny.kind === 'carfax' ? pickAny : pick;   // a report whose sections go in the right-hand menu
  const list = reportList().filter(r => r.kind !== 'economy' && r.kind !== 'carfax');
  const sel = h('select', { class: 'sel rpick', id: 'reportPick', 'aria-label': 'Choose a report',
    onchange: e => { const r = list.find(x => x.id === e.target.value); go(r ? r.overview : 'home'); } },
    h('option', { value: '', selected: !pick }, 'Choose a report\u2026'),
    ...list.map(r => h('option', { value: r.id, selected: pick && pick.id === r.id }, r.short)));
  // Two clearly separate blocks: AIA Canada's own research, then macro data.
  const ours = [h('div', { class: 'ours-h' }, h('span', { class: 'ours-mark', 'aria-hidden': 'true' }), 'AIA Canada research')];
  if (pick) {
    ours.push(h('label', { class: 'rgroup', for: 'reportPick' }, 'Report'), h('div', { class: 'rpick-wrap' }, sel));
  } else {
    // Outside a report the menu does not list report names: one link leads to the list on the home page.
    if (list.length) ours.push(h('button', { type: 'button', onclick: () => { closeNav(); go('home'); setTimeout(() => { const el = document.getElementById('reportsH'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); } },
      h('span', { class: 'rname' }, 'Reports in the hub'), h('span', { class: 'count' }, list.length)));
    else ours.push(h('p', { class: 'small', style: 'margin:6px 0 4px' }, 'No reports in this language yet.'));
  }
  const pub = h('div', { class: 'pubdata', role: 'group', 'aria-labelledby': 'pubdataH' },
    h('div', { class: 'pub-h', id: 'pubdataH' }, h('span', { class: 'pub-tag' }, 'Macro data')),
    railButton({ ...TOPICS.find(t => t.id === 'macro'), name: 'Economic indicators' }, 'pub', DS.filter(d => d.topic === 'macro').length),
    CITIES ? railButton(TOPICS.find(t => t.id === 'cities'), 'pub') : null,
    h('button', { type: 'button', class: 'pub', 'aria-current': String(current === 'provinces'), onclick: () => { closeNav(); go('provinces'); } }, h('span', { class: 'rname' }, 'Vehicles by province')),
    CLUTCH ? railButton(TOPICS.find(t => t.id === 'usedprices'), 'pub') : null,
    CARFAX_R ? h('button', { type: 'button', class: 'pub', 'aria-current': String(current.split('~')[0] === 'r:' + CARFAX_R.slug), onclick: () => { closeNav(); go('r:' + CARFAX_R.slug); } }, h('span', { class: 'rname' }, 'CARFAX Market Insights')) : null,
    h('button', { type: 'button', class: 'pub', 'aria-current': String(current === 'jobs'), onclick: () => { closeNav(); go('jobs'); } }, h('span', { class: 'rname' }, 'Auto care jobs')));
  // shortcut under Home: opens the "How to use the hub" guide at the bottom of the home page
  const howLink = h('button', { type: 'button', class: 'rail-sub', title: 'How to use the hub', onclick: openHowTo }, h('span', { class: 'rname' }, 'How to use the hub'));
  const helpLink = h('button', { type: 'button', class: 'rail-sub', 'aria-current': String(current === 'help'), onclick: () => { closeNav(); go('help'); } }, h('span', { class: 'rname' }, 'Help and demos'));
  // My tools: the person's own workspace, in plain view (these are also in the account menu)
  const toolBtns = [];
  if (rsOn()) toolBtns.push(h('button', { type: 'button', 'aria-current': String(current === 'rstudio'), onclick: () => { closeNav(); RS.view = 'home'; go('rstudio'); } }, h('span', { class: 'rname' }, 'Report Studio'), RS.clips && RS.clips.length ? h('span', { class: 'count', 'data-noi18n': '' }, String(RS.clips.length)) : null));
  if (SAMPLE) toolBtns.push(h('button', { type: 'button', onclick: () => { closeNav(); openDrawer(); } }, h('span', { class: 'rname' }, 'Ask the data')));
  const tools = toolBtns.length ? h('div', { class: 'ours mytools' }, h('div', { class: 'ours-h' }, h('span', { class: 'ours-mark', 'aria-hidden': 'true' }), 'My tools'), toolBtns) : '';
  rail.replaceChildren(railButton({ ...TOPICS[0], name: 'Home' }), howLink, helpLink, h('div', { class: 'ours' }, ours), tools, pub, studioRail() || '');
  // "In this report": a menu on the right, shown only inside a report (not while searching). It stays in view while the page scrolls.
  { const wrap = document.querySelector('.wrap'); let side = $('#rmenu');
    const inReport = inSrc && !$('#q').value.trim();
    // Economic indicators: the same right-hand menu, listing each chart on the page as a jump link
    const onPage = !inReport && current === 'macro' && !$('#q').value.trim() ? DS.filter(d => d.topic === 'macro') : [];
    const smooth = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const mount = () => { if (!side) { side = h('aside', { class: 'rmenu', id: 'rmenu', 'aria-labelledby': 'rmenuH' }); wrap.append(side); } wrap.classList.add('has-rmenu'); };
    // a jump link to one chart on the page
    const jump = (d, cls) => h('button', { type: 'button', class: cls || null, title: d.title, onclick: () => { const el = document.getElementById('fig-' + d.id); if (!el) return; const dl = side.querySelector('.rmenu-list'); if (dl && innerWidth < 1280) dl.open = false;   // close first, so the page does not shift mid-scroll
      requestAnimationFrame(() => { el.scrollIntoView({ behavior: smooth(), block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }); } },
      h('span', { class: 'rname', 'data-noi18n': '' }, d.title.replace(/, Canada$/, '')));
    // a collapsible list: open beside the page on wide screens, closed above it on narrow ones so the charts are not pushed down
    const fill = (heading, items) => { const list = h('details', { class: 'rmenu-list' }, h('summary', {}, h('h2', { class: 'rmenu-h', id: 'rmenuH' }, heading)), ...items);
      list.open = innerWidth >= 1280;
      side.replaceChildren(list, h('button', { type: 'button', class: 'rmenu-top', onclick: () => window.scrollTo({ top: 0, behavior: smooth() }) }, h('span', { 'aria-hidden': 'true' }, '\u2191 '), 'Return to the top of page')); };
    if (onPage.length > 3) { mount();
      // the same groups as the page, each group name jumping to its heading
      fill('On this page', econGroups().flatMap(g => [h('button', { type: 'button', class: 'rmenu-g', onclick: () => { const el = document.getElementById('econ-' + g.id); if (!el) return; const dl = side.querySelector('.rmenu-list'); if (dl && innerWidth < 1280) dl.open = false; requestAnimationFrame(() => el.scrollIntoView({ behavior: smooth(), block: 'start' })); } }, h('span', { class: 'rname' }, g.name)),
        ...g.figs.map(d => jump(d, 'rmenu-sub'))])); }
    else if (!inReport && current === 'usedprices' && !$('#q').value.trim() && typeof clutchView === 'function' && clutchView().groups.reduce((n, g) => n + g.figs.length, 0) > 3) { mount();
      // Used vehicle prices: the same menu, built from what the page shows (the month picked, or a draft being previewed)
      fill('On this page', clutchView().groups.flatMap(g => [h('button', { type: 'button', class: 'rmenu-g', onclick: () => { const el = document.getElementById(g.id); if (!el) return; const dl = side.querySelector('.rmenu-list'); if (dl && innerWidth < 1280) dl.open = false; requestAnimationFrame(() => el.scrollIntoView({ behavior: smooth(), block: 'start' })); } }, h('span', { class: 'rname' }, g.name)),
        ...g.figs.map(d => jump({ ...d, title: d.title.replace(/, [A-Za-zéû]+ \d{4}( and a year earlier| et un an plus tôt)?$/, '') }, 'rmenu-sub'))])); }
    else if (!inReport) { if (side) side.remove(); wrap.classList.remove('has-rmenu'); }
    else {
      mount();
      const item = (t, name, n) => h('button', { type: 'button', 'aria-current': String(current === t.id), onclick: () => go(t.id) }, h('span', { class: 'rname' }, name), n ? h('span', { class: 'count' }, n) : null);
      const items = [item(TOPICS.find(t => t.id === inSrc.overview), 'Report overview', inSrc.charts)];
      for (const t of inSrc.sections) {
        const charts = t.id === 'defs' ? [] : DS.filter(d => d.topic === t.id);
        items.push(item(t, t.name, charts.length));
        // inside the section being read, list its charts as jump links (only when there are enough to be worth it)
        if (current === t.id && charts.length >= 4) items.push(h('div', { class: 'rmenu-subs', role: 'group', 'aria-label': 'Charts in this section' }, ...charts.map(d => jump(d, 'rmenu-sub'))));
      }
      fill('In this report', items);
    } }
  renderProfile();
  const main = $('#main');
  for (const c of main.querySelectorAll('canvas')) { freeChart(c); }
  main.replaceChildren();
  const q = $('#q').value.trim();
  if (q) return renderSearch(main, q);
  if (current === 'access') return IS_ADMIN ? renderAccess(main) : renderHome(main);
  if (current === 'reports') return IS_ADMIN ? renderReportsAdmin(main) : renderHome(main);
  if (current === 'sponsors') return IS_ADMIN ? renderSponsorsAdmin(main) : renderHome(main);
  if (current === 'usage') return IS_ADMIN ? renderUsage(main) : renderHome(main);
  if (current === 'clutch-admin') return IS_ADMIN ? renderClutchAdmin(main) : renderHome(main);
  if (current === 'help') return renderHelp(main);
  if (current === 'rstudio') return renderRStudio(main);
  if (current === 'provinces' || current === 'jobs') return renderEmbedded(main, current);
  if (current === 'studio' || current.startsWith('studio:')) return renderStudio(main);
  const t = TOPICS.find(x => x.id === current);
  if (!t || current === 'home') { current = 'home'; return renderHome(main); }
  if (current === 'macro') return renderEconomy(main);
  if (current === 'cities') return renderCities(main);
  if (current === 'usedprices') return renderUsedPrices(main);
  if (current === 'outlook') return renderOutlookOverview(main);
  if (t.section) return renderReportSection(main, t);
  if (t.report) return renderReport(main, t);
  main.append(h('div', { class: 'banner', role: 'note' }, h('span', {}, h('b', {}, 'For your own use. '), 'Contains S&P Global Mobility and IMR Inc. data licensed to AIA Canada. Please don\u2019t redistribute it. Figures are unaudited estimates; see the disclaimer at the bottom of the page.')));
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Outlook Study 2025'), h('h1', {}, t.name), h('p', {}, t.blurb)));
  for (const ds of DS.filter(d => d.topic === current)) main.append(card(ds));
  main.append(pageFoot());
}
function lastVal(a) { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return [a[i], i]; return [null, -1]; }
// Every report in the hub, for the menu's report picker and the home page
function reportList() {
  const out = REPORTS.filter(r => canOpen('r:' + r.slug)).map(r => ({ id: 'r:' + r.slug, kind: isCarfax(r) ? 'carfax' : 'research', overview: 'r:' + r.slug, short: r.title, title: r.title,
    meta: [isCarfax(r) ? 'CARFAX Canada' : (r.series || 'AIA Canada research'), fmtDate(r.published_on)].filter(Boolean).join(' \u00b7 '), summary: r.summary,
    sections: TOPICS.filter(t => t.parent === 'r:' + r.slug), charts: DS.filter(d => d.topic === 'r:' + r.slug || d.topic.startsWith('r:' + r.slug + '~')).length }));
  if (canOpen('outlook') && OUTLOOK_HERE) out.push({ id: 'outlook', kind: 'outlook', overview: 'outlook', short: 'Outlook Study 2025', title: 'Outlook Study 2025', meta: 'AIA Canada with EY \u00b7 January 2025',
    summary: TOPICS.find(t => t.id === 'outlook').blurb, sections: TOPICS.filter(t => t.group === 'outlook'), charts: DS.filter(d => sourceOf(d) === 'outlook' && d.kind !== 'defs').length });
  out.push({ id: 'macro', kind: 'economy', overview: 'macro', short: 'Economic indicators', title: 'Economic indicators', meta: `Statistics Canada and Bank of Canada${ECON && ECON.built ? ' \u00b7 updated ' + fmtDay(ECON.built) : ''}`,
    summary: TOPICS.find(t => t.id === 'macro').blurb + (CITIES ? ' Includes a profile of every metro area.' : ''), sections: TOPICS.filter(t => t.group === 'economy-sec'), charts: DS.filter(d => ['macro', 'clutch'].includes(sourceOf(d))).length });
  return out;
}
const fmtDay = s => new Date(s + 'T12:00:00').toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
function currentReport() {
  const list = reportList();
  if (current.startsWith('r:')) return list.find(r => r.id === current.split('~')[0]);
  if (current === 'outlook' || BASE_TOPICS.some(t => t.id === current)) return list.find(r => r.id === 'outlook');
  if (current === 'macro' || current === 'cities' || current === 'usedprices') return list.find(r => r.id === 'macro');
  return null;
}
function kpiTiles(which) {
  const tile = (v, l, s, target) => h('button', { type: 'button', class: 'kpi', onclick: () => jump(target) }, h('span', { class: 'v' }, v), h('span', { class: 'l' }, l), h('span', { class: 's' }, s));
  const tiles = [];
  const sumAt = (d, i) => d.series.filter(x => !/^total$/i.test(x.name)).reduce((t, x) => t + (x.vals[i] || 0), 0);
  if (which !== 'economy') {
    try { const v = BYID['vio-national'], vn = v.cats.length - 1; tiles.push(tile(fmt(sumAt(v, vn), 'vehicles'), 'Vehicles in operation', `Dec. ${v.cats[vn]} \u00b7 Outlook Study`, 'vio-national')); } catch {}
    try { const s = BYID['ev-share'], [a, ai] = lastVal(s.series[0].vals); tiles.push(tile(fmt(a, '%'), 'EV share of new vehicles', `${s.cats[ai]} \u00b7 Outlook Study`, 'ev-share')); } catch {}
    try { const g = BYID['gdp-trend'], n = g.cats.length - 1; tiles.push(tile(fmt(sumAt(g, n), '$B'), 'Auto care sector GDP', `${g.cats[n]} \u00b7 Outlook Study`, 'gdp-trend')); } catch {}
  }
  if (which !== 'outlook') {
    try { const c = BYID['econ-cpi-repair'], [r, ri] = lastVal(c.series[1].vals), [all] = lastVal(c.series[0].vals); tiles.push(tile((r >= 0 ? '+' : '') + fmt(r, '%'), 'Repair and parts prices, past year', `${c.cats[ri]} \u00b7 all items ${(all >= 0 ? '+' : '') + fmt(all, '%')}`, 'econ-cpi-repair')); } catch {}
    try { const j = BYID['econ-repair-jobs'], [n, ni] = lastVal(j.series[0].vals); tiles.push(tile(Math.round(n).toLocaleString('en-CA'), 'Jobs in automotive repair', `${j.cats[ni]} \u00b7 Statistics Canada`, 'econ-repair-jobs')); } catch {}
    try { const p = BYID['econ-policy-rate'], [v, vi] = lastVal(p.series[0].vals); tiles.push(tile(fmt(v, p.unit), 'Bank of Canada policy rate', `${p.cats[vi]}`, 'econ-policy-rate')); } catch {}
    if (which === 'economy') try { const d = BYID['econ-debt-service'], [v, vi] = lastVal(d.series[0].vals); tiles.push(tile(fmt(v, '%'), 'Household debt service ratio', `${d.cats[vi]} \u00b7 share of disposable income`, 'econ-debt-service')); } catch {}
  }
  return tiles.length ? h('div', { class: 'kpis' }, tiles) : null;
}
function renderHome(main) {
  const list = reportList().filter(r => r.kind !== 'economy' && r.kind !== 'carfax');
  main.append(h('div', { class: 'topic-head' }, h('h1', {}, 'Welcome to the Research Hub'),
    h('p', {}, 'All of AIA Canada\u2019s research in one place: our consumer research reports and the 2025 Outlook Study, as interactive charts you can explore, copy and ask questions about. Economic, city and provincial vehicle data are under Macro data.')));
  // how to use
  const step = (n, title, text) => h('li', { class: 'howto-step' }, h('span', { class: 'howto-n', 'aria-hidden': 'true' }, n), h('div', {}, h('b', {}, title), h('span', {}, text)));
  // first visit: the how-to is open; after that it stays closed. It sits at the bottom of the page, under the reports.
  let firstVisit = true; try { firstVisit = !localStorage.getItem('aia-howto-seen'); localStorage.setItem('aia-howto-seen', '1'); } catch (e) {}
  const howtoBox = h('details', { class: 'panel howto', id: 'howto', open: firstVisit && innerWidth > 760 }, h('summary', {}, h('h2', {}, 'How to use the hub')),
    h('ol', { class: 'howto-list' },
      step('1', 'Pick a report', 'Choose a report from the list on this page or from the menu (tap Menu on a phone). The menu then shows that report\u2019s sections.'),
      step('2', 'Read it section by section', 'Each report opens with its summary and key findings, then one page per section. Use Next section at the bottom of each page to keep going.'),
      step('3', 'Explore any chart', 'Switch between Chart and Table, tap a legend label to show or hide it, and use Copy data or CSV to take the numbers into Excel or a presentation.'),
      step('4', 'Follow the connections', 'Under each chart, Related data links to findings and economic figures on the same topic, so you can see the bigger picture.'),
      step('5', 'Ask a question', SAMPLE ? 'Open your account menu (top right), choose Ask the data and ask in plain language. Answers use only the hub\u2019s data and name the chart behind each number.' : 'Use the search box to find charts on any topic across every report.'),
      step('6', 'Search everything', 'Type a topic such as repair prices, EV owners or technicians in the search box to find matching charts in every report.'),
      rsOn() ? step('7', 'Build your own report', 'Under any chart, choose Add to Report Studio (switch to Table first to collect a table). Then open Report Studio from your account menu (top right), place what you collected on pages with your own headings and notes, and download the report as a PDF or PowerPoint.') : null));
  // reports
  main.append(h('h2', { class: 'sec-h', id: 'reportsH' }, `Reports in the hub (${list.length})`));
  if (!list.length) main.append(h('p', { class: 'empty' }, 'No reports are available in this language yet.'));
  main.append(h('div', { class: 'topics replist' }, list.map(r => h('button', { type: 'button', class: 'tcard rcard', onclick: () => go(r.overview) },
    h('span', { class: 'ref' }, r.meta), h('b', {}, r.title),
    h('span', {}, (r.summary || '').length > 200 ? r.summary.slice(0, 197) + '\u2026' : r.summary),
    h('span', { class: 'rstats' }, [r.sections.length ? `${r.sections.length} section${r.sections.length === 1 ? '' : 's'}` : null, `${r.charts} charts`].filter(Boolean).join(' \u00b7 '), h('span', { class: 'ropen' }, 'Open \u2192'))))));
  if (rsOn() || SAMPLE) {
    const tcard = (ref, title, text, onclick) => h('button', { type: 'button', class: 'tcard toolcard', onclick }, h('span', { class: 'ref' }, ref), h('b', {}, title), h('span', {}, text), h('span', { class: 'rstats' }, h('span', { class: 'ropen' }, 'Open \u2192')));
    main.append(h('h2', { class: 'sec-h', id: 'toolsH' }, 'Your tools'), h('div', { class: 'topics toollist' },
      rsOn() ? tcard(RS.clips && RS.clips.length ? `${RS.clips.length} ${tr('collected')}` : tr('Build and download'), 'Report Studio', 'Collect charts and tables from anywhere in the hub and turn them into your own report, as a PDF or PowerPoint.', () => { RS.view = 'home'; go('rstudio'); }) : null,
      SAMPLE ? tcard(tr('Plain-language questions'), 'Ask the data', 'Ask a question and get an answer drawn only from the hub\u2019s figures, with the chart behind each number named.', () => openDrawer()) : null));
  }
  const store = storeSection(); if (store) main.append(store);
  // macro data, kept visibly apart from AIA Canada's research
  const pcard = (ref, title, text, onclick, href) => h(href ? 'a' : 'button', { class: 'tcard pcard', ...(href ? { href } : { type: 'button', onclick }) }, h('span', { class: 'ref' }, ref), h('b', {}, title), h('span', {}, text));
  main.append(h('section', { class: 'pubsec', 'aria-labelledby': 'pubsecH' },
    h('div', { class: 'pubsec-h' }, h('span', { class: 'pub-tag' }, 'Macro data'), h('h2', { id: 'pubsecH' }, 'The market around the research')),
    h('div', { class: 'topics' },
      pcard(`Statistics Canada and Bank of Canada${ECON && ECON.built ? ' \u00b7 updated ' + fmtDay(ECON.built) : ''}`, 'Economic indicators', 'Prices, vehicle sales, jobs, wages and interest rates that shape demand for repair and parts.', () => go('macro')),
      CITIES ? pcard('Statistics Canada', 'Cities', 'Population, jobs, income, commuting and EV adoption for every metro area.', () => go('cities')) : null,
      pcard('Statistics Canada and provincial governments', 'Vehicles by province', 'Vehicles on the road and new registrations in every province and territory, with makes and models for Ontario and Quebec.', () => go('provinces')),
      pcard('Job Bank, COPS and the 2021 Census', 'Auto care jobs', 'Workers, wages, job outlooks and projections to 2035 for collision, automotive service and parts installer trades, in every province and territory.', () => go('jobs')))));
  const tiles = kpiTiles();
  if (tiles) main.append(h('h2', { class: 'sec-h' }, 'At a glance'), tiles);
  if (SAMPLE) {
    main.append(h('section', { class: 'panel' }, h('h2', {}, 'Try a question'),
      h('p', { style: 'margin:0;color:var(--ink-2);font-size:14px' }, 'Answers draw on every report, the Outlook Study and the economic data, and name the figure behind each number.'),
      h('div', { class: 'chips' }, QUESTIONS.map(qq => h('button', { type: 'button', class: 'qchip', onclick: () => openDrawer({ ask: qq }) }, qq)))));
  }
  main.append(howtoBox);
  main.append(pageFoot());
}
function renderOutlookOverview(main) {
  const t = TOPICS.find(x => x.id === 'outlook');
  main.append(h('div', { class: 'banner', role: 'note' }, h('span', {}, h('b', {}, 'For your own use. '), 'Contains S&P Global Mobility and IMR Inc. data licensed to AIA Canada. Please don\u2019t redistribute it. Figures are unaudited estimates; see the disclaimer at the bottom of the page.')));
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'AIA Canada with EY \u00b7 January 2025'), h('h1', {}, 'Outlook Study 2025'), h('p', {}, t.blurb)));
  main.append(h('div', { class: 'chips' }, pdfBtn('outlook')));
  const tiles = kpiTiles('outlook'); if (tiles) main.append(tiles);
  const secs = TOPICS.filter(x => x.group === 'outlook');
  main.append(h('h2', { class: 'sec-h' }, 'Sections'));
  main.append(h('div', { class: 'topics secs' }, secs.map((x, i) => { const n = DS.filter(d => d.topic === x.id).length;
    return h('button', { type: 'button', class: 'tcard', onclick: () => go(x.id) }, h('span', { class: 'ref' }, `Section ${i + 1}${x.id === 'defs' ? '' : ` \u00b7 ${n} charts`}`), h('b', {}, x.name), h('span', {}, x.blurb)); })));
  main.append(pageFoot());
}
function renderReport(main, t) {
  const r = t.report;
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, [isCarfax(r) ? 'CARFAX Canada' : null, r.series || 'AIA Canada research', fmtDate(r.published_on)].filter(Boolean).join(' · ')),
    h('h1', {}, r.title), r.summary ? h('p', {}, r.summary) : null));
  const acts = h('div', { class: 'chips' });
  acts.append(pdfBtn('r:' + r.slug));
  const untilR = ACCESS && ACCESS.until && ACCESS.until['r:' + r.slug];
  if (untilR && !fullAccess()) acts.append(h('span', { class: 'lp-until' }, `Your access ends ${new Date(untilR).toLocaleString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}; download the PDF before then.`));
  if (SAMPLE) acts.append(h('button', { type: 'button', class: 'qchip', onclick: () => openDrawer({ ask: `Summarize the main findings of "${r.title}" and connect them to the economic data where it helps.` }) }, 'Ask about this report'));
  if (acts.childElementCount) main.append(acts);
  const kf = Array.isArray(r.key_findings) ? r.key_findings.filter(Boolean) : [];
  if (kf.length) main.append(h('section', { class: 'panel' }, h('h2', {}, 'Key findings'), h('ul', { class: 'kf' }, kf.map(k => h('li', {}, k)))));
  const mine = DS.filter(d => d.topic === t.id || d.topic.startsWith(t.id + '~'));
  const secs = TOPICS.filter(x => x.parent === t.id);
  if (!mine.length) main.append(h('p', { class: 'empty' }, 'No charts have been published for this report yet.'));
  if (secs.length) {
    main.append(h('h2', { class: 'sec-h' }, 'Sections'));
    main.append(h('div', { class: 'topics secs' }, secs.map((x, i) => { const n = DS.filter(d => d.topic === x.id).length;
      return h('button', { type: 'button', class: 'tcard', onclick: () => go(x.id) }, h('span', { class: 'ref' }, `Section ${i + 1} \u00b7 ${n} chart${n === 1 ? '' : 's'}`), h('b', {}, x.name), x.blurb ? h('span', {}, x.blurb) : null); })));
  } else for (const ds of mine) main.append(card(ds));
  const tags = new Set(mine.flatMap(tagsOf));
  const econ = DS.filter(d => d.topic === 'macro').map(d => [d, tagsOf(d).filter(x => tags.has(x)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  if (econ.length) {
    main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Connected economic data'), h('p', {}, 'Statistics Canada and Bank of Canada figures on the same topics, to put the findings in context.')));
    for (const ds of econ) main.append(card(ds));
  }
  main.append(pageFoot());
}
function renderReportSection(main, t) {
  const r = t.report, secs = TOPICS.filter(x => x.parent === t.parent), i = secs.indexOf(t);
  main.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('button', { type: 'button', class: 'linkbtn', onclick: () => go(t.parent) }, r.title), h('span', { 'aria-hidden': 'true' }, ' / '), h('span', {}, `Section ${i + 1} of ${secs.length}`)));
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, [isCarfax(r) ? 'CARFAX Canada' : null, r.series || 'AIA Canada research', fmtDate(r.published_on)].filter(Boolean).join(' \u00b7 ')),
    h('h1', {}, t.name), t.blurb ? h('p', {}, t.blurb) : null));
  for (const ds of DS.filter(d => d.topic === t.id)) main.append(card(ds));
  const prev = secs[i - 1], next = secs[i + 1];
  main.append(h('nav', { class: 'secnav', 'aria-label': 'Sections of this report' },
    prev ? h('button', { type: 'button', class: 'tcard', onclick: () => go(prev.id) }, h('span', { class: 'ref' }, '\u2190 Previous section'), h('b', {}, prev.name)) : h('button', { type: 'button', class: 'tcard', onclick: () => go(t.parent) }, h('span', { class: 'ref' }, '\u2190 Back to'), h('b', {}, 'Report overview')),
    next ? h('button', { type: 'button', class: 'tcard nx', onclick: () => go(next.id) }, h('span', { class: 'ref' }, 'Next section \u2192'), h('b', {}, next.name)) : h('button', { type: 'button', class: 'tcard nx', onclick: () => go(t.parent) }, h('span', { class: 'ref' }, 'Done \u2192'), h('b', {}, 'Report overview'))));
  main.append(pageFoot());
}
// Economic indicators, grouped by what a shop owner would look for. Anything new that is not listed lands under "More indicators".
const ECON_GROUPS = [
  ['prices', 'Prices and costs', ['econ-cpi-repair', 'econ-cpi-ownership', 'econ-cad-usd']],
  ['vehicles', 'Vehicles and fuel', ['econ-new-registrations', 'econ-zev-share', 'econ-fleet-electrified', 'econ-fuel-sales', 'econ-fuel-provinces', 'econ-fuel-monthly']],
  ['business', 'The repair business: sales, jobs and pay', ['econ-parts-retail', 'econ-repair-gdp', 'econ-repair-jobs', 'econ-repair-earnings']],
  ['households', 'Household finances and interest rates', ['econ-unemployment', 'econ-debt-service', 'econ-debt-interest', 'econ-debt-payments', 'econ-policy-rate']],
];
function econGroups() {
  const figs = DS.filter(d => d.topic === 'macro'), used = new Set();
  const out = ECON_GROUPS.map(([id, name, ids]) => ({ id, name, figs: ids.map(i => figs.find(d => d.id === i)).filter(Boolean) })).filter(g => g.figs.length);
  for (const g of out) for (const d of g.figs) used.add(d.id);
  const rest = figs.filter(d => !used.has(d.id));
  if (rest.length) out.push({ id: 'more', name: 'More indicators', figs: rest });
  return out;
}
/* Vehicles by province and Auto care jobs are their own pages (provinces/, jobs/). Inside the hub they are shown in place, under the hub's
   menu and header: the page hides its own header when framed, tells the hub how tall it is, and asks the hub to scroll for its jump links. */
const EMBED = { provinces: ['provinces/', 'Vehicles by province'], jobs: ['jobs/', 'Auto care jobs'] };
function renderEmbedded(main, id) {
  const [src, name] = EMBED[id];
  const fr = h('iframe', { class: 'hubframe', id: 'hubframe', src, title: tr(name), loading: 'eager' });
  main.append(h('p', { class: 'sr', role: 'status' }, name), fr);
  if (LANG === 'fr') main.prepend(h('p', { class: 'gate-muted hubframe-note' }, 'This page is available in English only for now.'));
}
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
  const fr = document.getElementById('hubframe'); if (!fr || e.source !== fr.contentWindow) return;
  if (typeof e.data.hubFrameHeight === 'number') fr.style.height = Math.max(400, Math.ceil(e.data.hubFrameHeight)) + 'px';
  if (typeof e.data.hubFrameScroll === 'number') window.scrollTo({ top: fr.getBoundingClientRect().top + scrollY + e.data.hubFrameScroll - 84, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
function renderEconomy(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow pubeyebrow' }, 'Macro data \u00b7 Economy'), h('h1', {}, 'The economic backdrop for auto care'),
    h('p', {}, 'Official figures on the prices, sales, jobs and rates that shape demand for repair and parts. Each chart links to research findings on the same topic.')));
  const figs = DS.filter(d => d.topic === 'macro');
  { const k = kpiTiles('economy'); if (k) main.append(k); }
  if (CITIES) main.append(h('div', { class: 'topics secs' }, h('button', { type: 'button', class: 'tcard', onclick: () => go('cities') },
    h('span', { class: 'ref' }, `${CITIES.cities.length} metro areas`), h('b', {}, 'Cities: compare metro areas'), h('span', {}, TOPICS.find(t => t.id === 'cities').blurb))));
  if (!figs.length) main.append(h('p', { class: 'empty' }, 'The economic data is being prepared. Check back shortly.'));
  for (const g of econGroups()) {
    main.append(h('h2', { class: 'sec-h econ-h', id: 'econ-' + g.id }, g.name, h('span', { class: 'count', 'data-noi18n': '' }, ' ' + g.figs.length)));
    for (const ds of g.figs) main.append(card(ds));
  }
  main.append(pageFoot());
}
/* ---------- Cities: a profile of every census metropolitan area ---------- */
const CITY_SRC = k => (CITIES && CITIES.sources && CITIES.sources[k]) || 'Statistics Canada';
const cityName = c => c.key === 'canada' ? 'Canada' : c.name;
// the numbers shown for one metro area (or Canada); null where Statistics Canada doesn't publish it
function cityStats(c) {
  const o = {};
  if (c.pop && c.pop.vals.length) { const v = c.pop.vals, n = v.length; o.pop = v[n - 1]; o.popYear = c.pop.years[n - 1]; if (n > 5) { o.growth = v[n - 1] / v[n - 6] - 1; o.growthFrom = c.pop.years[n - 6]; } }
  if (c.ages) { o.age = c.ages.median; o.young = c.ages.young; o.working = c.ages.working; o.senior = c.ages.senior; }
  if (c.jobs) { const [v, i] = lastVal(c.jobs.unemp); o.unemp = v; o.unempMonth = c.jobs.months[i]; }
  if (c.income) o.income = c.income.median2020;
  if (c.commute) { o.car = c.commute.car; o.transit = c.commute.transit; o.active = c.commute.active; o.mins = c.commute.avgMin; }
  if (c.vehicles && c.vehicles.all.length >= 4) {
    const v = c.vehicles, k = v.all.length, sum = a => a.slice(k - 4).reduce((t, x) => t + (x || 0), 0), all = sum(v.all);
    if (all >= 200) { o.ev = (sum(v.bev) + sum(v.phev)) / all; o.evPeriod = `${v.quarters[k - 4]} to ${v.quarters[k - 1]}`; }
  }
  if (c.prices) { const [v, i] = lastVal(c.prices.yoy); o.cpi = v; o.cpiMonth = c.prices.months[i]; }
  return o;
}
// ranking charts across every metro area: part of the hub's data, so search and the AI can use them
function cityRankings() {
  if (!CITIES) return [];
  const rows = CITIES.cities.map(c => [c.name, cityStats(c)]);
  const ca = cityStats(CITIES.canada);
  const any = rows.find(r => r[1].pop) || [null, {}];
  const rank = (id, title, key, unit, src, tags, note) => {
    const r = rows.filter(x => x[1][key] != null).sort((a, b) => b[1][key] - a[1][key]);
    if (!r.length) return null;
    return { id, topic: 'cities', ref: 'Cities', title, unit, chart: 'bar', orient: 'h', cats: r.map(x => x[0]), series: [{ name: title.split(',')[0], vals: r.map(x => +x[1][key].toFixed(4)) }],
      source: src, tags: ['cities', 'regional', ...tags], note: [note, ca[key] != null ? `Canada: ${fmt(ca[key], unit, 'full')}.` : ''].filter(Boolean).join(' '), canada: ca[key] };
  };
  return [
    rank('city-population', `Population by metro area, July 1, ${any[1].popYear || ''}`, 'pop', '', CITY_SRC('pop'), ['vehicles-on-road'], 'Census metropolitan areas, 2021 boundaries.'),
    rank('city-growth', `Population growth by metro area, ${any[1].growthFrom || ''} to ${any[1].popYear || ''}`, 'growth', '%', CITY_SRC('pop'), ['vehicles-on-road', 'driving'], 'Change in population over five years. Growing areas mean more vehicles and more demand for service.'),
    rank('city-age', 'Median age by metro area', 'age', 'years', CITY_SRC('pop'), ['vehicle-age'], `July 1, ${any[1].popYear || ''}.`),
    rank('city-unemployment', `Unemployment rate by metro area, ${any[1].unempMonth || ''}`, 'unemp', '%', CITY_SRC('jobs'), ['labour', 'household-finances'], 'Three-month moving average, seasonally adjusted.'),
    rank('city-income', 'Median household income by metro area, 2020', 'income', '$', CITY_SRC('income'), ['household-finances'], 'Total income of households in 2020, from the 2021 Census. 2020 incomes include pandemic benefits.'),
    rank('city-drive', 'Share of commuters who drive to work, by metro area', 'car', '%', CITY_SRC('commute'), ['driving', 'maintenance'], 'Car, truck or van, as driver or passenger. 2021 Census, taken during the pandemic.'),
    rank('city-transit', 'Share of commuters who take public transit, by metro area', 'transit', '%', CITY_SRC('commute'), ['driving'], '2021 Census, taken during the pandemic, when transit use was lower than usual.'),
    rank('city-commute', 'Average commute time by metro area', 'mins', 'minutes', CITY_SRC('commute'), ['driving'], 'One way, in minutes. 2021 Census.'),
    rank('city-ev', 'Electric share of new vehicles by metro area, past four quarters', 'ev', '%', CITY_SRC('vehicles'), ['ev', 'vehicle-sales'], `Battery electric and plug-in hybrid, as a share of all new vehicles registered${any[1].evPeriod ? ', ' + any[1].evPeriod : ''}. Not published for some areas.`),
  ].filter(Boolean);
}
let CITY_SEL = null;
function citySel() {
  if (CITY_SEL) return CITY_SEL;
  let s = []; try { s = JSON.parse(store.get('aia-cities') || '[]'); } catch {}
  const keys = new Set(CITIES.cities.map(c => c.key));
  s = (Array.isArray(s) ? s : []).filter(k => keys.has(k)).slice(0, 3);
  if (!s.length) s = [keys.has('toronto') ? 'toronto' : CITIES.cities[0].key];
  return (CITY_SEL = s);
}
function setCitySel(s) { CITY_SEL = s.filter(Boolean).filter((k, i, a) => a.indexOf(k) === i).slice(0, 3); store.set('aia-cities', JSON.stringify(CITY_SEL)); for (const k of Object.keys(UI)) if (k.startsWith('city')) delete UI[k]; render(); }
// comparison charts for the chosen metro areas, with Canada for reference
function cityCompare(sel) {
  const cs = [...sel, CITIES.canada];
  const out = [], base = { topic: 'cities', ref: 'Cities' };
  const names = cs.map(cityName);
  const time = (id, title, unit, src, get, note) => {
    const sets = cs.map(c => get(c)).map(x => x || { cats: [], vals: [] });
    const cats = [...new Set(sets.flatMap(x => x.cats))];
    const order = c => { const m = /^(?:Q(\d) )?(?:([A-Z][a-z]{2}) )?(\d{4})$/.exec(c); return m ? +m[3] * 100 + (m[1] ? +m[1] * 3 : m[2] ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 + 1 : 0) : 0; };
    cats.sort((a, b) => order(a) - order(b));
    const series = sets.map((x, i) => ({ name: names[i], vals: cats.map(c => { const j = x.cats.indexOf(c); return j < 0 ? null : x.vals[j]; }) })).filter(x => x.vals.some(v => v != null));
    if (series.length) out.push({ ...base, id, title, unit, chart: 'line', cats, series, source: src, note });
  };
  time('city-cmp-pop', 'Population change since ' + ((CITIES.canada.pop || {}).years || [''])[0], '%', CITY_SRC('pop'),
    c => c.pop && { cats: c.pop.years, vals: c.pop.vals.map(v => +(v / c.pop.vals[0] - 1).toFixed(4)) }, 'Change from the first year shown, so areas of different sizes can be compared.');
  time('city-cmp-unemp', 'Unemployment rate', '%', CITY_SRC('jobs'), c => c.jobs && { cats: c.jobs.months, vals: c.jobs.unemp }, 'Three-month moving average, seasonally adjusted.');
  time('city-cmp-ev', 'Electric share of new vehicle registrations', '%', CITY_SRC('vehicles'),
    c => c.vehicles && { cats: c.vehicles.quarters, vals: c.vehicles.all.map((t, i) => t >= 50 ? +(((c.vehicles.bev[i] || 0) + (c.vehicles.phev[i] || 0)) / t).toFixed(4) : null) }, 'Battery electric and plug-in hybrid, as a share of all new vehicles registered in the quarter.');
  time('city-cmp-cpi', 'Consumer prices, change from a year earlier', '%', CITY_SRC('prices'), c => c.prices && { cats: c.prices.months, vals: c.prices.yoy }, 'All items. Statistics Canada publishes prices for a few large cities only.');
  const st_ = cs.map(cityStats);
  if (st_.some(x => x.young != null)) out.push({ ...base, id: 'city-cmp-age', title: 'Age mix of the population', unit: '%', chart: 'stacked', cats: names,
    series: [['Under 15', 'young'], ['15 to 64', 'working'], ['65 and older', 'senior']].map(([n, k]) => ({ name: n, vals: st_.map(x => x[k] != null ? +x[k].toFixed(4) : null) })), source: CITY_SRC('pop'), note: `July 1, ${st_[0].popYear || ''}.`,
    insight: '<strong>Aged 65 and older: ' + names.map((n, i) => `${esc(n)} ${fmt(st_[i].senior, '%')}`).join(' \u00b7 ') + '</strong>' });
  if (st_.some(x => x.income != null)) out.push({ ...base, id: 'city-cmp-income', title: 'Median household income, 2020', unit: '$', chart: 'bar', cats: names,
    series: [{ name: 'Median household income', vals: st_.map(x => x.income ?? null) }], source: CITY_SRC('income'), note: 'Total income of households, 2021 Census.' });
  if (st_.some(x => x.car != null)) out.push({ ...base, id: 'city-cmp-commute', title: 'How people get to work', unit: '%', chart: 'stacked', cats: names,
    series: [['Car, truck or van', 'car'], ['Public transit', 'transit'], ['Walk or bike', 'active']].map(([n, k]) => ({ name: n, vals: st_.map(x => x[k] != null ? +x[k].toFixed(4) : null) }))
      .concat([{ name: 'Other', vals: st_.map(x => x.car != null ? +Math.max(0, 1 - x.car - (x.transit || 0) - (x.active || 0)).toFixed(4) : null) }]), source: CITY_SRC('commute'), note: 'Main way of getting to work, 2021 Census (taken during the pandemic).',
    insight: '<strong>Drive to work: ' + names.map((n, i) => `${esc(n)} ${fmt(st_[i].car, '%')}`).join(' \u00b7 ') + '</strong> \u00b7 transit: ' + names.map((n, i) => `${esc(n)} ${fmt(st_[i].transit, '%')}`).join(', ') });
  return out;
}
function renderCities(main) {
  main.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('button', { type: 'button', class: 'linkbtn', onclick: () => go('macro') }, 'Economic indicators'), h('span', { 'aria-hidden': 'true' }, ' / '), h('span', {}, 'Cities')));
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow pubeyebrow' }, 'Macro data \u00b7 Cities'), h('h1', {}, 'Cities'),
    h('p', {}, 'Who lives in each metro area, how the local economy is doing, how people get around and how quickly they are switching to electric vehicles. Pick a city, and add up to two more to compare.')));
  if (!CITIES) { main.append(h('p', { class: 'empty' }, 'The city data is being prepared. Check back shortly.')); main.append(pageFoot()); return; }
  const sel = citySel();
  const byKey = Object.fromEntries(CITIES.cities.map(c => [c.key, c]));
  const provs = [...new Set(CITIES.cities.map(c => c.province))];
  const picker = (i, label) => h('label', { class: 'cpick' }, h('span', { class: 'ref' }, label),
    h('select', { class: 'sel', onchange: e => { const s = sel.slice(); s[i] = e.target.value; setCitySel(i === 0 ? s : s.filter(Boolean)); } },
      i ? h('option', { value: '', selected: !sel[i] }, 'None') : null,
      provs.map(p => h('optgroup', { label: p }, CITIES.cities.filter(c => c.province === p).map(c => h('option', { value: c.key, selected: sel[i] === c.key }, c.name))))));
  main.append(h('div', { class: 'panel cpicks' }, picker(0, 'City'), picker(1, 'Compare with'), sel[1] ? picker(2, 'And') : null));
  // at a glance: one column per chosen area, plus Canada
  const cols = [...sel.map(k => byKey[k]), CITIES.canada];
  const S = cols.map(cityStats);
  const first = S.find(x => x.pop) || {};
  const rowsDef = [
    ['Population', x => fmt(x.pop, '', 'full'), `July 1, ${first.popYear || ''}`],
    ['Growth over five years', x => x.growth == null ? '–' : (x.growth >= 0 ? '+' : '') + fmt(x.growth, '%'), `${first.growthFrom || ''} to ${first.popYear || ''}`],
    ['Median age', x => x.age == null ? '–' : x.age.toFixed(1), ''],
    ['Aged 65 and older', x => fmt(x.senior, '%'), ''],
    ['Unemployment rate', x => fmt(x.unemp, '%'), first.unempMonth || ''],
    ['Median household income', x => fmt(x.income, '$'), '2020'],
    ['Drive to work', x => fmt(x.car, '%'), '2021 Census'],
    ['Take public transit', x => fmt(x.transit, '%'), '2021 Census'],
    ['Average commute', x => x.mins == null ? '–' : x.mins.toFixed(1) + ' min', 'One way'],
    ['Electric share of new vehicles', x => fmt(x.ev, '%'), 'Past four quarters'],
    ['Prices, change from a year earlier', x => x.cpi == null ? '–' : (x.cpi >= 0 ? '+' : '') + fmt(x.cpi, '%'), 'Large cities only'],
  ];
  main.append(h('section', { class: 'panel' }, h('h2', {}, 'At a glance'),
    h('div', { class: 'tablewrap' }, h('table', { class: 'ctable' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, ''), cols.map(c => h('th', { scope: 'col' }, cityName(c), c.province ? h('span', { class: 'ref' }, c.province) : null)))),
      h('tbody', {}, rowsDef.map(([l, f, sub]) => h('tr', {}, h('th', { scope: 'row' }, l, sub ? h('span', { class: 'ref' }, sub) : null), S.map(x => h('td', {}, f(x)))))))),
    h('p', { class: 'cnote' }, '– means Statistics Canada doesn’t publish this for the area.')));
  if (SAMPLE) main.append(h('div', { class: 'chips' }, h('button', { type: 'button', class: 'qchip', onclick: () => openDrawer({ ask: `What stands out about ${cols.slice(0, -1).map(cityName).join(' and ')} for an auto care business, compared with Canada? Use the city data and connect it to our research where it helps.` }) }, `Ask about ${cols.length > 2 ? 'these cities' : cityName(cols[0])}`)));
  main.append(h('h2', { class: 'sec-h' }, 'Compare'));
  for (const ds of cityCompare(sel.map(k => byKey[k]))) main.append(card(frData(ds)));
  main.append(h('h2', { class: 'sec-h' }, 'All metro areas'));
  main.append(h('p', { class: 'cnote' }, `${cityName(byKey[sel[0]])} is highlighted.`));
  for (const ds of DS.filter(d => d.topic === 'cities')) {
    ds.highlight = byKey[sel[0]].name;
    const i = ds.cats.indexOf(ds.highlight), v = i < 0 ? null : ds.series[0].vals[i];
    ds.insight = i < 0 ? `<strong>Not published for ${esc(ds.highlight)}.</strong>` : `<strong>${esc(ds.highlight)}: ${fmt(v, ds.unit, 'full')}${ds.unit === 'minutes' ? ' minutes' : ''}, ${i ? ordinal(i + 1) + ' highest' : 'the highest'} of ${ds.cats.length}</strong>` + (ds.canada != null ? ` · Canada: ${fmt(ds.canada, ds.unit, 'full')}` : '');
    main.append(card(ds));
  }
  if (CITIES.built) main.append(h('p', { class: 'cnote' }, `City data last updated ${fmtDay(CITIES.built)}.`));
  main.append(pageFoot());
}
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

function pageFoot() {
  const f = h('footer', { class: 'pagefoot' });
  const carfaxHere = CARFAX_R && current.startsWith('r:') && isCarfax(REPORTS.find(r => 'r:' + r.slug === current.split('~')[0]));
  const src = carfaxHere ? 'carfax' : current === 'usedprices' ? 'clutch' : current === 'macro' || current === 'cities' ? 'macro' : current.startsWith('r:') ? 'report' : current === 'home' ? 'all' : 'outlook';
  if (src === 'outlook' || src === 'all') f.append(
    h('span', {}, 'Outlook Study: © 2024 AIA Canada. Data tool prepared with Ernst & Young LLP. Figures rely on unaudited data from proprietary and public sources and may be revised. AIA Canada and EY make no warranty as to accuracy or completeness.'),
    h('span', {}, 'S&P Global Mobility materials are the copyrighted property of S&P Global Mobility, represent its data and opinions as of original publication, and should not be used for financial or investment purposes. Replacement rates © IMR Inc. All rights reserved.'));
  if (src === 'carfax') f.append(h('span', {}, 'CARFAX Market Insights: \u00a9 CARFAX Canada, from the CARFAX Canada Used Vehicle Market Insights report.'));
  if (src === 'report' || src === 'all') f.append(h('span', {}, 'Research reports: © AIA Canada. Charts are built from the figures in each published report; see the full report for methodology and sample details. Member resource: do not redistribute.'));
  if (src === 'macro' || src === 'all') f.append(h('span', {}, `Economic data: Statistics Canada (Statistics Canada Open Licence) and the Bank of Canada. Adapted by AIA Canada; this does not constitute an endorsement by Statistics Canada or the Bank of Canada.${ECON && ECON.built ? ' Last updated ' + ECON.built + '.' : ''}`));
  if (src === 'clutch') f.append(h('span', {}, RS_NOTICES.clutch[0]));
  f.append(h('span', { class: 'ver' }, `Research Hub version ${typeof HUB_VERSION !== 'undefined' ? HUB_VERSION : ''}`));
  return f;
}
function relatedFor(ds) {
  const mine = new Set(tagsOf(ds)); if (!mine.size) return null;
  const s = sourceOf(ds);
  const hits = DS.filter(d => d !== ds && sourceOf(d) !== s && sourceOf(d) !== 'outlook').map(d => [d, tagsOf(d).filter(x => mine.has(x)).length]).filter(x => x[1] > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!hits.length) return null;
  const label = d => { if (sourceOf(d) === 'macro') return 'Economy'; const t = TOPICS.find(x => x.id === d.topic) || {}; return t.label || t.name || 'Research'; };
  return h('div', { class: 'related' }, h('span', { class: 'ref' }, sourceOf(ds) === 'macro' ? 'What our research says' : 'Related data'),
    hits.map(([d]) => h('button', { type: 'button', class: 'rel', onclick: () => { $('#q').value = ''; jump(d.id); } }, h('span', { class: 'ref' }, label(d)), d.title)));
}
function aiPack(ds) {
  return `You are helping me understand data from the AIA Canada Research Hub (source: ${ds.source}). Using only the data below, tell me in plain language: (1) the main takeaway and (2) the biggest change or difference. Report what the data shows only: no advice, recommendations or interpretation. Quote numbers exactly and say if something cannot be answered from this data.\n\n${textFor(ds, st(ds).opt[(ds.cube || {}).dims?.[0]])}`;
}
function score(ds, q) {
  const words = q.toLowerCase().split(/\W+/).filter(w => w.length > 1);
  const syn = { ev: 'electric bev phev ev', evs: 'electric bev phev ev', jobs: 'employment employees labour', workers: 'employment employees labour', cars: 'vehicles', trucks: 'light truck',
    shops: 'businesses enterprises repair independent', parts: 'replacement products imports parts', kms: 'kilometres vkt', driving: 'kilometres vkt trip', price: 'cpi inflation prices repair-prices',
    prices: 'cpi inflation repair-prices', inflation: 'cpi inflation', wages: 'earnings', pay: 'earnings', rates: 'interest rate', interest: 'rate', dealership: 'dealer dealership', dealers: 'dealer dealership',
    trust: 'trust', province: 'provincial region', service: 'service-choice maintenance repair', maintenance: 'maintenance service' };
  const topic = (t => t.label || t.name || '')(TOPICS.find(t => t.id === ds.topic) || {});
  const hay = (ds.title + ' ' + (ds.ref || '') + ' ' + (ds.note || '') + ' ' + topic + ' ' + tagsOf(ds).join(' ') + ' ' + (ds.cats || []).join(' ') + ' ' + (ds.series || []).map(s => s.name).join(' ') + (ds.kind === 'table' ? ds.rows.map(r => r[0]).join(' ') : '') + (ds.kind === 'rank' ? Object.values(ds.rank).flat().map(r => r[0]).join(' ') : '') + (ds.cube ? ds.cube.cats.join(' ') + ' ' + ds.cube.series.join(' ') : '')).toLowerCase();
  let sc = 0;
  for (const w of words) {
    const alts = [w, ...(syn[w] || '').split(' ').filter(Boolean)];
    for (const a of alts) { if (ds.title.toLowerCase().includes(a)) sc += 3; else if (hay.includes(a)) sc += 1; }
  }
  return sc;
}
function catalogue() { return DS.map(d => `${d.id}: ${d.title} [${(t => t.label || t.name)(TOPICS.find(t => t.id === d.topic) || { name: d.topic })}${d.ref ? ', ' + d.ref : ''}]`).join('\n'); }

/* ---------- admin: research report manager ---------- */
let ADM = { view: 'list', id: null }, RSEQ = 0;
// pages that are not in the topic list but can be opened and linked to
const EXTRA_PAGES = ['rstudio', 'provinces', 'jobs', 'help'];
const knownPage = id => id === 'home' || EXTRA_PAGES.includes(id) || TOPICS.some(t => t.id === id);
// the address bar follows the page, so a refresh keeps your place, Back works and a link can be shared
function setHash(id, replace) {
  const want = !id || id === 'home' ? '' : '#' + encodeURI(id);
  if ((location.hash || '') === want) return;
  try { history[replace ? 'replaceState' : 'pushState'](null, '', want || location.pathname + location.search); } catch (e) { /* some embedded browsers refuse; the page still works */ }
}
function go(id) { if (id === 'reports') ADM = { view: 'list', id: null }; current = id; $('#q').value = ''; render(); window.scrollTo({ top: 0 }); store.set('aia-topic', id); setHash(id); }
addEventListener('popstate', () => {
  if (document.body.classList.contains('is-gated')) return;
  let id = ''; try { id = decodeURI((location.hash || '').slice(1)); } catch (e) { id = ''; }
  if (/access_token=|error_description=/.test(id)) return;     // a sign-in link, not a page
  if (id && typeof BYID !== 'undefined' && BYID[id]) { jump(id); return; }
  current = knownPage(id) ? id : 'home'; if (current === 'rstudio') RS.view = 'home';
  $('#q').value = ''; render(); window.scrollTo({ top: 0 });
});
const linkTo = id => location.origin + location.pathname + '#' + encodeURI(id);
async function hubExtract(body) {
  const { data: { session } } = await SB.auth.getSession();
  const r = await fetch(`${CFG.supabaseUrl}/functions/v1/hub-extract`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${session ? session.access_token : ''}` }, body: JSON.stringify(body) });
  const txt = (await r.text()).trim();
  try { return JSON.parse(txt); } catch { return { error: r.ok ? 'Unexpected reply from the reader' : `The reader returned ${r.status}` }; }
}
const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\.pdf$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'report';
const STATUS = { draft: 'Draft', processing: 'Reading', review: 'Ready to review', published: 'Published', archived: 'Unpublished' };

function renderReportsAdmin(main) {
  if (ADM.view === 'review' && ADM.id) return renderReview(main, ADM.id);
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Admin'), h('h1', {}, 'Research reports'),
    h('p', {}, 'Upload a research report as a PDF. Claude reads every chart and table and turns them into interactive charts, saved as a draft. Check them, then publish to make the report a section of the hub for members.')));
  main.append(outlookPdfPanel());
  const file = h('input', { type: 'file', id: 'hubFile', accept: 'application/pdf' });
  const url = h('input', { type: 'url', id: 'hubUrl', class: 'tsearch', placeholder: 'Or paste a link to the PDF (https://…)' });
  const title = h('input', { id: 'hubTitle', class: 'tsearch', placeholder: 'Title (optional: read from the report)' });
  const series = h('input', { id: 'hubSeries', class: 'tsearch', placeholder: 'Series, e.g. Consumer Behaviour Series (optional)' });
  const date = h('input', { id: 'hubDate', type: 'date', class: 'tsearch', 'aria-label': 'Publication date (optional)' });
  const link = h('input', { id: 'hubLink', type: 'url', class: 'tsearch', placeholder: 'Link to the report in the AIA Canada store (optional)' });
  const lf = langFields(null);
  const prog = h('div', { class: 'prog', role: 'status', 'aria-live': 'polite' });
  const go1 = h('button', { type: 'button', class: 'btn-ask', id: 'hubGo', onclick: async () => {
    const f = file.files[0], u = url.value.trim();
    if (!f && !u) { prog.replaceChildren(h('p', { class: 'gate-err' }, 'Choose a PDF file or paste a link to one.')); return; }
    if (f && f.type && f.type !== 'application/pdf') { prog.replaceChildren(h('p', { class: 'gate-err' }, 'That file is not a PDF.')); return; }
    go1.disabled = true;
    try {
      const base = slugify(title.value || (f ? f.name : u.split('/').pop()));
      const row = { slug: `${base}-${Math.random().toString(36).slice(2, 6)}`, title: title.value.trim(), series: series.value.trim(), source_url: link.value.trim(), status: 'processing', lang: lf.lang.value };
      if (date.value) row.published_on = date.value;
      const { data: rep, error } = await SB.from('hub_reports').insert(row).select('id').single();
      if (error) throw new Error(error.message);
      if (lf.pair.value) { const lr = await linkReport(rep.id, lf.pair.value); if (lr.error) throw new Error(lr.error.message); }
      progress(prog, 'Uploading the report…', 0);
      if (f) {
        const path = `${rep.id}.pdf`;
        const up = await SB.storage.from('hub-reports').upload(path, f, { contentType: 'application/pdf', upsert: true });
        if (up.error) throw new Error(up.error.message);
        await SB.from('hub_reports').update({ file_path: path, file_name: f.name }).eq('id', rep.id);
      } else {
        const r = await hubExtract({ report_id: rep.id, action: 'import_url', url: u });
        if (r.error) throw new Error(r.error);
      }
      await readReport(rep.id, true, prog);
    } catch (e) { prog.replaceChildren(h('p', { class: 'gate-err' }, 'Could not upload: ' + (e.message || e))); }
    go1.disabled = false;
  } }, 'Upload and read');
  main.append(h('section', { class: 'panel' }, h('h2', {}, 'Add a report'),
    h('div', { class: 'formgrid' }, h('label', { class: 'fl' }, h('span', {}, 'Report PDF'), file), h('label', { class: 'fl' }, h('span', {}, 'Or a link'), url),
      h('label', { class: 'fl' }, h('span', {}, 'Title'), title), h('label', { class: 'fl' }, h('span', {}, 'Series'), series),
      h('label', { class: 'fl' }, h('span', {}, 'Publication date'), date), h('label', { class: 'fl' }, h('span', {}, 'Store link'), link),
      h('label', { class: 'fl' }, h('span', {}, 'Language of this PDF'), lf.lang), h('label', { class: 'fl' }, h('span', {}, 'Version in the other language'), lf.pair)),
    h('p', { class: 'gate-muted' }, 'A report in both languages is two uploads: add the English PDF and the French PDF as separate reports, then link them here. People see the version in the language they chose. A report with no linked version appears only on its own language side.'),
    h('p', { class: 'gate-muted' }, 'Reading runs on the server and takes a few minutes for a long report. You can close this page or lock your phone; come back to Research reports to see progress. The PDF stays private: members only ever see the charts.'),
    h('div', {}, go1), prog));
  const box = h('section', { class: 'panel' }, h('h2', {}, 'All reports'), h('p', { class: 'gate-muted' }, 'Loading…'));
  main.append(box);
  listReports(box);
}
function progress(el, msg, frac, extra) {
  el.replaceChildren(h('div', { class: 'bar-out' }, h('div', { class: 'bar-in', style: `width:${Math.round((frac || 0) * 100)}%` })), h('p', { class: 'gate-muted' }, msg), extra || '');
}
async function readReport(id, fresh, prog) {
  progress(prog, fresh ? 'Counting pages\u2026' : 'Starting\u2026', 0);
  const s = await hubExtract({ report_id: id, action: 'run', fresh: !!fresh });
  if (s.error) throw new Error(s.error);
  watchReport(id, prog);
}
// Reading runs on the server. This only shows progress, so the page can be closed or the phone locked.
function watchReport(id, prog) {
  let lastDone = -1, since = Date.now();
  const again = (label) => h('button', { type: 'button', class: 'act', onclick: () => readReport(id, false, prog).catch(e => progress(prog, 'Could not restart: ' + e.message, 0)) }, label);
  const tick = async () => {
    if (!prog.isConnected) return;
    try {
      const [{ data: r }, { count }] = await Promise.all([
        SB.from('hub_reports').select('status,chunks_done,chunks_total,error,sections').eq('id', id).single(),
        SB.from('hub_figures').select('id', { count: 'exact', head: true }).eq('report_id', id)]);
      if (!r) return;
      const frac = r.chunks_total ? r.chunks_done / r.chunks_total : 0;
      if (r.chunks_total && r.chunks_done >= r.chunks_total) {
        const sorted = (r.sections || []).length > 0, sortFailed = (r.error || '').startsWith('Could not sort');
        if (!sorted && !sortFailed && count && Date.now() - since < 5 * 60 * 1000) {
          if (lastDone !== -2) { lastDone = -2; since = Date.now(); }
          progress(prog, `All pages read: ${count} charts found. Sorting them into the report\u2019s sections\u2026`, 1);
          setTimeout(tick, 4000); return;
        }
        progress(prog, sorted ? `Done: ${count || 0} charts in ${r.sections.length} sections. Opening the review\u2026` : `Done: ${count || 0} charts found. Opening the review\u2026`, 1);
        setTimeout(() => { if (prog.isConnected) { ADM = { view: 'review', id }; render(); window.scrollTo({ top: 0 }); } }, 900);
        return;
      }
      if (r.error && r.error.startsWith('Stopped')) { progress(prog, r.error, frac, again('Try again from here')); return; }
      if (r.chunks_done !== lastDone) { lastDone = r.chunks_done; since = Date.now(); }
      if (Date.now() - since > 6 * 60 * 1000) { progress(prog, `No progress for a few minutes (part ${r.chunks_done + 1} of ${r.chunks_total}).`, frac, again('Restart from here')); return; }
      progress(prog, `Reading part ${r.chunks_done + 1} of ${r.chunks_total}\u2026 ${count || 0} chart${count === 1 ? '' : 's'} found so far. You can leave this page; reading carries on.`, frac);
    } catch { /* network blip: keep watching */ }
    setTimeout(tick, 4000);
  };
  tick();
}
// Language of a report and its linked version in the other language (add form and review page)
const linkReport = (id, val) => val && val.startsWith('builtin:') ? SB.rpc('hub_link_builtin', { a: id, key: val.slice(8) }) : SB.rpc('hub_link_reports', { a: id, b: val || null });
function langFields(cur) {
  const lang = h('select', { class: 'sel', 'aria-label': 'Language of this report' }, h('option', { value: 'en', selected: !cur || cur.lang !== 'fr' }, 'English'), h('option', { value: 'fr', selected: !!cur && cur.lang === 'fr' }, 'French'));
  const pair = h('select', { class: 'sel', 'aria-label': 'Version in the other language' });
  let all = [];
  const fill = () => {
    const other = lang.value === 'en' ? 'fr' : 'en', name = other === 'fr' ? 'French' : 'English';
    const opts = all.filter(x => (x.lang || 'en') === other && (!cur || x.id !== cur.id) && (!x.pair_id || (cur && x.pair_id === cur.id)));
    const keep = cur && cur.pair_id && opts.some(x => x.id === cur.pair_id) ? cur.pair_id : '';
    const taken = all.some(x => x.pair_builtin === 'outlook' && (!cur || x.id !== cur.id));
    pair.replaceChildren(h('option', { value: '' }, `None: only available in ${lang.value === 'en' ? 'English' : 'French'}`),
      ...(lang.value === 'fr' && !taken ? [h('option', { value: 'builtin:outlook', selected: !!cur && cur.pair_builtin === 'outlook' }, 'English version: Outlook Study 2025')] : []),
      ...opts.map(x => h('option', { value: x.id, selected: x.id === keep }, `${name} version: ${x.title || x.file_name || '(untitled)'}`)));
  };
  lang.addEventListener('change', fill);
  SB.from('hub_reports').select('id,title,file_name,lang,pair_id,pair_builtin').order('created_at', { ascending: false }).then(({ data }) => { all = data || []; fill(); });
  fill();
  return { lang, pair };
}
async function listReports(box) {
  const [{ data: reps, error }, { data: figs }] = await Promise.all([
    SB.from('hub_reports').select('id,slug,title,file_name,series,published_on,status,chunks_done,chunks_total,error,updated_at,lang,pair_id,pair_builtin').order('created_at', { ascending: false }),
    SB.from('hub_figures').select('report_id,hidden,confidence').limit(10000)]);
  if (error) { box.replaceChildren(h('h2', {}, 'All reports'), h('p', {}, 'Could not load the reports.')); return; }
  const count = {}; for (const f of figs || []) { const c = count[f.report_id] ||= { n: 0, check: 0, hidden: 0 }; c.n++; if (f.hidden) c.hidden++; else if (f.confidence !== 'high') c.check++; }
  if (!reps.length) { box.replaceChildren(h('h2', {}, 'All reports'), h('p', { class: 'gate-muted' }, 'No reports yet. Add one above.')); return; }
  const rows = reps.map(r => {
    const c = count[r.id] || { n: 0, check: 0, hidden: 0 };
    const acts = h('div', { class: 'chips' });
    acts.append(h('button', { type: 'button', class: 'act', onclick: () => { ADM = { view: 'review', id: r.id }; render(); window.scrollTo({ top: 0 }); } }, r.status === 'published' ? 'Edit' : 'Review'));
    let live = null;
    if (r.status === 'processing' && r.chunks_done < r.chunks_total) {
      live = h('div', { class: 'prog' });
      const stale = Date.now() - new Date(r.updated_at).getTime() > 6 * 60 * 1000;
      if ((r.error && r.error.startsWith('Stopped')) || stale)
        acts.append(h('button', { type: 'button', class: 'act', onclick: () => readReport(r.id, false, live).catch(e => progress(live, 'Could not restart: ' + e.message, 0)) }, 'Continue reading'));
      else watchReport(r.id, live);
    }
    const del = h('button', { type: 'button', class: 'act', onclick: async () => {
      if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Confirm delete'; return; }
      del.disabled = true;
      await SB.storage.from('hub-reports').remove([`${r.id}.pdf`]);
      const { error: e } = await SB.from('hub_reports').delete().eq('id', r.id);
      if (e) { toast('Could not delete: ' + e.message); del.disabled = false; return; }
      await refreshHub(); listReports(box);
    } }, 'Delete');
    acts.append(del);
    return h('tr', {}, h('th', { scope: 'row' }, r.title || r.file_name || '(untitled)', h('div', { class: 'gate-muted', style: 'font-size:12px;font-weight:500' }, r.lang === 'fr' ? 'French' : 'English', r.pair_builtin === 'outlook' ? ' · linked to the English Outlook Study 2025' : r.pair_id ? ` · linked to its ${r.lang === 'fr' ? 'English' : 'French'} version` : ' only'), r.error && r.status !== 'processing' ? h('div', { class: 'gate-err', style: 'font-size:12px;font-weight:500' }, r.error) : null, live),
      h('td', {}, h('span', { class: 'badge b-' + r.status }, STATUS[r.status] || r.status), r.status === 'processing' ? ` ${r.chunks_done}/${r.chunks_total}` : ''),
      h('td', {}, `${c.n - c.hidden}`, c.check ? h('span', { class: 'gate-muted' }, ` (${c.check} to check)`) : ''),
      h('td', {}, new Date(r.updated_at).toLocaleDateString('en-CA')), h('td', {}, acts));
  });
  box.replaceChildren(h('h2', {}, 'All reports'), h('div', { class: 'tbl-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Report', 'Status', 'Charts', 'Updated', ''].map(c => h('th', { scope: 'col' }, c)))), h('tbody', {}, rows))));
}
async function refreshHub() { await loadHub(); }

async function renderReview(main, id) {
  const my = RSEQ;
  const [{ data: r }, { data: figs }] = await Promise.all([SB.from('hub_reports').select('*').eq('id', id).single(), SB.from('hub_figures').select('*').eq('report_id', id).order('sort')]);
  if (my !== RSEQ) return;
  if (!r) { ADM = { view: 'list', id: null }; return render(); }
  main.append(h('div', {}, h('button', { type: 'button', class: 'act', onclick: () => { ADM = { view: 'list', id: null }; render(); } }, '← All reports')));
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Review · ' + (STATUS[r.status] || r.status)), h('h1', {}, r.title || r.file_name || 'Untitled report'),
    h('p', {}, 'Check each chart against the page shown. Edit anything that is off, hide charts members don’t need, then publish.')));
  // details
  const f = { title: h('input', { class: 'tsearch', value: r.title }), series: h('input', { class: 'tsearch', value: r.series }), date: h('input', { type: 'date', class: 'tsearch', value: r.published_on || '' }),
    link: h('input', { type: 'url', class: 'tsearch', value: r.source_url }), summary: h('textarea', { class: 'bulk', rows: '3' }, r.summary), kf: h('textarea', { class: 'bulk', rows: '5' }, (r.key_findings || []).join('\n')) };
  const msg = h('p', { class: 'gate-muted', role: 'status' });
  const lf = langFields(r);
  const save = h('button', { type: 'button', class: 'act', onclick: async () => {
    const upd = { lang: lf.lang.value, title: f.title.value.trim(), series: f.series.value.trim(), published_on: f.date.value || null, source_url: f.link.value.trim(), summary: f.summary.value.trim(), key_findings: f.kf.value.split('\n').map(s => s.trim()).filter(Boolean) };
    let { error } = await SB.from('hub_reports').update(upd).eq('id', id);
    const want = lf.pair.value || null;
    const had = r.pair_builtin ? 'builtin:' + r.pair_builtin : (r.pair_id || null);
    if (!error && (want !== had || upd.lang !== r.lang)) { error = (await linkReport(id, want)).error; if (!error) { const bi = want && want.startsWith('builtin:'); r.pair_builtin = bi ? want.slice(8) : null; r.pair_id = bi ? null : want; r.lang = upd.lang; } }
    msg.textContent = error ? 'Could not save: ' + error.message : 'Saved.';
    if (!error) await refreshHub();
  } }, 'Save details');
  main.append(h('section', { class: 'panel' }, h('h2', {}, 'Report details'),
    h('div', { class: 'formgrid' }, h('label', { class: 'fl' }, h('span', {}, 'Title'), f.title), h('label', { class: 'fl' }, h('span', {}, 'Series'), f.series),
      h('label', { class: 'fl' }, h('span', {}, 'Publication date'), f.date), h('label', { class: 'fl' }, h('span', {}, 'Store link'), f.link),
      h('label', { class: 'fl' }, h('span', {}, 'Language of this report'), lf.lang), h('label', { class: 'fl' }, h('span', {}, 'Version in the other language'), lf.pair)),
    h('label', { class: 'fl' }, h('span', {}, 'Summary'), f.summary), h('label', { class: 'fl' }, h('span', {}, 'Key findings (one per line)'), f.kf),
    h('div', { class: 'chips' }, save), msg));
  // publish
  const pending = (figs || []).filter(x => !x.hidden && x.confidence !== 'high').length;
  const pub = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
    if (r.status !== 'published' && pending && pub.dataset.armed !== '1') { pub.dataset.armed = '1'; pub.textContent = `Publish anyway (${pending} not checked)`; return; }
    if (r.status !== 'published' && !(r.title || f.title.value.trim())) { toast('Give the report a title first.'); return; }
    if (r.status !== 'published' && (figs || []).length && !(r.sections || []).length) { toast('Sort the report into sections first (Sections panel below).'); return; }
    const { error } = await SB.from('hub_reports').update({ status: r.status === 'published' ? 'archived' : 'published' }).eq('id', id);
    if (error) { toast('Could not change: ' + error.message); return; }
    await refreshHub(); toast(r.status === 'published' ? 'Unpublished. Members no longer see this report.' : 'Published. Members can see it now.'); render();
  } }, r.status === 'published' ? 'Unpublish' : 'Publish to members');
  const reread = h('button', { type: 'button', class: 'act', onclick: async () => {
    if (reread.dataset.armed !== '1') { reread.dataset.armed = '1'; reread.textContent = 'Confirm: replace all charts'; return; }
    const prog = h('div', { class: 'prog' }); reread.after(prog);
    readReport(id, true, prog).catch(e => progress(prog, 'Stopped: ' + e.message, 0));
  } }, 'Read the PDF again');
  main.append(h('section', { class: 'panel' }, h('h2', {}, 'Publish'),
    h('p', { style: 'margin:0' }, r.status === 'published' ? 'This report is live for members. Unpublish to take it down; your edits are kept.' :
      (figs || []).length && !(r.sections || []).length ? 'Sort the report into sections before publishing: use Sort into sections below.' :
      pending ? `${pending} chart${pending === 1 ? ' has' : 's have'} values read from the chart rather than printed numbers. Check ${pending === 1 ? 'it' : 'them'} against the page (Edit, then Save, or Looks right).` : 'All charts are checked.'),
    h('div', { class: 'chips' }, pub, reread)));
  // sections
  const secs = (Array.isArray(r.sections) ? r.sections : []).map(x => ({ ...x }));
  const secMsg = h('p', { class: 'gate-muted', role: 'status' });
  const secRows = h('div', { class: 'secrows' });
  const drawSecRows = () => secRows.replaceChildren(...secs.map((x, i) => h('div', { class: 'secrow' },
    h('span', { class: 'ref' }, `Section ${i + 1} \u00b7 ${(figs || []).filter(f => f.payload.section === x.key).length} charts`),
    h('input', { class: 'tsearch wide', value: x.name, 'aria-label': `Section ${i + 1} name`, oninput: e => { x.name = e.target.value; } }),
    h('input', { class: 'tsearch wide', value: x.blurb || '', placeholder: 'One line on what this section covers', 'aria-label': `Section ${i + 1} description`, oninput: e => { x.blurb = e.target.value; } }))));
  drawSecRows();
  const sortBtn = h('button', { type: 'button', class: 'act', onclick: async () => {
    if (secs.length && sortBtn.dataset.armed !== '1') { sortBtn.dataset.armed = '1'; sortBtn.textContent = 'Confirm: re-sort all charts'; return; }
    sortBtn.disabled = true; secMsg.textContent = 'Sorting the charts into sections\u2026 (about a minute; you can leave this page)';
    const before = r.updated_at;
    const res = await hubExtract({ report_id: id, action: 'organize' });
    if (res.error) { secMsg.textContent = 'Could not start: ' + res.error; sortBtn.disabled = false; return; }
    for (let k = 0; k < 60; k++) {
      await new Promise(ok => setTimeout(ok, 4000));
      if (!secMsg.isConnected) return;
      const { data } = await SB.from('hub_reports').select('updated_at,error').eq('id', id).single();
      if (data && data.updated_at !== before) { if (data.error && data.error.startsWith('Could not sort')) { secMsg.textContent = data.error; sortBtn.disabled = false; return; }
        if (r.status === 'published') await refreshHub(); toast('Sorted into sections.'); render(); return; }
    }
    secMsg.textContent = 'Still sorting. Come back to this page in a minute.';
  } }, secs.length ? 'Sort into sections again' : 'Sort into sections');
  const saveSecs = h('button', { type: 'button', class: 'act', onclick: async () => {
    const clean = secs.map(x => ({ key: x.key, name: (x.name || '').trim() || 'Untitled section', blurb: (x.blurb || '').trim() }));
    const { error } = await SB.from('hub_reports').update({ sections: clean }).eq('id', id);
    secMsg.textContent = error ? 'Could not save: ' + error.message : 'Section names saved.';
    if (!error) { r.sections = clean; if (r.status === 'published') await refreshHub(); }
  } }, 'Save section names');
  main.append(h('section', { class: 'panel' }, h('h2', {}, 'Sections'),
    h('p', { style: 'margin:0;color:var(--ink-2)' }, secs.length ? 'Members browse the report one section at a time. Rename sections here; to move a chart, use Edit on the chart.' : 'This report is not split into sections yet. Members will see all charts on one page.'),
    secRows, h('div', { class: 'chips' }, secs.length ? saveSecs : null, sortBtn), secMsg));
  // figures, grouped by section
  main.append(h('h2', { class: 'sec-h' }, `Charts (${(figs || []).length})`));
  if (!(figs || []).length) main.append(h('p', { class: 'empty' }, 'No charts were found. If the report has charts, try Read the PDF again.'));
  const keys = new Set(secs.map(x => x.key));
  for (const x of secs) {
    const mine = (figs || []).filter(f => f.payload.section === x.key);
    if (mine.length) main.append(h('h3', { class: 'adm-sec' }, x.name));
    for (const fg of mine) main.append(adminFigure(fg, r));
  }
  const loose = (figs || []).filter(f => !keys.has(f.payload.section));
  if (loose.length && secs.length) main.append(h('h3', { class: 'adm-sec' }, 'Not in a section'));
  for (const fg of loose) main.append(adminFigure(fg, r));
}
function adminFigure(fg, rep) {
  const wrap = h('div', { class: 'admfig' + (fg.hidden ? ' is-hidden' : '') });
  const ds = { ...fg.payload, topic: 'r:' + rep.slug, source: `AIA Canada, ${rep.title || 'research report'}` };
  const set = async (upd, okMsg) => { const { error } = await SB.from('hub_figures').update(upd).eq('id', fg.id); if (error) { toast('Could not save: ' + error.message); return false; } Object.assign(fg, upd); if (okMsg) toast(okMsg); if (rep.status === 'published') await refreshHub(); return true; };
  const draw = () => {
    for (const c of wrap.querySelectorAll('canvas')) { freeChart(c); }
    wrap.className = 'admfig' + (fg.hidden ? ' is-hidden' : '');
    const bar = h('div', { class: 'admbar' }, h('span', { class: 'ref' }, fg.page ? `Page ${fg.page}` : 'Page ?'),
      fg.confidence === 'high' ? h('span', { class: 'badge b-published' }, 'Checked') : h('span', { class: 'badge b-review' }, fg.confidence === 'low' ? 'Estimated values: check' : 'Some values read from the chart: check'),
      fg.hidden ? h('span', { class: 'badge b-archived' }, 'Hidden from members') : null,
      (rep.sections || []).length ? h('span', { class: 'badge' }, ((rep.sections || []).find(x => x.key === fg.payload.section) || { name: 'No section' }).name) : null,
      h('span', { style: 'flex:1' }),
      fg.confidence !== 'high' ? h('button', { type: 'button', class: 'act', onclick: async () => { if (await set({ confidence: 'high' }, 'Marked as checked.')) draw(); } }, 'Looks right') : null,
      h('button', { type: 'button', class: 'act', onclick: () => edit() }, 'Edit'),
      h('button', { type: 'button', class: 'act', onclick: async () => { if (await set({ hidden: !fg.hidden })) draw(); } }, fg.hidden ? 'Show' : 'Hide'),
      (() => { const b = h('button', { type: 'button', class: 'act', onclick: async () => {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Confirm delete'; return; }
        const { error } = await SB.from('hub_figures').delete().eq('id', fg.id); if (error) { toast('Could not delete'); return; }
        wrap.remove(); if (rep.status === 'published') refreshHub();
      } }, 'Delete'); return b; })());
    delete UI[ds.id];
    wrap.replaceChildren(bar, card(ds));
  };
  const edit = () => {
    const p = fg.payload, isPct = p.unit === '%';
    const chartVal = p.chart === 'stacked' ? (p.orient === 'h' ? 'hstacked' : 'stacked') : p.chart === 'line' ? 'line' : (p.orient === 'h' ? 'hbar' : 'bar');
    const title = h('input', { class: 'tsearch wide', value: p.title });
    const tmp = document.createElement('div'); tmp.innerHTML = p.insight || '';
    const insight = h('textarea', { class: 'bulk', rows: '2', placeholder: 'One sentence takeaway (leave empty for an automatic one)' }, tmp.textContent);
    const chart = h('select', { class: 'sel' }, [['bar', 'Bars'], ['hbar', 'Horizontal bars'], ['stacked', 'Stacked bars'], ['hstacked', 'Horizontal stacked (100%)'], ['line', 'Line']].map(([v, t]) => h('option', { value: v, selected: v === chartVal }, t)));
    const units = [['%', 'Per cent'], ['$', 'Dollars'], ['$M', 'Millions of dollars'], ['$B', 'Billions of dollars'], ['', 'Count'], ['index', 'Index or rating']];
    const custom = !units.some(u => u[0] === p.unit);
    const unit = h('select', { class: 'sel' }, [...units, ...(custom ? [[p.unit, p.unit]] : [])].map(([v, t]) => h('option', { value: v, selected: v === p.unit }, t)));
    const fmtCell = v => v == null ? '' : isPct ? +(v * 100).toFixed(2) : v;
    const csv = [['', ...p.series.map(s => s.name)], ...p.cats.map((c, i) => [c, ...p.series.map(s => fmtCell(s.vals[i]))])].map(r => r.map(x => /[,"]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x).join(',')).join('\n');
    const data = h('textarea', { class: 'bulk mono', rows: String(Math.min(16, p.cats.length + 2)) }, csv);
    const note = h('textarea', { class: 'bulk', rows: '2' }, p.note || '');
    const secSel = h('select', { class: 'sel' }, (rep.sections || []).map(x => h('option', { value: x.key, selected: x.key === p.section }, x.name)));
    const err = h('p', { class: 'gate-err', role: 'alert' });
    const saveBtn = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
      const rows = parseCsv(data.value).filter(r => r.some(c => c !== ''));
      if (rows.length < 2 || rows[0].length < 2) { err.textContent = 'The data needs a header row (series names) and at least one row of values.'; return; }
      const names = rows[0].slice(1).map((n, i) => n || `Series ${i + 1}`);
      const pctNow = unit.value === '%';
      const num = s => { const t = String(s).replace(/[$,%\s]/g, ''); if (t === '' || t === '-') return null; const v = Number(t); return isFinite(v) ? (pctNow ? +(v / 100).toFixed(6) : v) : NaN; };
      const cats = rows.slice(1).map(r => r[0]);
      const series = names.map((n, j) => ({ name: n, vals: rows.slice(1).map(r => num(r[j + 1] ?? '')) }));
      if (series.some(s => s.vals.some(v => Number.isNaN(v)))) { err.textContent = 'Some values are not numbers. Use plain numbers like 45 or 1240.'; return; }
      const cv = chart.value;
      const np = { ...p, title: title.value.trim() || p.title, unit: unit.value, cats, series, note: note.value.trim(), ...((rep.sections || []).length ? { section: secSel.value } : {}),
        chart: cv === 'line' ? 'line' : cv.includes('stacked') ? 'stacked' : 'bar' };
      if (cv === 'hbar' || cv === 'hstacked') np.orient = 'h'; else delete np.orient;
      const ins = insight.value.trim(); if (ins) np.insight = esc(ins); else delete np.insight;
      if (await set({ payload: np, confidence: 'high' }, 'Saved.')) { Object.assign(ds, np); draw(); }
    } }, 'Save');
    wrap.replaceChildren(h('div', { class: 'panel editor' }, h('h2', {}, 'Edit chart' + (fg.page ? ` (page ${fg.page})` : '')),
      h('label', { class: 'fl' }, h('span', {}, 'Title'), title), h('label', { class: 'fl' }, h('span', {}, 'Takeaway'), insight),
      h('div', { class: 'chips' }, h('label', { class: 'fl' }, h('span', {}, 'Chart type'), chart), h('label', { class: 'fl' }, h('span', {}, 'Unit'), unit),
        (rep.sections || []).length ? h('label', { class: 'fl' }, h('span', {}, 'Section'), secSel) : null),
      h('label', { class: 'fl' }, h('span', {}, 'Data (first row: series names; first column: categories)' + (isPct ? '. Per cent values as numbers, e.g. 45 for 45%.' : '')), data),
      h('label', { class: 'fl' }, h('span', {}, 'Notes (question, base, footnotes)'), note), err,
      h('div', { class: 'chips' }, saveBtn, h('button', { type: 'button', class: 'act', onclick: draw }, 'Cancel'))));
  };
  draw();
  return wrap;
}
function parseCsv(txt) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"' && txt[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',' || c === '\t') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  row.push(cell.trim()); rows.push(row);
  return rows;
}

/* Survey answer scales (agree / neutral / disagree, likely / unlikely...) get meaning-based colours: blue = positive, grey = neutral, red = negative. */
const NEG = /disagree|unlikely|not likely|dissatisf|negative|^no\b|poor|worse|less likely|not at all/i, NEU = /neutral|neither|unsure|not sure|don.?t know|no opinion|undecided|somewhat likely or|^other$/i,
  POS = /agree|likely|satisf|positive|^yes\b|good|better|more likely|excellent/i, STRONG = /strongly|very|completely|extremely|definitely/i;
function scaleColor(n) {
  if (NEG.test(n)) return STRONG.test(n) ? '#b3123a' : '--s2';
  if (NEU.test(n)) return '--muted-bar';
  if (POS.test(n)) return STRONG.test(n) ? '#104281' : /somewhat|slightly|fairly/i.test(n) ? '#86b6ef' : '--s1';
  return null;
}
function scaleOf(names) { return names.filter(n => NEG.test(n)).length >= 1 && names.filter(n => scaleColor(n)).length >= 2; }

/* ---------- responsive navigation: left rail on desktop, slide-in menu on tablet and phone ---------- */
const NAV_MQ = matchMedia('(max-width: 1099px)');
function openNav() {
  document.body.classList.add('nav-open'); $('#navScrim').hidden = false;
  $('#menuBtn').setAttribute('aria-expanded', 'true');
  $('#q2').value = $('#q').value;
  setTimeout(() => { const cur = $('#rail [aria-current="true"]'); (cur || $('#navClose')).focus(); }, 60);
}
function closeNav(focusBtn) {
  if (!document.body.classList.contains('nav-open')) return;
  document.body.classList.remove('nav-open'); $('#navScrim').hidden = true;
  $('#menuBtn').setAttribute('aria-expanded', 'false');
  if (focusBtn) $('#menuBtn').focus();
}
$('#menuBtn').addEventListener('click', () => document.body.classList.contains('nav-open') ? closeNav(true) : openNav());
$('#navClose').addEventListener('click', () => closeNav(true));
$('#navScrim').addEventListener('click', () => closeNav(true));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) closeNav(true); });
NAV_MQ.addEventListener('change', () => { if (!NAV_MQ.matches) closeNav(); });
let q2t;
$('#q2').addEventListener('input', () => { $('#q').value = $('#q2').value; clearTimeout(q2t); q2t = setTimeout(render, 250); });
$('#q2').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); closeNav(); render(); window.scrollTo({ top: 0 }); } });
$('#q').addEventListener('input', () => { $('#q2').value = $('#q').value; });
// Search opens from an icon in the top bar: the box drops down under the bar, and closes again when left empty.
(function searchToggle() {
  const mast = $('.mast'), q = $('#q'), before = $('#who');
  if (!mast || !q || !before) return;
  const btn = h('button', { type: 'button', class: 'icon-btn', id: 'searchBtn', 'aria-label': 'Search', 'aria-expanded': 'false', 'aria-controls': 'q',
    html: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' });
  before.parentNode.insertBefore(btn, before);
  const set = open => { mast.classList.toggle('search-open', open); btn.setAttribute('aria-expanded', String(open)); if (open) setTimeout(() => q.focus(), 30); };
  const clear = () => { if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); } };
  btn.addEventListener('click', () => { const open = !mast.classList.contains('search-open'); if (!open) clear(); set(open); });
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { clear(); set(false); btn.focus(); } });
  q.addEventListener('blur', () => setTimeout(() => { if (!q.value && document.activeElement !== btn) set(false); }, 150));
})();

/* ---------- profile menu (header): email, admin tools for admins, sign out ---------- */
function renderProfile() {
  const email = $('#whoEmail').textContent || '';
  const name = email.split('@')[0].split(/[._-]+/).filter(Boolean);
  $('#avatar').textContent = ((name[0] || '?')[0] + (name[1] ? name[1][0] : '')).toUpperCase();
  $('#pmEmail').textContent = email;
  $('#pmRole').textContent = ({ super_admin: 'Super Admin', admin: 'Admin', member: 'Member', affiliate: 'Affiliate', advertiser: 'Advertiser', buyer: 'Report buyer' })[ACCESS && ACCESS.role] || (IS_ADMIN ? 'Admin' : 'Member');
  $('#pmRole').title = typeof HUB_VERSION !== 'undefined' ? 'Version ' + HUB_VERSION : '';
  const adm = $('#pmAdmin');
  const acct = [];
  // Ask the data lives in the account menu (the top-bar button stays in the page, hidden, as the on/off flag)
  if (SAMPLE) acct.push(h('button', { type: 'button', class: 'pm-item pm-ask', role: 'menuitem', onclick: () => { closeProfile(); closeNav(); openDrawer(); } }, 'Ask the data'));
  if (rsOn()) { if (!RS.clips && !RS.loading) rsLoad();
    acct.push(h('button', { type: 'button', class: 'pm-item pm-rs', role: 'menuitem', 'aria-current': String(current === 'rstudio'), onclick: () => { closeProfile(); closeNav(); RS.view = 'home'; go('rstudio'); } },
      h('span', {}, 'Report Studio'), RS.clips && RS.clips.length ? h('span', { class: 'count', 'data-noi18n': '' }, String(RS.clips.length)) : null)); }
  if (ACCESS && ACCESS.receipts) acct.push(h('button', { type: 'button', class: 'pm-item', role: 'menuitem', onclick: () => { closeProfile(); openPortal(); } }, 'Receipts'));
  if (!fullAccess()) acct.push(h('button', { type: 'button', class: 'pm-item', role: 'menuitem', onclick: () => { closeProfile(); closeNav(); go('home'); setTimeout(() => { const st = $('#store'); if (st) st.scrollIntoView({ behavior: 'smooth' }); }, 80); } }, 'Get more reports'));
  adm.replaceChildren(...acct, ...(IS_ADMIN ? [h('div', { class: 'pm-label pm-sec' }, 'Admin'),
    ...TOPICS.filter(t => t.group === 'admin').map(t => h('button', { type: 'button', class: 'pm-item', role: 'menuitem', 'aria-current': String(current === t.id),
      onclick: () => { closeProfile(); closeNav(); go(t.id); } }, t.name))] : []));
}
function openProfile() { renderProfile(); $('#profileMenu').hidden = false; $('#profileBtn').setAttribute('aria-expanded', 'true'); closeNav(); setTimeout(() => { const f = $('#profileMenu .pm-item'); if (f) f.focus(); }, 30); }
function closeProfile(focus) { if ($('#profileMenu').hidden) return; $('#profileMenu').hidden = true; $('#profileBtn').setAttribute('aria-expanded', 'false'); if (focus) $('#profileBtn').focus(); }
$('#profileBtn').addEventListener('click', e => { e.stopPropagation(); $('#profileMenu').hidden ? openProfile() : closeProfile(); });
document.addEventListener('click', e => { if (!$('#profileMenu').hidden && !e.target.closest('#who')) closeProfile(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#profileMenu').hidden) closeProfile(true); });
$('#signOut').addEventListener('click', () => closeProfile());

/* ---------- lazy charts: on every scroll, draw charts near the screen and free ones far away ---------- */
const LAZY = new Map();   // chart box -> draw function
let lazyRaf = 0;
function lazyChart(el, fn) { LAZY.set(el, fn); scheduleLazy(); }
function scheduleLazy() { if (!lazyRaf) lazyRaf = requestAnimationFrame(runLazy); }
function runLazy() {
  lazyRaf = 0;
  const H = innerHeight;
  for (const [el, fn] of LAZY) {
    const cv = el.querySelector('canvas');
    if (!cv) { LAZY.delete(el); continue; }
    if (!el.isConnected) { if (el.dataset.seen) LAZY.delete(el); continue; } // not on the page yet, or removed
    el.dataset.seen = '1';
    const r = el.getBoundingClientRect();
    if (!r.width) continue; // hidden
    const ch = CHARTS.get(cv);
    if (!ch && r.bottom > -1000 && r.top < H + 1000) { try { fn(); } catch (e) { hubLog('draw-error', el, { message: String(e && e.message || e) }); } }
    else if (ch && (r.bottom < -4000 || r.top > H + 4000)) freeChart(cv);
  }
}
addEventListener('scroll', scheduleLazy, { passive: true });
addEventListener('resize', scheduleLazy);
// watchdog: a chart on screen that is still not drawn after a moment is redrawn, and the problem is logged
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  const H = innerHeight;
  for (const [el, fn] of LAZY) {
    if (!el.isConnected) continue;
    const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > H) continue;
    const cv = el.querySelector('canvas'); if (!cv) continue;
    const ch = CHARTS.get(cv);
    const blank = !ch || !cv.width || !cv.height;
    if (!blank) { delete el.dataset.blankSince; continue; }
    const now = Date.now();
    if (!el.dataset.blankSince) { el.dataset.blankSince = String(now); continue; }
    if (now - Number(el.dataset.blankSince) < 1500) continue;
    hubLog('blank-chart', el, { hadChart: !!ch, canvasW: cv.width, canvasH: cv.height, boxW: Math.round(r.width), boxH: Math.round(r.height), live: CHARTS.size });
    delete el.dataset.blankSince;
    if (ch) freeChart(cv);
    try { fn(); } catch (e) { hubLog('draw-error', el, { message: String(e && e.message || e) }); }
  }
}, 1000);
const HUB_LOGGED = new Set();
function hubLog(event, el, details) {
  try {
    const card = el && el.closest && el.closest('article.card');
    const figure = card ? card.id.replace(/^fig-/, '') : '';
    const key = event + '|' + figure + '|' + current;
    if (HUB_LOGGED.has(key) || HUB_LOGGED.size > 40) return; HUB_LOGGED.add(key);
    console.warn('[Research Hub]', event, figure, details);
    SB.from('hub_client_log').insert({ version: typeof HUB_VERSION !== 'undefined' ? HUB_VERSION : '', page: current, figure, event,
      details: { ...details, ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight } }).then(() => {}, () => {});
  } catch { /* never break the page for logging */ }
}
// iPhone Safari can wipe chart drawings when the tab goes to the background; redraw when the page is shown again
function redrawCharts() {
  for (const [cv, ch] of CHARTS) { if (!cv.isConnected) continue; try { ch.resize(); ch.update('none'); } catch { /* ignore */ } }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(redrawCharts, 150); });
window.addEventListener('pageshow', () => setTimeout(redrawCharts, 150));
window.addEventListener('focus', () => setTimeout(redrawCharts, 150));

/* ---------- chart memory (iPhone Safari caps total canvas memory per page and frees it late) ---------- */
const MAX_LIVE_CHARTS = 10;
// Remove a chart and hand its drawing memory back straight away (setting the size to 0 frees it on iOS).
function freeChart(c) {
  const ch = CHARTS.get(c);
  if (ch) { try { ch.destroy(); } catch { /* already gone */ } CHARTS.delete(c); }
  try { c.width = 0; c.height = 0; } catch { /* ignore */ }
}
// Called before every chart is drawn: keeps at most MAX_LIVE_CHARTS alive (freeing the ones furthest from the screen),
// and if the browser still refuses to give a drawing surface, shows a note instead of a blank box.
function ensureCanvas(cv) {
  const off = c => { const r = c.getBoundingClientRect(); return r.bottom < -300 || r.top > innerHeight + 300 || !c.isConnected; };
  if (CHARTS.size >= MAX_LIVE_CHARTS) {
    const far = [...CHARTS.keys()].filter(c => c !== cv && off(c))
      .sort((a, b) => Math.abs(b.getBoundingClientRect().top) - Math.abs(a.getBoundingClientRect().top));
    for (const c of far.slice(0, CHARTS.size - MAX_LIVE_CHARTS + 1)) freeChart(c);
  }
  let ctx = null; try { ctx = cv.getContext('2d'); } catch { /* none */ }
  if (!ctx) { for (const c of [...CHARTS.keys()]) if (c !== cv && off(c)) freeChart(c); try { ctx = cv.getContext('2d'); } catch { /* none */ } }
  if (ctx) { const f = cv.closest('.cv')?.querySelector('.cv-fail'); if (f) f.remove(); return true; }
  const box = cv.closest('.cv');
  hubLog('no-canvas-memory', box || cv, { live: CHARTS.size });
  if (box && !box.querySelector('.cv-fail')) box.append(h('p', { class: 'cv-fail' }, 'This chart could not be drawn on this device right now. Tap Table to see the numbers, or reload the page.'));
  return false;
}

// Back to top: a floating button that appears once the page has been scrolled, on every page and screen size
(() => {
  const b = h('button', { type: 'button', class: 'to-top', hidden: true, 'aria-label': 'Back to top', title: 'Back to top',
    onclick: () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) },
    h('span', { 'aria-hidden': 'true' }, '\u2191'), h('span', { class: 'to-top-t' }, 'Top'));
  document.body.append(b);
  const sync = () => { b.hidden = scrollY < 700; };
  addEventListener('scroll', sync, { passive: true }); sync();
})();
