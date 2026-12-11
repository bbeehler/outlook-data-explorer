/* ---------- Used vehicle prices: the Clutch Used Car Pricing Report (Clutch Technologies Inc.) ----------
   The clutch-watch function reads Clutch's report every day and saves new or revised months as drafts. An admin publishes
   them on the "Used vehicle prices" admin page. Members see published months only, under Macro data, as charts built here. */
let CLUTCH = null, CLUTCH_PREVIEW = null, CLUTCH_SEL = null;   // CLUTCH_SEL: an earlier month chosen on the page   // CLUTCH_PREVIEW: { month, draft } while an admin previews a draft   // { latest, rows }: the newest published month and every published month (newest first)
async function loadClutch() {
  try {
    const { data, error } = await SB.from('hub_clutch').select('month,data,published_at,source_url').not('data', 'is', null).order('month', { ascending: false }).limit(36);
    CLUTCH = !error && data && data.length ? { latest: data[0].data, rows: data } : null;
  } catch { CLUTCH = null; }
}
const CLUTCH_REPORT = 'https://www.clutch.ca/blog/posts/clutch-used-car-pricing-report';
const CLUTCH_SCOPE = 'Clutch’s own retail sales of used vehicles from model year 2016 and newer with under 200,000 km, across Canada. Prices are the average asking price at the time of sale. This is one retailer’s sales, not the whole used vehicle market.';
const clutchSource = d => `Clutch Technologies Inc., Clutch Used Car Pricing Report (${d.label})`;
const CLUTCH_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clutchPeriod = ym => { const [y, m] = String(ym).split('-').map(Number); return `${CLUTCH_MON[m - 1]} ${y}`; };

