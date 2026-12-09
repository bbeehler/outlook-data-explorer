/* ---------- Report Studio: collect charts from anywhere in the hub, then build your own report from them ----------
   A "clip" is a frozen copy of a chart as it looked when it was added (so a saved report does not change when the data updates).
   Clips live in hub_studio_clips, reports in hub_studio_reports; both are private to the signed-in person.
   A report is a cover (title, subtitle) plus pages. Each page has a layout, a heading, and chart slots and/or text.
   PDF and PowerPoint export come next and will carry AIA Canada's fixed source lines and distribution terms. */
const RS = { clips: null, reports: null, cur: null, loading: null, forEmail: '', saveT: 0, state: '' };
const RS_LAYOUTS = [['chart', 'One chart'], ['two', 'Two charts'], ['chart-text', 'Chart with text'], ['table', 'One table'], ['text', 'Text only'], ['divider', 'Section divider']];
const RS_SLOTS = { chart: 1, two: 2, 'chart-text': 1, table: 1, text: 0, divider: 0 };
const RS_TABLE_ROWS = 200;                                  // most rows kept when a table is collected
const rsKind = snap => snap && snap.kind === 'table' ? 'table' : 'chart';
const rsWants = layout => layout === 'table' ? 'table' : 'chart';   // a table page holds one table and nothing else
const RS_ICON = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const rsEmail = () => ($('#whoEmail') && $('#whoEmail').textContent || '').trim();
const rsOn = () => typeof SB !== 'undefined' && !!SB && !!rsEmail();
const rsId = () => Math.random().toString(36).slice(2, 10);
// what the card is showing right now: a table (Table view, or a figure that is only ever a table), a chart, or something that cannot be collected
const rsShows = ds => !ds || ['cards', 'defs'].includes(ds.kind) ? null : (st(ds).view === 'table' || ['rank', 'table'].includes(ds.kind)) ? 'table' : ds.chart === 'combo' ? null : 'chart';

// the chart exactly as the person is looking at it (their chosen option and series), frozen
function rsSnap(ds) {
  const R = resolve(ds), s = st(ds);
  const opt = ds.kind === 'cube' && ds.cube && ds.cube.dims ? (s.opt[ds.cube.dims[0]] || '') : '';
  return { fid: ds.id, src: sourceOf(ds), title: ds.title + (opt ? ' · ' + opt : ''), ref: ds.ref || '', unit: ds.unit || '', chart: ds.chart || 'bar', orient: ds.orient || '',
    source: ds.source || '', note: ds.note || '', cats: R.cats, series: R.series.map(x => ({ name: x.name, vals: x.vals, color: x.color, ...(x.colors ? { colors: x.colors } : {}) })),
    lang: LANG, at: (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date()) };   // the viewer's own date
}

// the table exactly as shown (filter, sort and number formats applied), frozen
function rsTableSnap(ds) {
  const s = st(ds), t = tableOf(ds), u = ds.kind === 'table' ? 'per vehicle per year' : ds.unit;
  let rr = t.rows.slice();
  if (s.tq) rr = rr.filter(r => String(r[0]).toLowerCase().includes(s.tq.toLowerCase()));
  if (s.tsort) { const [ci, dir] = s.tsort; rr.sort((a, b) => { const x = a[ci], y = b[ci]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; }); }
  const total = rr.length; rr = rr.slice(0, RS_TABLE_ROWS);
  const opt = ds.kind === 'cube' && ds.cube && ds.cube.dims ? (s.opt[ds.cube.dims[0]] || '') : ds.kind === 'rank' ? String(s.rankYear || '') : '';
  return { kind: 'table', fid: ds.id, src: sourceOf(ds), title: ds.title + (opt ? ' \u00b7 ' + opt : ''), ref: ds.ref || '', unit: ds.unit || '', source: ds.source || '', note: ds.note || '',
    head: t.head.map(c => c == null ? '' : String(c)), rows: rr.map(r => r.map((v, i) => i === 0 || typeof v !== 'number' ? (v == null ? '' : String(v)) : fmt(v, u, 'full'))),
    num: (rr[0] || []).map((v, i) => i > 0 && typeof v === 'number'), total, lang: LANG, at: (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date()) };
}

