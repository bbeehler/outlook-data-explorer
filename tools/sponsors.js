/* ---------- Our Sponsors ----------
   A strip of sponsor logos shown to everyone: above the footer on the signed-out page, and at the bottom of every page once signed in.
   Admins manage the logos themselves under Sponsors in the account menu (add, edit, hide, reorder, remove).
   Each logo links to the sponsor's site in a new tab; every click is counted (hub_sponsor_click) per sponsor and overall.
   Logos sit on white tiles in both light and dark themes, because most logos are drawn for a white background. */
const SP = { list: null, loading: null, stats: null };
const SP_MAX_BYTES = 500 * 1024;
const SP_TYPES = { 'image/png': 'png', 'image/svg+xml': 'svg', 'image/webp': 'webp', 'image/jpeg': 'jpg' };
const spUrl = path => `${CFG.supabaseUrl}/storage/v1/object/public/hub-sponsors/${encodeURI(path)}`;
function spLoad(force) {
  if (SP.loading && !force) return SP.loading;
  SP.loading = SB.from('hub_sponsors').select('id,name,url,alt,alt_fr,logo_path,sort,active,created_at').order('sort', { ascending: true }).order('created_at', { ascending: true })
    .then(r => { SP.list = r.error ? [] : r.data; return SP.list; }, () => { SP.list = []; return SP.list; });
  return SP.loading;
}
function spTrack(s) { try { SB.rpc('hub_sponsor_click', { sponsor: s.id, lang: LANG }).then(() => {}, () => {}); } catch (e) { /* counting must never block the link */ } }

// the strip itself; null when there is nothing to show
function sponsorStrip() {
  const live = (SP.list || []).filter(s => s.active);
  if (!live.length) return null;
  return h('section', { class: 'sponsors', 'aria-labelledby': 'sponsorsH' },
    h('h2', { id: 'sponsorsH' }, 'Thank you to our sponsors'),
    h('ul', { class: 'sp-grid' }, live.map(s => h('li', {},
      h('a', { class: 'sp-tile', href: s.url, target: '_blank', rel: 'noopener sponsored', 'data-noi18n': '', onclick: () => spTrack(s), onauxclick: e => { if (e.button === 1) spTrack(s); } },
        h('img', { src: spUrl(s.logo_path), alt: LANG === 'fr' && s.alt_fr ? s.alt_fr : s.alt, loading: 'lazy', decoding: 'async' }))))));
}
// signed in: the strip is the last thing on every page (main is a column, so "order" keeps it last even when a page adds content later)
function placeSponsors() {
  const main = document.getElementById('main'); if (!main || document.body.classList.contains('is-gated')) return;
  const old = main.querySelector(':scope > .sponsors'); if (old) old.remove();
  if (current === 'sponsors') return;                       // the admin page shows them already
  const strip = sponsorStrip(); if (strip) main.append(strip);
}
// signed in: the site footer sits under the whole page (menu and content), on every page
function placeFooter() {
  if (document.body.classList.contains('is-gated')) return;
  if (document.getElementById('appFoot')) return;
  const f = siteFooter(true); f.id = 'appFoot';
  document.querySelector('.wrap').insertAdjacentElement('afterend', f);
}
{ const drawPage = render;                                   // every page render ends by placing the strip and the footer
  render = function () { const out = drawPage.apply(this, arguments); try { placeSponsors(); placeFooter(); } catch (e) { /* never break a page over the strip */ } return out; }; }
// signed out: a slot on the landing page, between the Join AIA Canada band and the pricing tables
function landingSponsors() {
  const slot = h('div', { class: 'lp-sponsors' });
  spLoad().then(() => { const strip = sponsorStrip(); if (strip) slot.replaceChildren(strip); });
  return slot;
}
// load once the rest of the page's code (including the database client) has been set up
setTimeout(() => spLoad().then(() => { try { placeSponsors(); } catch (e) { /* page not ready yet; the next render places it */ } }), 0);