// The national trend: the newest report's series (Clutch revises earlier months as late sales arrive), with any older
// published month that series no longer covers kept from its own report.
function clutchTrend(C) {
  // the newest report's trend is the most up to date for every month, whichever month is being viewed
  const L = [C.latest, ...C.rows.map(r => r.data)].filter(d => d && d.trend && d.month).sort((a, b) => b.month.localeCompare(a.month))[0] || C.latest, byMonth = new Map();
  for (const r of [...C.rows].reverse()) { const d = r.data; if (d && d.month && d.national && d.national.avg != null) byMonth.set(d.month, d.national.avg); }
  if (L.trend && Array.isArray(L.trend.months)) L.trend.months.forEach((m, i) => byMonth.set(m, L.trend.vals[i]));
  const months = [...byMonth.keys()].sort();
  return { months, vals: months.map(m => Math.round(byMonth.get(m))) };
}
// a one-line takeaway for each chart (the hub's automatic one adds up values, which means nothing for prices or changes)
const cL = (en, fr) => LANG === 'fr' ? fr : en;
const cEsc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cName = n => cEsc(LANG === 'fr' ? frStr(n) : n);
const cSign = v => v == null ? '\u2013' : (v > 0 ? '+' : '') + fmt(v, '%');
const cMoney = v => fmt(v, '$', 'full');
function clutchDatasets(C = CLUTCH) {
  if (!C || !C.latest) return [];
  const d = C.latest, src = clutchSource(d), base = { topic: 'usedprices', ref: 'Used vehicle prices', source: src, tags: ['used-vehicles', 'vehicle-sales', 'household-finances'] };
  const out = [];
  const t = clutchTrend(C);
  if (t.months.length >= 3) out.push({ ...base, id: 'clutch-national', title: 'Average used vehicle selling price, Canada', unit: '$', chart: 'line',
    cats: t.months.map(clutchPeriod), series: [{ name: 'National average', vals: t.vals }], note: CLUTCH_SCOPE });
  const sa = d.same_age;
  if (sa && sa.labels && sa.labels.length) {
    const order = sa.labels.map((l, i) => [l, sa.vals[i]]).sort((a, b) => a[1] - b[1]);
    out.push({ ...base, id: 'clutch-same-age', title: `Price change from a year earlier for the same model at the same age and mileage, ${d.label}`, unit: sa.unit === '%' ? '%' : '$', chart: 'bar', orient: 'h',
      cats: order.map(x => x[0]), series: [{ name: 'Change, same age and mileage', vals: order.map(x => sa.unit === '%' ? x[1] / 100 : x[1]) }],
      insight: (k => cL(`<b>${k} of ${order.length} models</b> cost less than a year earlier at the same age and mileage`, `<b>${k} modèles sur ${order.length}</b> coûtaient moins cher qu’un an plus tôt au même âge et au même kilométrage`))(order.filter(x => x[1] < 0).length),
      note: 'The best-selling models, each compared with the same model at the same age and in the same 20,000 km mileage band a year earlier, weighted by this month’s sales. This takes out the effect of a different mix of models and model years.' });
  }
  const prov = (d.provinces || []).filter(p => p.avg != null).sort((a, b) => b.avg - a.avg);
  if (prov.length) {
    out.push({ ...base, id: 'clutch-provinces', title: `Average used vehicle selling price by province, ${d.label}`, unit: '$', chart: 'bar', orient: 'h',
      cats: prov.map(p => p.name), series: [{ name: 'Average price', vals: prov.map(p => Math.round(p.avg)) }],
      insight: cL(`<b>Highest: ${cEsc(prov[0].name)} at ${cMoney(prov[0].avg)}</b> · lowest: ${cEsc(prov.at(-1).name)} at ${cMoney(prov.at(-1).avg)}`, `<b>Plus élevé : ${cName(prov[0].name)}, ${cMoney(prov[0].avg)}</b> · plus bas : ${cName(prov.at(-1).name)}, ${cMoney(prov.at(-1).avg)}`), note: `Canada: ${fmt(d.national.avg, '$', 'full')}. Pricing in smaller provinces can be swayed by a few sales, so their monthly moves are larger.` });
    const py = prov.filter(p => p.yoy != null).sort((a, b) => b.yoy - a.yoy);
    if (py.length) out.push({ ...base, id: 'clutch-provinces-yoy', title: `Change in the average used vehicle price from a year earlier, by province, ${d.label}`, unit: '%', chart: 'bar', orient: 'h',
      cats: py.map(p => p.name), series: [{ name: 'Change from a year earlier', vals: py.map(p => p.yoy) }],
      insight: (k => cL(`<b>${k} of ${py.length} provinces</b> were below a year earlier`, `<b>${k} provinces sur ${py.length}</b> étaient sous leur niveau d’il y a un an`))(py.filter(p => p.yoy < 0).length), note: (y => y != null ? `Canada: ${(y >= 0 ? '+' : '') + fmt(y, '%')}.` : '')(clutchNational(d, t).yoy) });
  }
  const reg = d.regions || [];
  if (reg.length) {
    const cats = reg.map(r => r.region), ca = reg.find(r => /^canada$/i.test(r.region));
    out.push({ ...base, id: 'clutch-body-region', title: `Average used vehicle selling price by body style and region, ${d.label}`, unit: '$', chart: 'bar', cats,
      series: [{ name: 'SUV', vals: reg.map(r => r.suv) }, { name: 'Car', vals: reg.map(r => r.car) }, { name: 'Truck', vals: reg.map(r => r.truck) }],
      insight: ca ? cL(`<b>Canada:</b> SUV ${cMoney(ca.suv)} · car ${cMoney(ca.car)} · truck ${cMoney(ca.truck)}`, `<b>Canada :</b> VUS ${cMoney(ca.suv)} · voiture ${cMoney(ca.car)} · camionnette ${cMoney(ca.truck)}`) : undefined,
      note: 'Cars include sedans and hatchbacks. Atlantic is New Brunswick, Newfoundland and Labrador, Nova Scotia and Prince Edward Island.' });
    out.push({ ...base, id: 'clutch-body-region-yoy', title: `Change in used vehicle prices from a year earlier, by body style and region, ${d.label}`, unit: '%', chart: 'bar', cats,
      series: [{ name: 'SUV', vals: reg.map(r => r.suv_yoy) }, { name: 'Car', vals: reg.map(r => r.car_yoy) }, { name: 'Truck', vals: reg.map(r => r.truck_yoy) }],
      insight: ca ? cL(`<b>Canada:</b> SUV ${cSign(ca.suv_yoy)} · car ${cSign(ca.car_yoy)} · truck ${cSign(ca.truck_yoy)}`, `<b>Canada :</b> VUS ${cSign(ca.suv_yoy)} · voiture ${cSign(ca.car_yoy)} · camionnette ${cSign(ca.truck_yoy)}`) : undefined,
      note: 'Cars include sedans and hatchbacks.' });
  }
  const sp = d.spread;
  if (sp && sp.labels && sp.cur && sp.prev) {
    out.push({ ...base, id: 'clutch-spread', title: `Used vehicle sale prices across the price range, ${d.label} and a year earlier`, unit: '$', chart: 'bar', cats: sp.labels,
      series: [{ name: sp.prev_label, vals: sp.prev }, { name: sp.cur_label, vals: sp.cur }],
      insight: (i => i < 0 ? undefined : cL(`<b>Median sale: ${cMoney(sp.cur[i])}</b> · ${cMoney(sp.prev[i])} a year earlier`, `<b>Vente médiane : ${cMoney(sp.cur[i])}</b> · ${cMoney(sp.prev[i])} un an plus tôt`))(sp.labels.findIndex(l => /median/i.test(l))),
      note: 'The price at each point of the range of sales: the cheapest tenth of sales sold for this much or less, the median sale is the middle one, and so on.' });
    out.push({ ...base, id: 'clutch-spread-change', title: `Change in sale prices from a year earlier across the price range, ${d.label}`, unit: '%', chart: 'bar', cats: sp.labels,
      series: [{ name: 'Change from a year earlier', vals: sp.cur.map((v, i) => sp.prev[i] ? +((v - sp.prev[i]) / sp.prev[i]).toFixed(4) : null) }], note: '',
      insight: (i => i < 0 ? undefined : cL(`<b>Median sale: ${cSign((sp.cur[i] - sp.prev[i]) / sp.prev[i])}</b> from a year earlier`, `<b>Vente médiane : ${cSign((sp.cur[i] - sp.prev[i]) / sp.prev[i])}</b> sur un an`))(sp.labels.findIndex(l => /median/i.test(l))) });
  }
  const top = (d.models || []).slice(0, 20);
  if (top.length) {
    out.push({ ...base, id: 'clutch-top-share', title: `Top 20 used models by share of sales, ${d.label}`, unit: '%', chart: 'bar', orient: 'h',
      cats: top.map(m => m.model), series: [{ name: 'Share of sales', vals: top.map(m => m.share) }],
      insight: cL(`<b>Top seller: ${cEsc(top[0].model)}</b>, ${fmt(top[0].share, '%')} of sales`, `<b>Plus vendu : ${cEsc(top[0].model)}</b>, ${fmt(top[0].share, '%')} des ventes`), note: 'Share of all used vehicles Clutch sold in the month.' });
    out.push({ ...base, id: 'clutch-top-price', title: `Average selling price of the top 20 used models, ${d.label}`, unit: '$', chart: 'bar', orient: 'h',
      cats: top.map(m => m.model), series: [{ name: 'Average price', vals: top.map(m => m.price) }],
      insight: (x => cL(`<b>Highest: ${cEsc(x.model)} at ${cMoney(x.price)}</b>`, `<b>Plus élevé : ${cEsc(x.model)}, ${cMoney(x.price)}</b>`))([...top].sort((a, b) => b.price - a.price)[0]), note: 'The 20 best-selling models, in order of sales.' });
    const ty = top.filter(m => m.yoy != null);
    if (ty.length) out.push({ ...base, id: 'clutch-top-yoy', title: `Change in the average price of the top 20 used models from a year earlier, ${d.label}`, unit: '%', chart: 'bar', orient: 'h',
      cats: ty.map(m => m.model), series: [{ name: 'Change from a year earlier', vals: ty.map(m => m.yoy) }],
      insight: (k => cL(`<b>${k} of ${ty.length} models</b> sold for less on average than a year earlier`, `<b>${k} modèles sur ${ty.length}</b> se sont vendus moins cher en moyenne qu’un an plus tôt`))(ty.filter(m => m.yoy < 0).length), note: 'Average selling price of each model compared with the same month a year earlier.' });
  }
  for (const b of d.budget || []) {
    const m = /^(cars|suvs|trucks)\s+under\s+(\$[\d,]+)/i.exec(b.tier || ''); if (!m || !b.rows || !b.rows.length) continue;
    const kind = { cars: 'cars', suvs: 'SUVs', trucks: 'trucks' }[m[1].toLowerCase()];
    out.push({ ...base, id: 'clutch-budget-' + m[1].toLowerCase(), title: `Most popular used ${kind} under ${m[2]}, ${d.label}`, unit: '%', chart: 'bar', orient: 'h',
      cats: b.rows.map(r => r.model), series: [{ name: 'Share of sales in the price range', vals: b.rows.map(r => r.share) }],
      insight: cL(`<b>Top pick: ${cEsc(b.rows[0].model)}</b>, ${fmt(b.rows[0].share, '%')} of these sales at ${cMoney(b.rows[0].price)} on average`, `<b>Premier choix : ${cEsc(b.rows[0].model)}</b>, ${fmt(b.rows[0].share, '%')} de ces ventes, à ${cMoney(b.rows[0].price)} en moyenne`),
      note: 'Average prices: ' + b.rows.map(r => `${r.model} ${fmt(r.price, '$', 'full')}`).join(', ') + '.' });
  }
  return out;
}
// the headline average and its changes; older reports that left out the changes get them from the monthly trend
function clutchNational(d, t) {
  const n = { ...(d.national || {}) }, i = t.months.indexOf(d.month);
  if (i >= 0) { if (n.mom == null && i >= 1) n.mom = +(t.vals[i] / t.vals[i - 1] - 1).toFixed(4); if (n.yoy == null && i >= 12) n.yoy = +(t.vals[i] / t.vals[i - 12] - 1).toFixed(4); }
  return n;
}
const CLUTCH_GROUPS = [['National trend', ['clutch-national']], ['The same model, a year apart', ['clutch-same-age']], ['Provinces', ['clutch-provinces', 'clutch-provinces-yoy']],
  ['Body style and region', ['clutch-body-region', 'clutch-body-region-yoy']], ['Across the price range', ['clutch-spread', 'clutch-spread-change']],
  ['Top-selling models', ['clutch-top-share', 'clutch-top-price', 'clutch-top-yoy', 'top50']],
  ['Budget picks', ['clutch-budget-cars', 'clutch-budget-suvs', 'clutch-budget-trucks']]];