function rsLoad(force) {
  if (!rsOn()) return Promise.resolve(false);
  if (RS.forEmail !== rsEmail()) { RS.clips = RS.reports = RS.cur = null; RS.loading = null; RS.forEmail = rsEmail(); }
  if (RS.loading && !force) return RS.loading;
  RS.loading = Promise.all([
    SB.from('hub_studio_clips').select('id,snap,created_at').order('created_at', { ascending: false }),
    SB.from('hub_studio_reports').select('id,title,subtitle,pages,updated_at').order('updated_at', { ascending: false }),
  ]).then(([c, r]) => {
    RS.clips = c.error ? [] : c.data; RS.reports = r.error ? [] : r.data; RS.failed = !!(c.error || r.error);
    if (!RS.cur || !RS.reports.some(x => x.id === RS.cur)) RS.cur = (RS.reports.find(x => x.id === store.get('aia-rs-report')) || RS.reports[0] || {}).id || null;
    try { renderProfile(); } catch (e) { /* menu not ready yet */ }
    return true;
  });
  return RS.loading;
}

// "Add to Report Studio" on every chart card
function clipButton(acts, ds) {
  const kind = rsOn() ? rsShows(ds) : null;
  if (!kind) return;
  const isT = kind === 'table';
  const b = h('button', { type: 'button', class: 'act rs-add', html: RS_ICON + '<span>' + tr(isT ? 'Add table to Report Studio' : 'Add to Report Studio') + '</span>', title: tr(isT ? 'Saves this table, as shown, to your Report Studio' : 'Saves this chart, as shown, to your Report Studio'), onclick: async () => {
    b.disabled = true;
    await rsLoad();
    const res = await SB.from('hub_studio_clips').insert({ snap: isT ? rsTableSnap(ds) : rsSnap(ds) }).select('id,snap,created_at').single();
    b.disabled = false;
    if (res.error) return toast(/limit of 50/.test(res.error.message || '') ? 'Your Report Studio is full (50 charts). Remove some to add more.' : 'The chart could not be added. Try again.');
    RS.clips.unshift(res.data); renderProfile(); usageTrack('builder_add', ds.id);
    toast(isT ? 'Table added to Report Studio. Open it from your account menu.' : 'Added to Report Studio. Open it from your account menu.');
  } });
  acts.append(b);
}

/* ----- saving ----- */
const rsReport = () => (RS.reports || []).find(r => r.id === RS.cur) || null;
const rsClock = iso => new Date(iso || Date.now()).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
function rsStatus(s, at) { RS.state = s; RS.savedAt = at || RS.savedAt; const el = $('#rsState'); if (el) el.textContent = tr(s) + (s === 'All changes saved' && RS.savedAt ? ' \u00b7 ' + rsClock(RS.savedAt) : ''); }
function rsDirty() {
  RS.dirty = RS.cur;                       // the report that has unsaved changes
  rsStatus('Saving\u2026'); clearTimeout(RS.saveT);
  RS.saveT = setTimeout(rsSave, 900);
}
// Saves the report that was being edited (even if another one has been opened since). Returns true when the database confirmed it.
async function rsSave() {
  clearTimeout(RS.saveT);
  const id = RS.dirty || RS.cur, r = (RS.reports || []).find(x => x.id === id); if (!r) return false;
  r.updated_at = new Date().toISOString();
  const res = await SB.from('hub_studio_reports').update({ title: (r.title || '').slice(0, 200), subtitle: (r.subtitle || '').slice(0, 300), pages: r.pages, updated_at: r.updated_at }).eq('id', r.id).select('id');
  const ok = !res.error && Array.isArray(res.data) && res.data.length === 1;
  if (ok && RS.dirty === id) RS.dirty = null;
  rsStatus(ok ? 'All changes saved' : 'Not saved. Check your connection.', ok ? r.updated_at : null);
  const meta = document.querySelector(`[data-rs-meta="${id}"]`); if (meta && ok) meta.textContent = rsMeta(r);
  return ok;
}
const rsMeta = r => `${(r.pages || []).length} ${tr((r.pages || []).length === 1 ? 'page' : 'pages')} \u00b7 ${tr('saved')} ${new Date(r.updated_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}, ${rsClock(r.updated_at)}`;
addEventListener('beforeunload', () => { if (RS.state === 'Saving…') rsSave(); });