/* ----- admin: manage the logos and see the clicks ----- */
function spCheckFile(f) {
  if (!f) return 'Choose a logo file.';
  if (!SP_TYPES[f.type]) return 'Use a PNG, SVG, WebP or JPG file.';
  if (f.size > SP_MAX_BYTES) return `That file is ${(f.size / 1024).toFixed(0)} KB. The limit is 500 KB.`;
  return '';
}
async function spUpload(f) {
  const path = `${crypto.randomUUID()}.${SP_TYPES[f.type]}`;
  const up = await SB.storage.from('hub-sponsors').upload(path, f, { contentType: f.type, cacheControl: '31536000', upsert: false });
  return up.error ? null : path;
}
const spCleanUrl = u => { u = String(u || '').trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return u.replace(/^http:\/\//i, 'https://'); };
function spForm(cur, done) {
  const f = (label, id, value, attrs = {}) => { const inp = h('input', { class: 'sel sp-in', id, type: 'text', value: value || '', ...attrs }); return [h('label', { class: 'fl' }, h('span', {}, label), inp), inp]; };
  const [nameL, name] = f('Sponsor name', 'spName', cur && cur.name, { maxlength: 120, required: true, autocomplete: 'off' });
  const [urlL, url] = f('Website (opens when the logo is clicked)', 'spUrl', cur && cur.url, { maxlength: 500, required: true, placeholder: 'https://', inputmode: 'url', autocomplete: 'off' });
  const [altL, alt] = f('Alt text, English (read aloud to people who cannot see the logo)', 'spAlt', cur && cur.alt, { maxlength: 200, required: true });
  const [altFrL, altFr] = f('Alt text, French (optional; English is used if blank)', 'spAltFr', cur && cur.alt_fr, { maxlength: 200 });
  const file = h('input', { class: 'sel', id: 'spFile', type: 'file', accept: 'image/png,image/svg+xml,image/webp,image/jpeg' });
  const prev = h('div', { class: 'sp-tile sp-prev', 'aria-hidden': 'true' }, cur ? h('img', { src: spUrl(cur.logo_path), alt: '' }) : h('span', {}, 'Preview'));
  const msg = h('p', { class: 'gate-muted', role: 'status' });
  file.addEventListener('change', () => {
    const x = file.files[0], bad = x ? spCheckFile(x) : '';
    msg.textContent = tr(bad); if (!x || bad) return;
    const u = URL.createObjectURL(x), img = h('img', { src: u, alt: '' });
    img.onload = () => { if (x.type !== 'image/svg+xml' && img.naturalWidth < 300) msg.textContent = tr('This image is small and may look soft. A logo at least 400 pixels wide works best.'); if (!alt.value && name.value) alt.value = name.value; };
    prev.replaceChildren(img);
  });
  const save = h('button', { type: 'submit', class: 'btn-ask' }, cur ? 'Save changes' : 'Add sponsor');
  const form = h('form', { class: 'panel sp-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    const x = file.files[0], row = { name: name.value.trim(), url: spCleanUrl(url.value), alt: alt.value.trim(), alt_fr: altFr.value.trim() };
    if (!row.name || !row.alt) { msg.textContent = tr('Enter the sponsor’s name and alt text.'); return; }
    if (!/^https:\/\/[^\s.]+\.[^\s]+$/i.test(row.url)) { msg.textContent = tr('Enter the sponsor’s website address, for example https://www.example.com'); return; }
    if (!cur || x) { const bad = spCheckFile(x); if (bad) { msg.textContent = tr(bad); return; } }
    save.disabled = true; msg.textContent = tr('Saving…');
    let path = cur ? cur.logo_path : null;
    if (x) { path = await spUpload(x); if (!path) { save.disabled = false; msg.textContent = tr('The logo could not be uploaded. Try again.'); return; } }
    const res = cur ? await SB.from('hub_sponsors').update({ ...row, logo_path: path }).eq('id', cur.id)
      : await SB.from('hub_sponsors').insert({ ...row, logo_path: path, sort: Math.max(0, ...(SP.list || []).map(s => s.sort || 0)) + 1 });
    if (res.error) { save.disabled = false; msg.textContent = tr('The sponsor could not be saved. Try again.'); if (x) SB.storage.from('hub-sponsors').remove([path]); return; }
    if (cur && x && cur.logo_path !== path) SB.storage.from('hub-sponsors').remove([cur.logo_path]);   // the old file is no longer used
    await spLoad(true); toast(cur ? 'Sponsor updated.' : 'Sponsor added.'); done();
  } },
    h('h2', {}, cur ? 'Edit sponsor' : 'Add a sponsor'),
    h('div', { class: 'sp-form-grid' }, h('div', { class: 'sp-form-fields' }, nameL, urlL, altL, altFrL),
      h('div', { class: 'sp-form-logo' }, h('label', { class: 'fl' }, h('span', {}, cur ? 'Replace the logo (optional)' : 'Logo'), file), prev,
        h('p', { class: 'gate-muted' }, 'Best: a PNG or SVG with a transparent background, wider than it is tall, at least 400 pixels wide. PNG, SVG, WebP or JPG, up to 500 KB. Logos are shown on a white tile, about 160 by 64 pixels.'))),
    h('div', { class: 'chips' }, save, cur ? h('button', { type: 'button', class: 'act', onclick: done }, 'Cancel') : null), msg);
  return form;
}
async function renderSponsorsAdmin(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Admin'), h('h1', {}, 'Sponsors'),
    h('p', {}, 'Logos added here appear under “Thank you to our sponsors”: between the Join AIA Canada block and the pricing tables for visitors who are not signed in, and at the bottom of every page for people who are.')));
  const body = h('div', { class: 'sp-admin' }, h('p', { class: 'gate-muted', role: 'status' }, 'Loading…'));
  main.append(body);
  const [, st] = await Promise.all([spLoad(true), SB.rpc('hub_sponsor_stats')]);
  if (current !== 'sponsors') return;
  const stats = st.error || !st.data ? { total: 0, last30: 0, last7: 0, by: {}, removed: [] } : st.data;
  const n = v => Number(v || 0).toLocaleString('en-CA');
  const redraw = () => { if (current === 'sponsors') render(); };
  const tile = (v, l) => h('div', { class: 'sp-stat' }, h('b', { 'data-noi18n': '' }, n(v)), h('span', {}, l));
  body.replaceChildren(
    h('div', { class: 'sp-stats', role: 'group', 'aria-label': 'Clicks on all sponsor logos' }, tile(stats.total, 'Clicks on all logos, all time'), tile(stats.last30, 'Last 30 days'), tile(stats.last7, 'Last 7 days')));
  if (st.error) body.append(h('p', { class: 'gate-muted', role: 'alert' }, 'The click counts could not be loaded.'));
  let editing = null;
  const listBox = h('section', { class: 'panel', 'aria-labelledby': 'spListH' });
  const formBox = h('div', {});
  const drawForm = () => formBox.replaceChildren(spForm(editing, () => { editing = null; redraw(); }));
  const move = async (i, d) => { const a = SP.list[i], b = SP.list[i + d]; if (!a || !b) return; const sa = a.sort, sb = b.sort === sa ? sa + d : b.sort;
    await Promise.all([SB.from('hub_sponsors').update({ sort: sb }).eq('id', a.id), SB.from('hub_sponsors').update({ sort: sa }).eq('id', b.id)]); await spLoad(true); redraw(); };
  listBox.append(h('h2', { id: 'spListH' }, 'Sponsors ', h('span', { class: 'count', 'data-noi18n': '' }, String(SP.list.length))));
  if (!SP.list.length) listBox.append(h('p', { class: 'gate-muted' }, 'No sponsors yet. Add the first one below. The “Thank you to our sponsors” area stays hidden until there is at least one.'));
  else listBox.append(h('ul', { class: 'sp-list' }, SP.list.map((s, i) => { const c = stats.by[s.id] || {};
    return h('li', { class: s.active ? null : 'off' },
      h('div', { class: 'sp-tile sp-thumb' }, h('img', { src: spUrl(s.logo_path), alt: '' })),
      h('div', { class: 'sp-info' }, h('b', { 'data-noi18n': '' }, s.name), h('a', { href: s.url, target: '_blank', rel: 'noopener', 'data-noi18n': '' }, s.url.replace(/^https:\/\//, '')),
        h('span', { class: 'gate-muted' }, h('span', {}, 'Alt text: '), h('span', { 'data-noi18n': '' }, s.alt + (s.alt_fr ? ' / ' + s.alt_fr : '')))),
      h('div', { class: 'sp-clicks' }, h('b', { 'data-noi18n': '' }, n(c.total)), h('span', {}, 'clicks'), h('span', { class: 'gate-muted' }, h('span', { 'data-noi18n': '' }, n(c.last30) + ' '), h('span', {}, 'in the last 30 days'))),
      h('div', { class: 'chips sp-acts' },
        h('button', { type: 'button', class: 'act', disabled: i === 0, 'aria-label': tr('Move up') + ': ' + s.name, title: tr('Move up'), onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'act', disabled: i === SP.list.length - 1, 'aria-label': tr('Move down') + ': ' + s.name, title: tr('Move down'), onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'act', 'aria-pressed': String(s.active), onclick: async () => { const r = await SB.from('hub_sponsors').update({ active: !s.active }).eq('id', s.id); if (r.error) return toast('Not saved'); await spLoad(true); toast(s.active ? 'Hidden. The logo no longer shows.' : 'Showing again.'); redraw(); } }, s.active ? 'Showing' : 'Hidden'),
        h('button', { type: 'button', class: 'act', onclick: () => { editing = s; drawForm(); formBox.scrollIntoView({ block: 'center' }); const f = $('#spName'); if (f) f.focus({ preventScroll: true }); } }, 'Edit'),
        h('button', { type: 'button', class: 'act', onclick: async () => {
          if (!confirm(`Remove ${s.name}? Its logo stops showing. Its click count is kept in the totals.`)) return;
          const r = await SB.from('hub_sponsors').delete().eq('id', s.id); if (r.error) return toast('The sponsor could not be removed. Try again.');
          SB.storage.from('hub-sponsors').remove([s.logo_path]); await spLoad(true); toast('Sponsor removed.'); redraw();
        } }, 'Remove'))); })));
  body.append(listBox, formBox);
  drawForm();
  if ((stats.removed || []).length) body.append(h('section', { class: 'panel' }, h('h2', {}, 'Removed sponsors'), h('p', { class: 'gate-muted' }, 'Clicks recorded before these sponsors were removed. They still count in the totals above.'),
    h('ul', { class: 'sp-removed' }, stats.removed.map(r => h('li', {}, h('span', { 'data-noi18n': '' }, r.name), h('b', { 'data-noi18n': '' }, n(r.total)))))));
  const strip = sponsorStrip();
  body.append(h('section', { class: 'panel sp-preview' }, h('h2', {}, 'How it looks'), strip || h('p', { class: 'gate-muted' }, 'Nothing is showing yet.')));
}
