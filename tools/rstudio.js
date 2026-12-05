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
    RS.clips.unshift(res.data); renderProfile();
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

/* ----- the page ----- */
function renderRStudio(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Your account'), h('h1', {}, 'Report Studio'),
    h('p', {}, 'Collect charts from anywhere in the hub with Add to Report Studio, then arrange them into your own report with headings, captions and notes.')));
  if (!rsOn()) { main.append(h('p', { class: 'gate-muted' }, 'Sign in to use Report Studio.')); return; }
  if (!RS.clips || RS.forEmail !== rsEmail()) {
    main.append(h('p', { class: 'gate-muted', role: 'status' }, 'Loading your Report Studio…'));
    rsLoad().then(() => { if (current === 'rstudio') render(); });
    return;
  }
  if (RS.failed) main.append(h('p', { class: 'gate-muted', role: 'alert' }, 'Your Report Studio could not be loaded. Check your connection and reload the page.'));
  const rep = rsReport();
  const grid = h('div', { class: 'rs-grid' });
  main.append(grid);
  grid.append(rsCollected(rep), rsEditor(rep));
}

// left: everything the person has collected
function rsCollected(rep) {
  const box = h('section', { class: 'panel rs-clips', 'aria-labelledby': 'rsClipsH' }, h('h2', { id: 'rsClipsH' }, 'Collected charts ', h('span', { class: 'count', 'data-noi18n': '' }, RS.clips.length + ' / 50')));
  if (!RS.clips.length) {
    box.append(h('p', { class: 'gate-muted' }, 'Nothing collected yet. Open any report or Economic indicators and choose Add to Report Studio under a chart.'));
    return box;
  }
  box.append(h('p', { class: 'gate-muted' }, 'Each chart or table is saved as it looked when you added it.'));
  const list = h('ul', { class: 'rs-cliplist' });
  for (const c of RS.clips) {
    list.append(h('li', {},
      h('div', { class: 'rs-clip-t' }, rsKind(c.snap) === 'table' ? h('span', { class: 'rs-kind' }, 'Table') : null, h('b', { 'data-noi18n': '' }, c.snap.title), h('span', { 'data-noi18n': '' }, [c.snap.ref, c.snap.at].filter(Boolean).join(' · '))),
      h('div', { class: 'chips' },
        h('button', { type: 'button', class: 'act', onclick: async () => {
          let r = rsReport();
          const lay = rsKind(c.snap) === 'table' ? 'table' : 'chart';   // a table gets a page to itself
          if (!r) { r = await rsNewReport(rsPage(lay, c)); if (!r) return; }
          else { r.pages.push(rsPage(lay, c)); rsDirty(); }
          render(); toast('Added as a new page at the end of the report.');
        } }, 'Add to report'),
        h('button', { type: 'button', class: 'act', 'aria-label': tr('Remove') + ': ' + c.snap.title, onclick: async () => {
          if (!confirm('Remove this chart from your collection? Reports that already use it keep their copy.')) return;
          const res = await SB.from('hub_studio_clips').delete().eq('id', c.id);
          if (res.error) return toast('The chart could not be removed. Try again.');
          RS.clips = RS.clips.filter(x => x.id !== c.id); renderProfile(); render();
        } }, 'Remove'))));
  }
  box.append(list);
  return box;
}