async function rsNewReport(firstPage) {
  const res = await SB.from('hub_studio_reports').insert({ title: tr('Untitled report'), pages: firstPage ? [firstPage] : [] }).select('id,title,subtitle,pages,updated_at').single();
  if (res.error) { toast(/limit of 20 /.test(res.error.message || '') ? 'You have 20 reports, the most allowed. Delete one to add another.' : 'The report could not be created. Try again.'); return null; }
  RS.reports.unshift(res.data); RS.cur = res.data.id; store.set('aia-rs-report', RS.cur);
  return res.data;
}
const rsPage = (layout, clip) => ({ id: rsId(), layout, heading: '', text: '', items: clip ? [{ snap: clip.snap, caption: '' }] : [] });

/* ----- drawing a frozen chart ----- */
function rsChart(snap) {
  const n = (snap.cats || []).length;
  const cls = snap.orient === 'h' ? (n > 16 ? 'cv xtall' : n > 8 ? 'cv tall' : 'cv') : 'cv';
  const cv = h('div', { class: cls }, h('canvas', { role: 'img', 'aria-label': snap.title }));
  const R = { cats: snap.cats || [], series: (snap.series || []).map(x => ({ ...x })), all: (snap.series || []).map(x => x.name) };
  lazyChart(cv, () => drawChart(cv.firstChild, snap, R));
  const lg = R.series.length > 1 ? h('div', { class: 'legend rs-legend', 'data-noi18n': '' }, R.series.map(x => h('span', { class: 'lg' }, h('i', { style: `background:${colorOf(x.color)}` }), h('span', {}, x.name)))) : null;
  return h('figure', { class: 'rs-fig' },
    h('figcaption', { class: 'rs-fig-h', 'data-noi18n': '' }, snap.ref ? h('span', { class: 'ref' }, snap.ref) : null, h('b', {}, snap.title)),
    lg, cv,
    // source line: fixed, comes with the chart and cannot be edited
    h('p', { class: 'src rs-src' }, h('span', {}, 'Source: '), h('span', { 'data-noi18n': '' }, snap.source + '.' + (snap.note ? ' ' + snap.note : '')), h('span', {}, ' '), h('span', {}, 'As of'), h('span', { 'data-noi18n': '' }, ' ' + snap.at + '.')));
}