// what the page shows right now: the published month (or an earlier one picked), or a draft an admin is previewing
function clutchView() {
  const P = IS_ADMIN && CLUTCH_PREVIEW ? CLUTCH_PREVIEW : null;
  const C = P ? { latest: P.draft, rows: [{ data: P.draft }, ...((CLUTCH && CLUTCH.rows) || []).filter(r => r.data && r.data.month !== P.draft.month)] } : CLUTCH;
  const months = C ? [C.latest, ...C.rows.map(r => r.data)].filter((x, i, a) => x && x.month && a.findIndex(y => y && y.month === x.month) === i).sort((a, b) => b.month.localeCompare(a.month)) : [];
  const chosen = !P && CLUTCH_SEL && months.find(x => x.month === CLUTCH_SEL) || C && C.latest;
  const Csel = C && chosen !== C.latest ? { latest: chosen, rows: C.rows } : C;
  const figs = !C ? [] : P || Csel !== C ? clutchDatasets(Csel).map(frData) : DS.filter(x => x.topic === 'usedprices');
  const byId = Object.fromEntries(figs.map(x => [x.id, x]));
  // the page's sections, in order, each with the charts (and the full models table) it holds
  const groups = !Csel ? [] : CLUTCH_GROUPS.map(([name, ids], i) => ({ id: 'clutch-g' + i, name,
    figs: ids.flatMap(id => id === 'top50' ? ((Csel.latest.models || []).length ? [{ id: 'clutch-top50', title: tr(`All ${Csel.latest.models.length} top-selling used models, ${Csel.latest.label}`) }] : []) : byId[id] ? [byId[id]] : []) })).filter(g => g.figs.length);
  return { P, C, months, Csel, figs, byId, groups };
}
function renderUsedPrices(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow pubeyebrow' }, 'Macro data · Used vehicle prices'), h('h1', {}, 'Used vehicle prices'),
    h('p', {}, 'What used vehicles sell for across Canada each month: the national average, provinces, body styles and the best-selling models, from Clutch’s monthly Used Car Pricing Report.')));
  // an admin previewing a draft sees the page exactly as members will once it is published; earlier months come from the picker
  const { P, C, months, Csel, figs, groups } = clutchView();
  if (P) main.prepend(h('div', { class: 'banner ca-preview', role: 'note', 'data-noi18n': '' }, h('span', {}, h('b', {}, `Preview of the ${P.draft.label} draft. `), 'Members do not see this until you publish it.'),
    h('span', { class: 'chips' }, h('button', { type: 'button', class: 'btn-ask', onclick: async () => { const { error: e } = await SB.rpc('hub_clutch_review', { m: P.month, act: 'publish' }); if (e) return toast('Could not publish: ' + e.message);
      CLUTCH_PREVIEW = null; toast('Published. Members see the new figures now.'); await loadHub(); render(); } }, 'Publish to members'),
      h('button', { type: 'button', class: 'act', onclick: () => { CLUTCH_PREVIEW = null; go('clutch-admin'); } }, 'Back to review'))));
  if (!C || !figs.length) { main.append(h('p', { class: 'empty' }, 'Used vehicle prices are being prepared. Check back shortly.'), pageFoot()); return; }
  const d = Csel.latest, nat = clutchNational(d, clutchTrend(Csel));
  if (!P && months.length > 1) {
    const sel = h('select', { id: 'clutchMonth', onchange: () => { CLUTCH_SEL = sel.value === months[0].month ? null : sel.value; render(); setTimeout(() => { const m = $('#clutchMonth'); if (m) m.focus(); }, 0); } },
      months.map(x => h('option', { value: x.month, selected: x.month === d.month }, LANG === 'fr' ? clutchFrMonth(x.label) : x.label)));
    main.append(h('div', { class: 'ct-month' }, h('label', { for: 'clutchMonth' }, 'Report month'), sel,
      d.month !== months[0].month ? h('span', { class: 'small' }, 'You are looking at an earlier month. The national trend always shows the latest figures.') : null));
  }
  main.append(h('div', { class: 'banner', role: 'note' }, h('span', {}, h('b', {}, 'Source: Clutch. '),
    `Figures from the Clutch Used Car Pricing Report for ${d.label}${d.published ? ', published ' + d.published : ''}, by Clutch Technologies Inc. `, CLUTCH_SCOPE, ' ',
    h('a', { href: d.source_url && /-\d{4}$|20\d\d/.test(d.source_url) ? d.source_url : CLUTCH_REPORT, target: '_blank', rel: 'noopener' }, 'Read Clutch’s report'))));
  const tile = (v, l, s, id) => h('button', { type: 'button', class: 'kpi', onclick: () => { const el = document.getElementById('fig-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
    h('span', { class: 'v', 'data-noi18n': '' }, v), h('span', { class: 'l' }, l), h('span', { class: 's' }, s));
  const sign = v => v == null ? '–' : (v > 0 ? '+' : '') + fmt(v, '%');
  const tiles = [tile(fmt(nat.avg, '$', 'full'), 'Average used vehicle price', d.label, 'clutch-national')];
  if (nat.mom != null) tiles.push(tile(sign(nat.mom), 'Change from the month before', d.label, 'clutch-national'));
  if (nat.yoy != null) tiles.push(tile(sign(nat.yoy), 'Change from a year earlier', d.label, 'clutch-national'));
  const prov = (d.provinces || []).filter(p => p.avg != null).sort((a, b) => b.avg - a.avg);
  const pn = n => LANG === 'fr' ? frStr(n) : n;
  if (prov.length > 1) tiles.push(tile(fmt(prov[0].avg, '$', 'full'), 'Highest provincial average', pn(prov[0].name), 'clutch-provinces'), tile(fmt(prov.at(-1).avg, '$', 'full'), 'Lowest provincial average', pn(prov.at(-1).name), 'clutch-provinces'));
  const best = (d.models || [])[0];
  if (best && best.share != null) tiles.push(tile(fmt(best.share, '%'), 'Best-selling used model, share of sales', best.model, 'clutch-top-share'));
  main.append(h('div', { class: 'kpis' }, tiles));
  for (const g of groups) {
    main.append(h('h2', { class: 'sec-h econ-h', id: g.id }, g.name, h('span', { class: 'count', 'data-noi18n': '' }, ' ' + g.figs.length)));
    for (const ds of g.figs) main.append(ds.id === 'clutch-top50' ? clutchTop50(d) : card(ds));
  }
  main.append(pageFoot());
}

// every top-selling model Clutch lists (usually 50), as a table with a CSV download
function clutchTop50(d) {
  const ms = d.models || [], sign = v => v == null ? '\u2014' : (v > 0 ? '+' : '') + fmt(v, '%');
  const title = `All ${ms.length} top-selling used models, ${d.label}`;
  const csv = () => {
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const lines = [`# ${title}`, `# Source: ${clutchSource(d)}`, ['Rank', 'Model', 'Share of sales', 'Average price', 'Change from the month before', 'Change from a year earlier'].join(','),
      ...ms.map((m, i) => [i + 1, m.model, m.share, m.price, m.mom, m.yoy].map(q).join(','))];
    const a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: `clutch-top-models-${d.month}.csv` }); document.body.append(a); a.click(); a.remove();
    usageTrack('chart_csv', 'clutch-top50');
  };
  return h('article', { class: 'card ct-top', id: 'fig-clutch-top50' },
    h('div', { class: 'card-h' }, h('span', { class: 'ref' }, 'Used vehicle prices'), h('h2', {}, title)),
    h('div', { class: 'ct-scroll', tabindex: '0', role: 'region', 'aria-label': title },
      h('table', { class: 'ct-table' }, h('thead', {}, h('tr', {}, ['#', 'Model', 'Share of sales', 'Average price', 'Change from the month before', 'Change from a year earlier'].map((x, i) => h('th', { scope: 'col', class: i > 1 ? 'num' : null }, x)))),
        h('tbody', { 'data-noi18n': '' }, ms.map((m, i) => h('tr', {}, h('td', { class: 'num' }, String(i + 1)), h('td', {}, m.model), h('td', { class: 'num' }, fmt(m.share, '%')),
          h('td', { class: 'num' }, fmt(m.price, '$', 'full')), h('td', { class: 'num' }, sign(m.mom)), h('td', { class: 'num' }, sign(m.yoy))))))),
    h('div', { class: 'card-f' }, h('span', { class: 'small' }, h('span', { 'data-noi18n': '' }, (LANG === 'fr' ? 'Source : ' + frText(clutchSource(d)) : 'Source: ' + clutchSource(d)) + '. '), h('span', {}, 'Share of all used vehicles Clutch sold in the month. A dash means no figure for the earlier month.')),
      h('button', { type: 'button', class: 'act', onclick: csv }, 'Download CSV')));
}