// right: the report being built
function rsEditor(rep) {
  const box = h('section', { class: 'rs-editor', 'aria-label': 'Report' });
  // every saved report, always in view: which one is open, how big it is and when it was last saved
  const open = async id => { if (id === RS.cur) return; if (RS.state === 'Saving\u2026') await rsSave(); RS.cur = id; store.set('aia-rs-report', RS.cur); RS.state = ''; RS.savedAt = null; render(); };
  const list = RS.reports.length ? h('ul', { class: 'rs-replist' }, RS.reports.map(r => h('li', { class: r.id === RS.cur ? 'on' : null },
    h('div', { class: 'rs-rep-t' }, h('b', { 'data-noi18n': '', 'data-rs-title': r.id }, r.title || tr('Untitled report')), h('span', { 'data-noi18n': '', 'data-rs-meta': r.id }, rsMeta(r))),
    r.id === RS.cur ? h('span', { class: 'rs-tag' }, 'Open') : h('button', { type: 'button', class: 'act', 'aria-label': tr('Open') + ': ' + (r.title || tr('Untitled report')), onclick: () => open(r.id) }, 'Open')))) : null;
  const bar = h('div', { class: 'panel rs-bar' },
    h('h2', { id: 'rsRepsH' }, 'My reports ', h('span', { class: 'count', 'data-noi18n': '' }, RS.reports.length + ' / 20')),
    list,
    h('div', { class: 'chips' },
      rep ? h('button', { type: 'button', class: 'btn-ask', id: 'rsSaveBtn', onclick: async e => { const b = e.currentTarget; b.disabled = true; rsStatus('Saving\u2026'); const ok = await rsSave(); b.disabled = false; toast(ok ? 'Report saved.' : 'The report could not be saved. Check your connection and try again.'); } }, 'Save report') : null,
      h('button', { type: 'button', class: rep ? 'act' : 'btn-ask', onclick: async () => { if (RS.state === 'Saving\u2026') await rsSave(); if (await rsNewReport()) { RS.state = ''; RS.savedAt = null; render(); const f = $('#rsTitle'); if (f) { f.focus(); f.select(); } } } }, 'New report'),
      rep ? h('button', { type: 'button', class: 'act', onclick: async () => {
        await rsSave();
        const res = await SB.from('hub_studio_reports').insert({ title: ((rep.title || tr('Untitled report')) + ' (' + tr('copy') + ')').slice(0, 200), subtitle: rep.subtitle || '', pages: rep.pages }).select('id,title,subtitle,pages,updated_at').single();
        if (res.error) return toast(/limit of 20 /.test(res.error.message || '') ? 'You have 20 reports, the most allowed. Delete one to add another.' : 'The report could not be copied. Try again.');
        RS.reports.unshift(res.data); RS.cur = res.data.id; store.set('aia-rs-report', RS.cur); render(); toast('Copy made. You are now editing the copy.');
      } }, 'Duplicate') : null,
      rep ? h('button', { type: 'button', class: 'act', onclick: async () => {
        if (!confirm('Delete this report? This cannot be undone. Your collected charts are kept.')) return;
        clearTimeout(RS.saveT); RS.dirty = null;
        const res = await SB.from('hub_studio_reports').delete().eq('id', rep.id);
        if (res.error) return toast('The report could not be deleted. Try again.');
        RS.reports = RS.reports.filter(x => x.id !== rep.id); RS.cur = (RS.reports[0] || {}).id || null; RS.state = ''; RS.savedAt = null; render();
      } }, 'Delete report') : null),
    rep ? h('div', { class: 'chips rs-export' },
      h('button', { type: 'button', class: 'btn-ask', onclick: () => rsExport('pdf') }, 'Download PDF'),
      h('button', { type: 'button', class: 'btn-ask', onclick: () => rsExport('pptx') }, 'Download PowerPoint')) : null,
    rep ? h('p', { class: 'gate-muted rs-state' }, h('span', { id: 'rsState', role: 'status' }, tr(RS.state || 'All changes saved') + ((RS.state || 'All changes saved') === 'All changes saved' ? ' \u00b7 ' + rsClock(RS.savedAt || rep.updated_at) : '')), h('span', {}, ' \u00b7 '), h('span', {}, 'Downloads include each source, who the report was prepared for and AIA Canada\u2019s terms of use.')) : null);
  box.append(bar);
  if (!rep) {
    box.append(h('div', { class: 'panel' }, h('h2', {}, 'Start your first report'),
      h('p', { class: 'gate-muted' }, 'Choose New report, or pick Add to report beside a collected chart.')));
    return box;
  }
  // cover
  const txt = (label, key, obj, opts = {}) => h('label', { class: 'fl' }, h('span', {}, label),
    h(opts.area ? 'textarea' : 'input', { 'data-noi18n': opts.area ? '' : null, class: 'sel rs-in' + (opts.big ? ' rs-big' : ''), id: opts.id || null, ...(opts.area ? { rows: opts.rows || 4 } : { type: 'text' }), maxlength: opts.max || 200, placeholder: opts.ph || '', value: obj[key] || '',
      oninput: e => { obj[key] = e.target.value; rsDirty(); if (key === 'title' && obj === rep) { const o = document.querySelector(`[data-rs-title="${rep.id}"]`); if (o) o.textContent = obj[key] || tr('Untitled report'); } } }, opts.area ? (obj[key] || '') : null));
  box.append(h('section', { class: 'panel rs-page rs-cover' }, h('div', { class: 'rs-page-h' }, h('span', { class: 'rs-tag' }, 'Cover')),
    txt('Report title', 'title', rep, { big: true, id: 'rsTitle' }), txt('Subtitle', 'subtitle', rep, { max: 300, ph: tr('Optional') })));

  // pages
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= rep.pages.length) return; const [p] = rep.pages.splice(i, 1); rep.pages.splice(j, 0, p); rsDirty(); render(); requestAnimationFrame(() => { const el = document.getElementById('rsp-' + p.id); if (el) { el.scrollIntoView({ block: 'center' }); const b = el.querySelector(d < 0 ? '.rs-up' : '.rs-down'); if (b && !b.disabled) b.focus({ preventScroll: true }); } }); };
  rep.pages.forEach((p, i) => {
    p.items = p.items || [];
    const slots = RS_SLOTS[p.layout] ?? 1;
    const head = h('div', { class: 'rs-page-h' },
      h('span', { class: 'rs-tag' }, h('span', {}, 'Page'), h('span', { 'data-noi18n': '' }, ' ' + (i + 1))),
      h('label', { class: 'fl rs-layout' }, h('span', { class: 'sr' }, 'Layout'),
        h('select', { class: 'sel', 'aria-label': tr('Layout') + ', ' + tr('Page') + ' ' + (i + 1), onchange: e => {
          const to = e.target.value, keep = RS_SLOTS[to], have = p.items.filter(Boolean), fits = have.filter(it => rsKind(it.snap) === rsWants(to)).slice(0, keep);
          if (fits.length < have.length && !confirm('This layout cannot hold everything on this page. What does not fit will be taken off the page (it stays in your collection). Continue?')) { e.target.value = p.layout; return; }
          p.layout = to; p.items = fits; rsDirty(); render();
        } }, RS_LAYOUTS.map(([v, n]) => h('option', { value: v, selected: p.layout === v }, n)))),
      h('div', { class: 'chips rs-tools' },
        h('span', { class: 'act rs-grip', draggable: 'true', role: 'img', 'aria-label': tr('Drag to reorder'), title: tr('Drag to reorder'),
          ondragstart: e => { RS.drag = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); try { e.dataTransfer.setDragImage(sec, 24, 24); } catch (x) { /* older browsers */ } requestAnimationFrame(() => sec.classList.add('rs-dragging')); },
          ondragend: () => { RS.drag = null; for (const el of document.querySelectorAll('.rs-dragging,.rs-drop-before,.rs-drop-after')) el.classList.remove('rs-dragging', 'rs-drop-before', 'rs-drop-after'); } }, '\u283F'),
        h('button', { type: 'button', class: 'act rs-up', disabled: i === 0, 'aria-label': tr('Move page up'), title: tr('Move page up'), onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'act rs-down', disabled: i === rep.pages.length - 1, 'aria-label': tr('Move page down'), title: tr('Move page down'), onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'act', onclick: () => { if (!confirm('Delete this page? Its charts stay in your collection.')) return; rep.pages.splice(i, 1); rsDirty(); render(); } }, 'Delete page')));
    const sec = h('section', { class: 'panel rs-page rs-' + p.layout, id: 'rsp-' + p.id }, head,
      txt(p.layout === 'divider' ? 'Section title' : 'Page heading', 'heading', p, { big: p.layout === 'divider' }));
    // drop target: the top half of a page drops before it, the bottom half after it
    const side = e => { const r = sec.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'before' : 'after'; };
    sec.addEventListener('dragover', e => { if (RS.drag == null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      for (const el of document.querySelectorAll('.rs-drop-before,.rs-drop-after')) if (el !== sec) el.classList.remove('rs-drop-before', 'rs-drop-after');
      const sd = side(e); sec.classList.toggle('rs-drop-before', sd === 'before' && RS.drag !== i); sec.classList.toggle('rs-drop-after', sd === 'after' && RS.drag !== i); });
    sec.addEventListener('dragleave', e => { if (!sec.contains(e.relatedTarget)) sec.classList.remove('rs-drop-before', 'rs-drop-after'); });
    sec.addEventListener('drop', e => { if (RS.drag == null) return; e.preventDefault();
      const from = RS.drag; let to = side(e) === 'before' ? i : i + 1; RS.drag = null;
      if (from < to) to--;
      if (to === from) { sec.classList.remove('rs-drop-before', 'rs-drop-after'); return; }
      const [pg] = rep.pages.splice(from, 1); rep.pages.splice(to, 0, pg); rsDirty(); render();
      requestAnimationFrame(() => { const el = document.getElementById('rsp-' + pg.id); if (el) el.scrollIntoView({ block: 'nearest' }); }); });
    const slot = k => {
      const it = p.items[k];
      const want = rsWants(p.layout), isT = want === 'table', pool = RS.clips.filter(c => rsKind(c.snap) === want);
      if (!it) {
        return h('div', { class: 'rs-slot rs-empty' }, pool.length
          ? h('label', { class: 'fl' }, h('span', {}, isT ? 'Table' : 'Chart'), h('select', { class: 'sel', 'data-noi18n': '', onchange: e => { const c = RS.clips.find(x => x.id === e.target.value); if (!c) return; p.items[k] = { snap: c.snap, caption: '' }; rsDirty(); render(); } },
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

  // add a page
  const lay = h('select', { class: 'sel', id: 'rsAddLayout', 'aria-label': 'Layout' }, RS_LAYOUTS.map(([v, n]) => h('option', { value: v }, n)));
  box.append(h('div', { class: 'panel rs-addpage' }, h('div', { class: 'chips' }, h('label', { class: 'fl' }, h('span', {}, 'Add a page'), lay),
    h('button', { type: 'button', class: 'btn-ask', onclick: () => { const p = rsPage(lay.value); rep.pages.push(p); rsDirty(); render(); requestAnimationFrame(() => { const el = document.getElementById('rsp-' + p.id); if (el) { el.scrollIntoView({ block: 'center' }); const f = el.querySelector('.rs-in'); if (f) f.focus({ preventScroll: true }); } }); } }, 'Add page'))));
  return box;
}