function rsTable(snap) {
  const more = (snap.total || snap.rows.length) - snap.rows.length;
  return h('figure', { class: 'rs-fig rs-tablefig' },
    h('figcaption', { class: 'rs-fig-h', 'data-noi18n': '' }, snap.ref ? h('span', { class: 'ref' }, snap.ref) : null, h('b', {}, snap.title)),
    h('div', { class: 'tbl-wrap', 'data-noi18n': '', tabindex: '0', role: 'region', 'aria-label': snap.title }, h('table', {},
      h('thead', {}, h('tr', {}, snap.head.map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, snap.rows.map(r => h('tr', {}, r.map((v, i) => h(i === 0 ? 'th' : 'td', i === 0 ? { scope: 'row', style: 'font-weight:500' } : {}, v))))))),
    more > 0 ? h('p', { class: 'src rs-src' }, h('span', {}, 'First'), h('span', { 'data-noi18n': '' }, ` ${snap.rows.length} / ${snap.total} `), h('span', {}, 'rows kept.')) : null,
    h('p', { class: 'src rs-src' }, h('span', {}, 'Source: '), h('span', { 'data-noi18n': '' }, snap.source + '.' + (snap.note ? ' ' + snap.note : '')), h('span', {}, ' '), h('span', {}, 'As of'), h('span', { 'data-noi18n': '' }, ' ' + snap.at + '.')));
}
const rsFigure = snap => rsKind(snap) === 'table' ? rsTable(snap) : rsChart(snap);

/* ----- the screens -----
   Two screens, so there is only ever one job in front of the person:
   "home"  lists their reports and everything they have collected;
   "edit"  is one report: a toolbar (back, save, download), its pages down the middle, and their collection beside it to add from. */
const RS_TILE = {   // small pictures of each page layout
  chart: '<rect x="3" y="4" width="34" height="20"/>', two: '<rect x="3" y="4" width="16" height="20"/><rect x="21" y="4" width="16" height="20"/>',
  'chart-text': '<rect x="3" y="4" width="20" height="20"/><path d="M26 7h11M26 12h11M26 17h8"/>', table: '<rect x="3" y="4" width="34" height="20"/><path d="M3 10h34M3 16h34M15 4v20M26 4v20"/>',
  text: '<path d="M4 7h32M4 12h32M4 17h32M4 22h20"/>', divider: '<rect x="3" y="4" width="34" height="20" class="fill"/><path d="M8 14h16" class="inv"/>' };
const rsTileIcon = k => `<svg viewBox="0 0 40 28" aria-hidden="true">${RS_TILE[k]}</svg>`;
const rsOpenReport = async id => { if (RS.state === 'Saving…') await rsSave(); RS.cur = id; store.set('aia-rs-report', id); RS.view = 'edit'; RS.state = ''; RS.savedAt = null; render(); window.scrollTo({ top: 0 }); };
const rsGoHome = async () => { if (RS.state === 'Saving…') await rsSave(); RS.view = 'home'; render(); window.scrollTo({ top: 0 }); };
async function rsDuplicate(rep) {
  if (RS.state === 'Saving…') await rsSave();
  const res = await SB.from('hub_studio_reports').insert({ title: ((rep.title || tr('Untitled report')) + ' (' + tr('copy') + ')').slice(0, 200), subtitle: rep.subtitle || '', pages: rep.pages }).select('id,title,subtitle,pages,updated_at').single();
  if (res.error) return toast(/limit of 20 /.test(res.error.message || '') ? 'You have 20 reports, the most allowed. Delete one to add another.' : 'The report could not be copied. Try again.');
  RS.reports.unshift(res.data); render(); toast('Copy made.');
}
async function rsDelete(rep) {
  if (!confirm('Delete this report? This cannot be undone. Your collected charts are kept.')) return;
  if (RS.dirty === rep.id) { clearTimeout(RS.saveT); RS.dirty = null; }
  const res = await SB.from('hub_studio_reports').delete().eq('id', rep.id);
  if (res.error) return toast('The report could not be deleted. Try again.');
  RS.reports = RS.reports.filter(x => x.id !== rep.id); if (RS.cur === rep.id) RS.cur = null; RS.view = 'home'; RS.state = ''; render();
}
async function rsRemoveClip(c) {
  if (!confirm('Remove this from your collection? Reports that already use it keep their copy.')) return;
  const res = await SB.from('hub_studio_clips').delete().eq('id', c.id);
  if (res.error) return toast('It could not be removed. Try again.');
  RS.clips = RS.clips.filter(x => x.id !== c.id); renderProfile(); render();
}

function renderRStudio(main) {
  if (!rsOn()) { main.append(h('div', { class: 'topic-head' }, h('h1', {}, 'Report Studio'), h('p', { class: 'gate-muted' }, 'Sign in to use Report Studio.'))); return; }
  if (!RS.clips || RS.forEmail !== rsEmail()) {
    main.append(h('div', { class: 'topic-head' }, h('h1', {}, 'Report Studio'), h('p', { class: 'gate-muted', role: 'status' }, 'Loading your Report Studio…')));
    rsLoad().then(() => { if (current === 'rstudio') render(); });
    return;
  }
  const rep = RS.view === 'edit' ? rsReport() : null;
  if (rep) rsEditScreen(main, rep); else { RS.view = 'home'; rsHomeScreen(main); }
}

/* ----- home: my reports, and what I have collected ----- */
function rsHomeScreen(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Your account'), h('h1', {}, 'Report Studio'),
    h('p', {}, 'Build your own report from the hub’s charts and tables, then download it as a PDF or PowerPoint.')));
  if (RS.failed) main.append(h('p', { class: 'gate-muted', role: 'alert' }, 'Your Report Studio could not be loaded. Check your connection and reload the page.'));
  const step = (n, t, d) => h('li', {}, h('span', { class: 'rs-step-n', 'aria-hidden': 'true' }, n), h('div', {}, h('b', {}, t), h('span', {}, d)));
  // the three steps: always on wide screens; on a phone only until the person has a report, so their reports come first
  if (!(RS.reports.length && innerWidth < 700)) main.append(h('ol', { class: 'rs-steps' },
    step('1', 'Collect', 'Under any chart or table in the hub, choose Add to Report Studio.'),
    step('2', 'Build', 'Start a report and place what you collected on pages, with your own headings and notes.'),
    step('3', 'Download', 'Save the finished report as a PDF or a PowerPoint.')));

  // my reports
  const newBtn = h('button', { type: 'button', class: 'btn-ask', id: 'rsNew', onclick: async () => { const r = await rsNewReport(); if (!r) return; await rsOpenReport(r.id); const f = $('#rsTitle'); if (f) { f.focus(); f.select(); } } }, 'New report');
  const reps = h('section', { class: 'rs-sec', 'aria-labelledby': 'rsRepsH' },
    h('div', { class: 'rs-sec-h' }, h('h2', { id: 'rsRepsH' }, 'My reports ', h('span', { class: 'count', 'data-noi18n': '' }, RS.reports.length + ' / 20')), newBtn));
  if (!RS.reports.length) reps.append(h('div', { class: 'panel rs-none' }, h('p', {}, 'You have no reports yet.'), h('p', { class: 'gate-muted' }, RS.clips.length ? 'Choose New report to start building with the charts you have collected.' : 'Collect a chart or two first, then choose New report.')));
  else reps.append(h('ul', { class: 'rs-cards' }, RS.reports.map(r => h('li', { class: 'panel rs-card' },
    h('button', { type: 'button', class: 'rs-card-main', onclick: () => rsOpenReport(r.id) },
      h('b', { 'data-noi18n': '' }, r.title || tr('Untitled report')), h('span', { 'data-noi18n': '' }, rsMeta(r))),
    h('div', { class: 'chips' },
      h('button', { type: 'button', class: 'act rs-primary', 'aria-label': tr('Open') + ': ' + (r.title || tr('Untitled report')), onclick: () => rsOpenReport(r.id) }, 'Open'),
      h('button', { type: 'button', class: 'act', onclick: () => rsDuplicate(r) }, 'Duplicate'),
      h('button', { type: 'button', class: 'act', onclick: () => rsDelete(r) }, 'Delete'))))));
  main.append(reps);

  // my collection
  const col = h('section', { class: 'rs-sec', 'aria-labelledby': 'rsClipsH' },
    h('div', { class: 'rs-sec-h' }, h('h2', { id: 'rsClipsH' }, 'My collection ', h('span', { class: 'count', 'data-noi18n': '' }, RS.clips.length + ' / 50'))));
  if (!RS.clips.length) col.append(h('div', { class: 'panel rs-none' }, h('p', {}, 'Nothing collected yet.'), h('p', { class: 'gate-muted' }, 'Open any report or Economic indicators and choose Add to Report Studio under a chart. Switch a chart to Table first to collect it as a table.')));
  else {
    col.append(h('p', { class: 'gate-muted' }, 'Charts and tables you have collected. Each is kept as it looked on the day you added it. Open a report to place them on pages.'));
    col.append(h('ul', { class: 'rs-cards' }, RS.clips.map(c => h('li', { class: 'panel rs-card rs-clipcard' },
      h('div', { class: 'rs-clip-t' }, h('span', { class: 'rs-kind' }, rsKind(c.snap) === 'table' ? 'Table' : 'Chart'), h('b', { 'data-noi18n': '' }, c.snap.title), h('span', { 'data-noi18n': '' }, [c.snap.ref, c.snap.at].filter(Boolean).join(' · '))),
      h('div', { class: 'chips' }, h('button', { type: 'button', class: 'act', 'aria-label': tr('Remove') + ': ' + c.snap.title, onclick: () => rsRemoveClip(c) }, 'Remove'))))));
  }
  main.append(col);
}