/* ----- admin: review and publish what the daily check found (admin pages stay in English) ----- */
const CA = { data: null, busy: false };
async function renderClutchAdmin(main) {
  CLUTCH_PREVIEW = null;
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Admin'), h('h1', {}, 'Used vehicle prices'),
    h('p', {}, 'Every morning the hub reads Clutch’s Used Car Pricing Report. When Clutch publishes a new month, or changes the figures for a month already in the hub, they are saved here as a draft. Members see nothing until you publish it.')));
  const body = h('div', { class: 'ca-admin' }, h('p', { class: 'gate-muted', role: 'status' }, 'Loading…'));
  main.append(body);
  const { data, error } = await SB.rpc('hub_clutch_admin');
  if (current !== 'clutch-admin') return;
  if (error) { body.replaceChildren(h('p', { class: 'err' }, 'Could not load: ' + error.message)); return; }
  CA.data = data;
  const redraw = () => { if (current === 'clutch-admin') render(); };
  const money = v => v == null ? '–' : '$' + Math.round(v).toLocaleString('en-CA');
  const pc = v => v == null ? '–' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
  const when = s => s ? new Date(s).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const act = async (month, a, label) => {
    if (a !== 'publish' && !confirm(`${label} ${month.slice(0, 7)}?`)) return;
    const { error: e } = await SB.rpc('hub_clutch_review', { m: month, act: a });
    if (e) return toast('Could not save: ' + e.message);
    toast(a === 'publish' ? 'Published. Members see the new figures now.' : 'Done.');
    await loadClutch(); await loadHub(); redraw();
  };
  const check = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
    check.disabled = true; check.textContent = 'Checking Clutch…';
    const { data: r, error: e } = await SB.functions.invoke('clutch-watch', { body: { force: true } });
    if (e || !r || r.error) toast('The check did not finish: ' + ((r && r.error) || (e && e.message) || 'unknown error'));
    else toast(r.changed ? `Draft saved for ${r.month}.` : `No change: ${r.month} is already up to date.`);
    redraw(); } }, 'Check Clutch now');
  const facts = x => {
    const rows = [['National average', money(x.national && x.national.avg)], ['Change from the month before', pc(x.national && x.national.mom)], ['Change from a year earlier', pc(x.national && x.national.yoy)],
      ['Monthly trend', x.trend ? `${x.trend.months.length} months, ${clutchPeriod(x.trend.months[0])} to ${clutchPeriod(x.trend.months.at(-1))}` : 'not found'],
      ['Provinces', (x.provinces || []).length ? (x.provinces || []).map(p => `${p.name} ${money(p.avg)}`).join(' · ') : 'not found'],
      ['Body style by region', (x.regions || []).length ? `${x.regions.length} rows` : 'not found'],
      ['Same model, a year apart', x.same_age ? `${x.same_age.labels.length} models` : 'not found'],
      ['Price range', x.spread ? `${x.spread.labels.length} points, ${x.spread.prev_label} and ${x.spread.cur_label}` : 'not found'],
      ['Top-selling models', (x.models || []).length ? `${x.models.length} models, first: ${x.models[0].model} ${money(x.models[0].price)}` : 'not found'],
      ['Budget picks', (x.budget || []).length ? x.budget.map(b => b.tier).join(', ') : 'not found'],
      ['Clutch published', x.published || '–']];
    return h('table', { class: 'us-table ca-facts' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v)))));
  };
  const months = data.months || [];
  const drafts = months.filter(m => m.draft), live = months.filter(m => m.data);
  const parts = [h('div', { class: 'ca-bar' }, check, h('span', { class: 'small' }, 'The check runs by itself every day at 5:43 a.m. Eastern.'))];
  parts.push(h('h2', { class: 'sec-h' }, 'Waiting for review'));
  if (drafts.length > 1) parts.push(h('p', {}, h('button', { type: 'button', class: 'act', onclick: async () => {
    if (!confirm(`Publish all ${drafts.length} waiting months to members?`)) return;
    for (const m of drafts) { const { error: e } = await SB.rpc('hub_clutch_review', { m: m.month, act: 'publish' }); if (e) return toast(`Stopped at ${m.draft.label}: ${e.message}`); }
    toast(`Published ${drafts.length} months.`); await loadHub(); redraw(); } }, `Publish all ${drafts.length} waiting months`)));
  if (!drafts.length) parts.push(h('p', { class: 'small' }, 'Nothing is waiting. New figures appear here the morning after Clutch publishes them.'));
  for (const m of drafts) {
    const x = m.draft, revised = !!m.data;
    parts.push(h('section', { class: 'panel ca-draft' },
      h('h3', {}, `${x.label}: ${revised ? 'Clutch changed figures already in the hub' : 'new month'}`),
      h('p', { class: 'small' }, `Found ${when(m.draft_at)} \u00b7 `, h('a', { href: x.source_url || m.source_url, target: '_blank', rel: 'noopener' }, 'Open Clutch’s page'), ' to compare.'),
      (m.warnings || []).length ? h('div', { class: 'banner', role: 'note' }, h('span', {}, h('b', {}, 'Not found on the page: '), m.warnings.join('; ') + '. Those charts will not show for this month.')) : null,
      revised ? h('p', { class: 'small' }, `Now in the hub: national average ${money(m.data.national && m.data.national.avg)}. In the draft: ${money(x.national && x.national.avg)}.`) : null,
      facts(x),
      h('div', { class: 'chips' }, h('button', { type: 'button', class: 'act ca-prev', onclick: () => { CLUTCH_PREVIEW = { month: m.month, draft: x }; go('usedprices'); } }, 'Preview the full page'),
        h('button', { type: 'button', class: 'btn-ask', onclick: () => act(m.month, 'publish', 'Publish') }, 'Publish to members'),
        h('button', { type: 'button', class: 'act', onclick: () => act(m.month, 'discard', 'Discard the draft for') }, 'Discard draft'))));
  }
  parts.push(h('h2', { class: 'sec-h' }, 'Published'));
  if (!live.length) parts.push(h('p', { class: 'small' }, 'No month is published yet.'));
  else parts.push(h('table', { class: 'us-table' }, h('thead', {}, h('tr', {}, ['Month', 'National average', 'Published', 'By', ''].map(x => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, live.map(m => h('tr', {}, h('td', {}, m.data.label), h('td', {}, money(m.data.national && m.data.national.avg)), h('td', {}, when(m.published_at)), h('td', {}, m.published_by || ''),
      h('td', {}, h('button', { type: 'button', class: 'linkbtn', onclick: () => act(m.month, 'unpublish', 'Take down') }, 'Take down')))))));
  parts.push(h('h2', { class: 'sec-h' }, 'Recent checks'));
  parts.push(h('table', { class: 'us-table' }, h('thead', {}, h('tr', {}, ['When', 'Result', ''].map(x => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, (data.log || []).map(l => h('tr', {}, h('td', {}, when(l.ran_at)), h('td', {}, l.ok ? 'OK' : 'Problem'), h('td', {}, l.msg || ''))))));
  body.replaceChildren(...parts);
}

/* ----- French for the member-facing parts (admin stays in English) ----- */
Object.assign(FRD, {
  'Used vehicle prices': 'Prix des véhicules d’occasion', 'Average used vehicle selling price, Canada': 'Prix de vente moyen des véhicules d’occasion, Canada',
  'National average': 'Moyenne nationale', 'Average price': 'Prix moyen', 'Change from a year earlier': 'Variation sur un an', 'Share of sales': 'Part des ventes',
  'Share of sales in the price range': 'Part des ventes dans la fourchette de prix', 'Change, same age and mileage': 'Variation, même âge et même kilométrage',
  'Cheapest 10%': '10 % les moins chers', 'Lower quarter': 'Quart inférieur', 'Median sale': 'Vente médiane', 'Upper quarter': 'Quart supérieur', 'Top 10%': '10 % les plus chers', 'Top 5%': '5 % les plus chers', 'SUV': 'VUS', 'Car': 'Voiture', 'Truck': 'Camionnette', 'Atlantic': 'Atlantique',
});
const CLUTCH_FR_MON = { January: 'janvier', February: 'février', March: 'mars', April: 'avril', May: 'mai', June: 'juin', July: 'juillet', August: 'août', September: 'septembre', October: 'octobre', November: 'novembre', December: 'décembre' };
const clutchFrMonth = s => String(s).replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b/g, (_, m, y) => `${CLUTCH_FR_MON[m]} ${y}`);
const CLUTCH_FR_KIND = { cars: 'voitures', SUVs: 'VUS', trucks: 'camionnettes' };
FRD_RX.push(
  [/^Average used vehicle selling price by province, (.+)$/, m => `Prix de vente moyen des véhicules d’occasion par province, ${clutchFrMonth(m[1])}`],
  [/^Change in the average used vehicle price from a year earlier, by province, (.+)$/, m => `Variation sur un an du prix moyen des véhicules d’occasion, par province, ${clutchFrMonth(m[1])}`],
  [/^Average used vehicle selling price by body style and region, (.+)$/, m => `Prix de vente moyen des véhicules d’occasion par type de carrosserie et région, ${clutchFrMonth(m[1])}`],
  [/^Change in used vehicle prices from a year earlier, by body style and region, (.+)$/, m => `Variation sur un an des prix des véhicules d’occasion, par type de carrosserie et région, ${clutchFrMonth(m[1])}`],
  [/^Price change from a year earlier for the same model at the same age and mileage, (.+)$/, m => `Variation de prix sur un an pour le même modèle au même âge et au même kilométrage, ${clutchFrMonth(m[1])}`],
  [/^Used vehicle sale prices across the price range, (.+) and a year earlier$/, m => `Prix de vente des véhicules d’occasion dans l’ensemble de la fourchette de prix, ${clutchFrMonth(m[1])} et un an plus tôt`],
  [/^Change in sale prices from a year earlier across the price range, (.+)$/, m => `Variation sur un an des prix de vente dans l’ensemble de la fourchette de prix, ${clutchFrMonth(m[1])}`],
  [/^All (\d+) top-selling used models, (.+)$/, m => `Les ${m[1]} modèles d’occasion les plus vendus, ${clutchFrMonth(m[2])}`],
  [/^Top 20 used models by share of sales, (.+)$/, m => `Les 20 modèles d’occasion les plus vendus, part des ventes, ${clutchFrMonth(m[1])}`],
  [/^Average selling price of the top 20 used models, (.+)$/, m => `Prix de vente moyen des 20 modèles d’occasion les plus vendus, ${clutchFrMonth(m[1])}`],
  [/^Change in the average price of the top 20 used models from a year earlier, (.+)$/, m => `Variation sur un an du prix moyen des 20 modèles d’occasion les plus vendus, ${clutchFrMonth(m[1])}`],
  [/^Most popular used (cars|SUVs|trucks) under \$([\d,]+), (.+)$/, m => `${{ cars: 'Voitures', SUVs: 'VUS', trucks: 'Camionnettes' }[m[1]]} d’occasion les plus populaires à moins de ${m[2].replace(/,/g, ' ')} $, ${clutchFrMonth(m[3])}`]);
FRD_PARTS.push(
  [CLUTCH_SCOPE, 'Ventes au détail de Clutch de véhicules d’occasion de l’année modèle 2016 ou plus récente ayant moins de 200 000 km, partout au Canada. Les prix sont le prix demandé moyen au moment de la vente. Il s’agit des ventes d’un seul détaillant, et non de l’ensemble du marché des véhicules d’occasion.'],
  ['Pricing in smaller provinces can be swayed by a few sales, so their monthly moves are larger.', 'Dans les petites provinces, quelques ventes peuvent influer sur les prix; leurs variations mensuelles sont donc plus fortes.'],
  ['Cars include sedans and hatchbacks. Atlantic is New Brunswick, Newfoundland and Labrador, Nova Scotia and Prince Edward Island.', 'Les voitures comprennent les berlines et les voitures à hayon. L’Atlantique regroupe le Nouveau-Brunswick, Terre-Neuve-et-Labrador, la Nouvelle-Écosse et l’Île-du-Prince-Édouard.'],
  ['Cars include sedans and hatchbacks.', 'Les voitures comprennent les berlines et les voitures à hayon.'],
  ['Share of all used vehicles Clutch sold in the month.', 'Part de tous les véhicules d’occasion vendus par Clutch au cours du mois.'],
  ['The 20 best-selling models, in order of sales.', 'Les 20 modèles les plus vendus, par ordre de ventes.'],
  ['Average selling price of each model compared with the same month a year earlier.', 'Prix de vente moyen de chaque modèle comparé au même mois de l’année précédente.'],
  ['Average prices: ', 'Prix moyens : '],
  ['The best-selling models, each compared with the same model at the same age and in the same 20,000 km mileage band a year earlier, weighted by this month’s sales. This takes out the effect of a different mix of models and model years.',
    'Les modèles les plus vendus, chacun comparé au même modèle au même âge et dans la même tranche de kilométrage de 20\u00a0000\u00a0km un an plus tôt, pondéré selon les ventes du mois. Cela élimine l’effet d’une composition différente de modèles et d’années modèles.'],
  ['The price at each point of the range of sales: the cheapest tenth of sales sold for this much or less, the median sale is the middle one, and so on.',
    'Le prix à chaque point de la fourchette des ventes : le dixième des ventes le moins cher s’est vendu à ce prix ou moins, la vente médiane est celle du milieu, et ainsi de suite.'],
  ['Clutch Used Car Pricing Report', 'rapport sur les prix des voitures d’occasion de Clutch (Clutch Used Car Pricing Report)']);
Object.assign(FR, {
  'Used vehicle prices': 'Prix des véhicules d’occasion', 'Macro data · Used vehicle prices': 'Données macro · Prix des véhicules d’occasion',
  'What used vehicles sell for across Canada each month: the national average, provinces, body styles and the best-selling models, from Clutch’s monthly Used Car Pricing Report.':
    'Le prix de vente des véhicules d’occasion au Canada chaque mois : la moyenne nationale, les provinces, les types de carrosserie et les modèles les plus vendus, selon le rapport mensuel de Clutch sur les prix des voitures d’occasion.',
  'Used vehicle prices are being prepared. Check back shortly.': 'Les prix des véhicules d’occasion sont en préparation. Revenez bientôt.',
  'Source: Clutch.': 'Source : Clutch.', 'Read Clutch’s report': 'Lire le rapport de Clutch (en anglais)',
  'Average used vehicle price': 'Prix moyen d’un véhicule d’occasion', 'Change from the month before': 'Variation sur un mois', 'Change from a year earlier': 'Variation sur un an',
  'Highest provincial average': 'Moyenne provinciale la plus élevée', 'Best-selling used model, share of sales': 'Modèle d’occasion le plus vendu, part des ventes', 'Lowest provincial average': 'Moyenne provinciale la plus basse',
  'Share of all used vehicles Clutch sold in the month. A dash means no figure for the earlier month.': 'Part de tous les véhicules d’occasion vendus par Clutch au cours du mois. Un tiret signifie qu’il n’y a pas de donnée pour le mois précédent.',
  'Report month': 'Mois du rapport', 'You are looking at an earlier month. The national trend always shows the latest figures.': 'Vous consultez un mois antérieur. La tendance nationale présente toujours les données les plus récentes.',
  'National trend': 'Tendance nationale', 'The same model, a year apart': 'Le même modèle, à un an d’intervalle', 'Across the price range': 'Dans l’ensemble de la fourchette de prix',
  '#': '#', 'Model': 'Modèle', 'Share of sales': 'Part des ventes', 'Average price': 'Prix moyen', 'Download CSV': 'Télécharger le CSV', 'Provinces': 'Provinces', 'Body style and region': 'Type de carrosserie et région', 'Top-selling models': 'Modèles les plus vendus', 'Budget picks': 'Choix économiques',
  [CLUTCH_SCOPE]: 'Ventes au détail de Clutch de véhicules d’occasion de l’année modèle 2016 ou plus récente ayant moins de 200 000 km, partout au Canada. Les prix sont le prix demandé moyen au moment de la vente. Il s’agit des ventes d’un seul détaillant, et non de l’ensemble du marché des véhicules d’occasion.',
  'Used vehicle prices: © Clutch Technologies Inc., from the Clutch Used Car Pricing Report. Clutch’s own retail sales; not the whole used vehicle market.':
    'Prix des véhicules d’occasion : © Clutch Technologies Inc., d’après le rapport de Clutch sur les prix des voitures d’occasion. Ventes au détail de Clutch seulement; pas l’ensemble du marché des véhicules d’occasion.',
});
FR_RX.push([/^Figures from the Clutch Used Car Pricing Report for ([A-Z][a-z]+ \d{4})(?:, published ([A-Z][a-z]+) (\d{1,2}), (\d{4}))?, by Clutch Technologies Inc\.$/,
  m => `Données du rapport de Clutch Technologies Inc. sur les prix des voitures d’occasion pour ${clutchFrMonth(m[1])}${m[2] ? `, publié le ${m[3]} ${clutchFrMonth(m[2] + ' ' + m[4]).replace(/ \d{4}$/, '')} ${m[4]}` : ''}.`]);
FR_RX.push([/^All (\d+) top-selling used models, (.+)$/, m => `Les ${m[1]} modèles d’occasion les plus vendus, ${clutchFrMonth(m[2])}`]);
FR_RX.push([/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, m => clutchFrMonth(m[0])]);

{ const drawPage = render;   // a draft preview ends as soon as the admin goes to another page
  render = function () { if (CLUTCH_PREVIEW && current !== 'usedprices') CLUTCH_PREVIEW = null; return drawPage.apply(this, arguments); }; }