/* ----- edit: one report ----- */
function rsEditScreen(main, rep) {
  const scrollTo = id => requestAnimationFrame(() => { const el = document.getElementById('rsp-' + id); if (el) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  // toolbar: where am I, is it saved, and the three things I can do with the whole report
  main.append(h('div', { class: 'rs-toolbar' },
    h('button', { type: 'button', class: 'act rs-back', onclick: rsGoHome }, h('span', { 'aria-hidden': 'true' }, '← '), 'All reports'),
    h('span', { class: 'rs-state gate-muted', id: 'rsState', role: 'status' }, tr(RS.state || 'All changes saved') + ((RS.state || 'All changes saved') === 'All changes saved' ? ' · ' + rsClock(RS.savedAt || rep.updated_at) : '')),
    h('div', { class: 'chips rs-actions' },
      h('button', { type: 'button', class: 'act', id: 'rsSaveBtn', onclick: async e => { const b = e.currentTarget; b.disabled = true; rsStatus('Saving…'); const ok = await rsSave(); b.disabled = false; toast(ok ? 'Report saved.' : 'The report could not be saved. Check your connection and try again.'); } }, 'Save'),
      h('button', { type: 'button', class: 'btn-ask', id: 'rsPdf', onclick: () => rsExport('pdf') }, 'Download PDF'),
      h('button', { type: 'button', class: 'btn-ask', id: 'rsPpt', onclick: () => rsExport('pptx') }, 'Download PowerPoint'))));

  const txt = (label, key, obj, opts = {}) => h('label', { class: 'fl' }, h('span', {}, label),
    h(opts.area ? 'textarea' : 'input', { 'data-noi18n': opts.area ? '' : null, class: 'sel rs-in' + (opts.big ? ' rs-big' : ''), id: opts.id || null, ...(opts.area ? { rows: opts.rows || 4 } : { type: 'text' }), maxlength: opts.max || 200, placeholder: opts.ph || '', value: obj[key] || '',
      oninput: e => { obj[key] = e.target.value; rsDirty(); } }, opts.area ? (obj[key] || '') : null));
  const addPage = (layout, clip) => { const p = rsPage(layout, clip); rep.pages.push(p); rsDirty(); render(); scrollTo(p.id); return p; };

  const grid = h('div', { class: 'rs-grid' });
  main.append(grid);
  const box = h('section', { class: 'rs-editor', 'aria-label': 'Report' });

  // beside the pages: the collection, to add from
  const side = h('details', { class: 'panel rs-clips', open: innerWidth >= 1280 || !rep.pages.length },
    h('summary', {}, h('h2', { id: 'rsClipsH' }, 'Add from my collection ', h('span', { class: 'count', 'data-noi18n': '' }, String(RS.clips.length)))));
  if (!RS.clips.length) side.append(h('p', { class: 'gate-muted' }, 'Nothing collected yet. Go to any report or Economic indicators and choose Add to Report Studio under a chart, then come back.'));
  else {
    side.append(h('p', { class: 'gate-muted' }, 'Add puts it on a new page at the end of this report.'));
    side.append(h('ul', { class: 'rs-cliplist' }, RS.clips.map(c => h('li', {},
      h('div', { class: 'rs-clip-t' }, h('span', { class: 'rs-kind' }, rsKind(c.snap) === 'table' ? 'Table' : 'Chart'), h('b', { 'data-noi18n': '' }, c.snap.title)),
      h('button', { type: 'button', class: 'act rs-primary', 'aria-label': tr('Add') + ': ' + c.snap.title, onclick: () => { addPage(rsKind(c.snap) === 'table' ? 'table' : 'chart', c); toast('Added as a new page at the end of the report.'); } }, 'Add')))));
  }
  grid.append(box, side);

  // cover
  box.append(h('section', { class: 'panel rs-page rs-cover' }, h('div', { class: 'rs-page-h' }, h('span', { class: 'rs-tag' }, 'Cover page')),
    txt('Report title', 'title', rep, { big: true, id: 'rsTitle' }), txt('Subtitle', 'subtitle', rep, { max: 300, ph: tr('Optional') })));
  if (!rep.pages.length) box.append(h('div', { class: 'rs-hint' }, h('b', {}, 'This report has no pages yet.'), h('span', {}, RS.clips.length ? 'Choose Add beside something in your collection, or pick a page layout below.' : 'Pick a page layout below, or collect some charts first.')));

  // pages
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= rep.pages.length) return; const [p] = rep.pages.splice(i, 1); rep.pages.splice(j, 0, p); rsDirty(); render(); requestAnimationFrame(() => { const el = document.getElementById('rsp-' + p.id); if (el) { el.scrollIntoView({ block: 'center' }); const b = el.querySelector(d < 0 ? '.rs-up' : '.rs-down'); if (b && !b.disabled) b.focus({ preventScroll: true }); } }); };
  rep.pages.forEach((p, i) => {
    p.items = p.items || [];
    const slots = RS_SLOTS[p.layout] ?? 1;
    const head = h('div', { class: 'rs-page-h' },
      h('span', { class: 'rs-tag' }, h('span', {}, 'Page'), h('span', { 'data-noi18n': '' }, ' ' + (i + 2))),
      h('label', { class: 'fl rs-layout' }, h('span', { class: 'sr' }, 'Layout'),
        h('select', { class: 'sel', 'aria-label': tr('Layout') + ', ' + tr('Page') + ' ' + (i + 2), onchange: e => {
          const to = e.target.value, keep = RS_SLOTS[to], have = p.items.filter(Boolean), fits = have.filter(it => rsKind(it.snap) === rsWants(to)).slice(0, keep);
          if (fits.length < have.length && !confirm('This layout cannot hold everything on this page. What does not fit will be taken off the page (it stays in your collection). Continue?')) { e.target.value = p.layout; return; }
          p.layout = to; p.items = fits; rsDirty(); render();
        } }, RS_LAYOUTS.map(([v, n]) => h('option', { value: v, selected: p.layout === v }, n)))),
      h('div', { class: 'chips rs-tools' },
        h('span', { class: 'act rs-grip', draggable: 'true', role: 'img', 'aria-label': tr('Drag to reorder'), title: tr('Drag to reorder'),
          ondragstart: e => { RS.drag = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); try { e.dataTransfer.setDragImage(sec, 24, 24); } catch (x) { /* older browsers */ } requestAnimationFrame(() => sec.classList.add('rs-dragging')); },
          ondragend: () => { RS.drag = null; for (const el of document.querySelectorAll('.rs-dragging,.rs-drop-before,.rs-drop-after')) el.classList.remove('rs-dragging', 'rs-drop-before', 'rs-drop-after'); } }, '⠿'),
        h('button', { type: 'button', class: 'act rs-up', disabled: i === 0, 'aria-label': tr('Move page up'), title: tr('Move page up'), onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'act rs-down', disabled: i === rep.pages.length - 1, 'aria-label': tr('Move page down'), title: tr('Move page down'), onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'act', 'aria-label': tr('Delete page') + ' ' + (i + 2), onclick: () => { if (!confirm('Delete this page? Its charts stay in your collection.')) return; rep.pages.splice(i, 1); rsDirty(); render(); } }, 'Delete page')));
    const sec = h('section', { class: 'panel rs-page rs-' + p.layout, id: 'rsp-' + p.id }, head,
      txt(p.layout === 'divider' ? 'Section title' : 'Page heading', 'heading', p, { big: p.layout === 'divider', ph: p.layout === 'divider' ? '' : tr('Optional') }));
    // drop target: the top half of a page drops before it, the bottom half after it
    const half = e => { const r = sec.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'before' : 'after'; };
    sec.addEventListener('dragover', e => { if (RS.drag == null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      for (const el of document.querySelectorAll('.rs-drop-before,.rs-drop-after')) if (el !== sec) el.classList.remove('rs-drop-before', 'rs-drop-after');
      const sd = half(e); sec.classList.toggle('rs-drop-before', sd === 'before' && RS.drag !== i); sec.classList.toggle('rs-drop-after', sd === 'after' && RS.drag !== i); });
    sec.addEventListener('dragleave', e => { if (!sec.contains(e.relatedTarget)) sec.classList.remove('rs-drop-before', 'rs-drop-after'); });
    sec.addEventListener('drop', e => { if (RS.drag == null) return; e.preventDefault();
      const from = RS.drag; let to = half(e) === 'before' ? i : i + 1; RS.drag = null;
      if (from < to) to--;
      if (to === from) { sec.classList.remove('rs-drop-before', 'rs-drop-after'); return; }
      const [pg] = rep.pages.splice(from, 1); rep.pages.splice(to, 0, pg); rsDirty(); render();
      requestAnimationFrame(() => { const el = document.getElementById('rsp-' + pg.id); if (el) el.scrollIntoView({ block: 'nearest' }); }); });
    const slot = k => {
      const it = p.items[k];
      const want = rsWants(p.layout), isT = want === 'table', pool = RS.clips.filter(c => rsKind(c.snap) === want);
      if (!it) {
        return h('div', { class: 'rs-slot rs-empty' }, pool.length
          ? h('label', { class: 'fl' }, h('span', {}, isT ? 'Which table goes here?' : 'Which chart goes here?'), h('select', { class: 'sel', 'data-noi18n': '', onchange: e => { const c = RS.clips.find(x => x.id === e.target.value); if (!c) return; p.items[k] = { snap: c.snap, caption: '' }; rsDirty(); render(); } },
              h('option', { value: '' }, tr(isT ? 'Choose a collected table…' : 'Choose a collected chart…')), pool.map(c => h('option', { value: c.id }, c.snap.title))))
          : h('p', { class: 'gate-muted' }, isT ? 'Collect a table first: switch any chart in the hub to Table, then choose Add table to Report Studio.' : 'Collect a chart first: choose Add to Report Studio under any chart in the hub.'));
      }
      return h('div', { class: 'rs-slot' }, rsFigure(it.snap),
        txt('Caption', 'caption', it, { max: 400, ph: tr(isT ? 'Optional: your own note under the table' : 'Optional: your own note under the chart') }),
        h('div', { class: 'chips' }, h('button', { type: 'button', class: 'act', onclick: () => { p.items[k] = null; if (!p.items.some(Boolean)) p.items = []; rsDirty(); render(); } }, isT ? 'Take table off this page' : 'Take chart off this page')));
    };
    if (slots) {
      const body = h('div', { class: 'rs-body' });
      for (let k = 0; k < slots; k++) body.append(slot(k));
      if (p.layout === 'chart-text') body.append(h('div', { class: 'rs-slot' }, txt('Your text', 'text', p, { area: true, rows: 10, max: 3000 })));
      sec.append(body);
    } else if (p.layout === 'text') sec.append(txt('Your text', 'text', p, { area: true, rows: 8, max: 5000 }));
    box.append(sec);
  });

  // add a page: one click on a picture of the layout
  box.append(h('section', { class: 'panel rs-addpage', 'aria-labelledby': 'rsAddH' }, h('h2', { id: 'rsAddH' }, 'Add a page'),
    h('div', { class: 'rs-tiles' }, RS_LAYOUTS.map(([v, n]) => h('button', { type: 'button', class: 'rs-tile', 'data-layout': v, onclick: () => { const p = addPage(v); requestAnimationFrame(() => { const el = document.getElementById('rsp-' + p.id); const f = el && el.querySelector('.rs-in'); if (f) f.focus({ preventScroll: true }); }); } },
      h('span', { html: rsTileIcon(v) }), h('span', {}, n))))));
  // the closing page is automatic; say so, so nobody wonders where the terms come from
  box.append(h('p', { class: 'gate-muted rs-auto' }, 'A last page with every source and AIA Canada’s terms of use is added automatically when you download.'));
}
