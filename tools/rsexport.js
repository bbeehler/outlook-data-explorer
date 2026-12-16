/* ---------- Report Studio export: PDF and PowerPoint ----------
   Both files are built in the person's browser from the same page plan, on 16:9 pages (13.333 x 7.5 in).
   Every page carries AIA Canada's short distribution notice and who the report was prepared for; each chart and table carries its source;
   the last page lists every source and the terms of use. None of that can be edited or removed by the person building the report.

   PLACEHOLDER TERMS: RS_TERMS below is working text written for launch testing. Replace it with wording approved by AIA Canada before
   export is opened to members. The logo is the supplied reverse file (white wordmark, red leaf) and is only ever placed on dark blue. */
const RS_TERMS = {
  en: {
    short: '© AIA Canada. Prepared for the internal use of the person named. Not for resale or redistribution.',
    full: 'This report was built in the AIA Canada Research Hub for the internal use of the person named on the cover. The data, charts and tables in it belong to AIA Canada and its data providers. They may not be sold, resold, republished or distributed outside your organization, in whole or in part, without written permission from AIA Canada. Each chart and table shows the data as it stood on the date it was collected; figures may have been revised since. Headings, captions and commentary were added by the person who built the report and are not the views of AIA Canada. AIA Canada makes no warranty as to the accuracy or completeness of this information.',
  },
  fr: {
    short: '© AIA Canada. Préparé pour l’usage interne de la personne nommée. Revente et redistribution interdites.',
    full: 'Ce rapport a été créé dans le Portail de recherche de l’AIA Canada pour l’usage interne de la personne nommée en couverture. Les données, graphiques et tableaux qu’il contient appartiennent à l’AIA Canada et à ses fournisseurs de données. Ils ne peuvent être vendus, revendus, republiés ni distribués à l’extérieur de votre organisation, en tout ou en partie, sans l’autorisation écrite de l’AIA Canada. Chaque graphique et tableau présente les données telles qu’elles étaient à la date de leur collecte; les chiffres peuvent avoir été révisés depuis. Les titres, légendes et commentaires ont été ajoutés par la personne qui a créé le rapport et ne reflètent pas l’opinion de l’AIA Canada. AIA Canada ne garantit ni l’exactitude ni l’exhaustivité de ces renseignements.',
  },
};
const RSX = { W: 13.333, H: 7.5, navy: '192b56', red: 'e21c47', sky: '84c8e3', tint: 'f2f7fa', ink: '192b56', ink2: '3d4c6e', muted: '5f6b85', line: 'd5dde8', white: 'ffffff',
  logoRatio: 1200 / 1289, pxPerIn: 88 };
const rsTerms = () => RS_TERMS[LANG === 'fr' ? 'fr' : 'en'];
const rsToday = () => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date());
function rsLoadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load ' + src)); document.head.append(s); }); }
function rsHex(c) { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#000'; x.fillStyle = c || '#000'; const v = x.fillStyle; if (v[0] === '#') return v.slice(1, 7); const m = v.match(/\d+/g) || [0, 0, 0]; return m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join(''); }
// which of the hub's standing notices apply to a collected figure
const rsOrigin = snap => snap.src || (/^CARFAX Canada/.test(snap.source || '') ? 'carfax' : /Clutch Technologies/.test(snap.source || '') ? 'clutch' : /Statistics Canada|Statistique Canada|Bank of Canada|Banque du Canada/.test(snap.source || '') ? 'macro' : /^(Outlook|Perspectives)|S&P|IMR|EY\b|Ernst/.test((snap.ref || '') + ' ' + (snap.source || '')) ? 'outlook' : 'report');
const RS_NOTICES = {
  outlook: ['Outlook Study: © 2024 AIA Canada. Data tool prepared with Ernst & Young LLP. Figures rely on unaudited data from proprietary and public sources and may be revised. AIA Canada and EY make no warranty as to accuracy or completeness.',
    'S&P Global Mobility materials are the copyrighted property of S&P Global Mobility, represent its data and opinions as of original publication, and should not be used for financial or investment purposes. Replacement rates © IMR Inc. All rights reserved.'],
  report: ['Research reports: © AIA Canada. Charts are built from the figures in each published report; see the full report for methodology and sample details. Member resource: do not redistribute.'],
  macro: ['Economic data: Statistics Canada (Statistics Canada Open Licence) and the Bank of Canada. Adapted by AIA Canada; this does not constitute an endorsement by Statistics Canada or the Bank of Canada.'],
  carfax: ['CARFAX Market Insights: \u00a9 CARFAX Canada, from the CARFAX Canada Used Vehicle Market Insights report.'],
  clutch: ['Used vehicle prices: \u00a9 Clutch Technologies Inc., from the Clutch Used Car Pricing Report. Clutch\u2019s own retail sales; not the whole used vehicle market.'],
};

/* ----- text helpers shared by both formats ----- */
// rough fit: how many characters of a given point size fit a box (used to trim text for PowerPoint, where nothing can be measured)
function rsFit(s, w, hgt, size, lines) {
  s = String(s == null ? '' : s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const perLine = Math.max(8, Math.floor(w / (size * 0.50 / 72))), maxLines = lines || Math.max(1, Math.floor(hgt / (size * 1.22 / 72)));
  let used = 0, out = '';
  for (const para of s.split('\n')) { const need = Math.max(1, Math.ceil(para.length / perLine)); if (used + need > maxLines) { const room = (maxLines - used) * perLine - 1; if (room > 3) out += (out ? '\n' : '') + para.slice(0, room).replace(/\s+\S*$/, '') + '…'; else if (out && !out.endsWith('…')) out += '…'; return out; } out += (out ? '\n' : '') + para; used += need; }
  return out;
}
// the standard PDF fonts only cover Latin-1, so typographic characters are swapped for plain ones
const rsPdfSafe = s => String(s == null ? '' : s).replace(/[‘’′]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[    ]/g, ' ')
  .replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/•/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/↑/g, '^').replace(/[^\x09\x0a\x20-\xff]/g, '?');

/* ----- two back ends with the same drawing calls (inches, hex colours without #) ----- */
function rsPdfOut(jsPDF) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'in', format: [RSX.W, RSX.H], compress: true });
  let first = true;
  const rgb = hex => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  const o = {
    page(bg) { if (!first) doc.addPage([RSX.W, RSX.H], 'landscape'); first = false; if (bg && bg !== RSX.white) o.rect(0, 0, RSX.W, RSX.H, bg); },
    rect(x, y, w, hgt, hex) { doc.setFillColor(...rgb(hex)); doc.rect(x, y, w, hgt, 'F'); },
    line(x1, y1, x2, y2, hex) { doc.setDrawColor(...rgb(hex)); doc.setLineWidth(0.008); doc.line(x1, y1, x2, y2); },
    text(s, x, y, w, hgt, p = {}) {
      s = rsPdfSafe(s); if (!s) return;
      const size = p.size || 11, lh = size * 1.22 / 72;
      doc.setFont('helvetica', p.bold ? (p.italic ? 'bolditalic' : 'bold') : p.italic ? 'italic' : 'normal'); doc.setFontSize(size); doc.setTextColor(...rgb(p.color || RSX.ink));
      let lines = doc.splitTextToSize(s, w); const max = p.lines || Math.max(1, Math.floor((hgt + 0.02) / lh));
      if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = lines[max - 1].replace(/\s+\S*$/, '') + '...'; }
      const block = lines.length * lh, top = p.valign === 'middle' ? y + (hgt - block) / 2 : p.valign === 'bottom' ? y + hgt - block : y;
      const ax = p.align === 'right' ? x + w : p.align === 'center' ? x + w / 2 : x;
      lines.forEach((ln, i) => doc.text(ln, ax, top + size * 0.82 / 72 + i * lh, { align: p.align || 'left' }));
    },
    image(data, x, y, w, hgt) { doc.addImage(data, 'PNG', x, y, w, hgt, undefined, 'FAST'); },
    legend(items, x, y, w, hgt) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const lh = 0.2; let cx = x, cy = y;
      for (const it of items) { const name = rsPdfSafe(it.name), tw = doc.getTextWidth(name) + 0.34;
        if (cx + tw > x + w && cx > x) { cx = x; cy += lh; if (cy + lh > y + hgt + 0.01) return; }
        doc.setFillColor(...rgb(it.color)); doc.rect(cx, cy + 0.045, 0.11, 0.11, 'F'); doc.setTextColor(...rgb(RSX.ink2)); doc.text(name, cx + 0.16, cy + 0.14); cx += tw; }
    },
    table(head, rows, num, x, y, w, rh, size) {
      const n = head.length, first = n > 1 ? Math.max(0.22, Math.min(0.42, 1.6 / n)) * w : w, cw = head.map((_, i) => i === 0 ? first : (w - first) / (n - 1));
      const xs = cw.reduce((a, c) => [...a, a[a.length - 1] + c], [x]);
      o.rect(x, y, w, rh, RSX.tint);
      const cell = (v, i, yy, bold) => o.text(v, xs[i] + 0.06, yy, cw[i] - 0.12, rh, { size, bold, color: bold ? RSX.ink : RSX.ink2, lines: 1, valign: 'middle', align: i > 0 && num[i] ? 'right' : 'left' });
      head.forEach((v, i) => cell(v, i, y, true));
      rows.forEach((r, k) => { const yy = y + rh * (k + 1); r.forEach((v, i) => cell(v, i, yy, i === 0)); o.line(x, yy + rh, x + w, yy + rh, RSX.line); });
      o.line(x, y + rh, x + w, y + rh, RSX.ink);
    },
    save(name) { doc.save(name + '.pdf'); },
  };
  return o;
}
function rsPptOut(PptxGenJS, meta) {
  const ppt = new PptxGenJS(); ppt.defineLayout({ name: 'RS', width: RSX.W, height: RSX.H }); ppt.layout = 'RS';
  ppt.title = meta.title; ppt.author = meta.who; ppt.company = 'AIA Canada';
  let sl = null; const F = 'Arial';
  const o = {
    page(bg) { sl = ppt.addSlide(); sl.background = { color: bg || RSX.white }; },
    rect(x, y, w, hgt, hex) { sl.addShape(ppt.ShapeType.rect, { x, y, w, h: hgt, fill: { color: hex }, line: { color: hex, width: 0 } }); },
    line(x1, y1, x2, y2, hex) { sl.addShape(ppt.ShapeType.line, { x: x1, y: y1, w: x2 - x1, h: y2 - y1, line: { color: hex, width: 0.5 } }); },
    text(s, x, y, w, hgt, p = {}) {
      const size = p.size || 11; s = rsFit(s, w, hgt, size, p.lines); if (!s) return;
      const base = { fontFace: F, fontSize: size, bold: !!p.bold, italic: !!p.italic, color: p.color || RSX.ink };
      const paras = s.split(/\n{2,}/);   // a blank line between paragraphs becomes space after the paragraph
      const body = paras.length > 1 ? paras.map((t, k) => ({ text: t, options: { ...base, breakLine: k < paras.length - 1, paraSpaceAfter: k < paras.length - 1 ? Math.round(size * 0.9) : 0 } })) : s;
      sl.addText(body, { x, y, w, h: hgt, ...base, align: p.align || 'left', valign: p.valign === 'middle' ? 'middle' : p.valign === 'bottom' ? 'bottom' : 'top', margin: 0, paraSpaceAfter: 0 });
    },
    image(data, x, y, w, hgt) { sl.addImage({ data, x, y, w, h: hgt }); },
    legend(items, x, y, w, hgt) {
      const runs = []; for (const it of items) { runs.push({ text: '■ ', options: { color: it.color, fontSize: 9, fontFace: F } }); runs.push({ text: it.name + '     ', options: { color: RSX.ink2, fontSize: 9, fontFace: F } }); }
      sl.addText(runs, { x, y, w, h: hgt, margin: 0, valign: 'top' });
    },
    table(head, rows, num, x, y, w, rh, size) {
      const n = head.length, first = n > 1 ? Math.max(0.22, Math.min(0.42, 1.6 / n)) * w : w, cw = head.map((_, i) => i === 0 ? first : (w - first) / (n - 1));
      const cut = (v, i) => rsFit(v, cw[i] - 0.12, rh, size, 1);
      const bd = [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.5, color: RSX.line }, { type: 'none' }];
      const data = [head.map((v, i) => ({ text: cut(v, i), options: { bold: true, color: RSX.ink, fill: { color: RSX.tint }, align: i > 0 && num[i] ? 'right' : 'left', border: [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 1, color: RSX.ink }, { type: 'none' }] } })),
        ...rows.map(r => r.map((v, i) => ({ text: cut(v, i), options: { bold: i === 0, color: i === 0 ? RSX.ink : RSX.ink2, align: i > 0 && num[i] ? 'right' : 'left', border: bd } })))];
      sl.addTable(data, { x, y, w, colW: cw, rowH: rh, fontFace: F, fontSize: size, valign: 'middle', margin: [0, 0.06, 0, 0.06] });
    },
    save(name) { return ppt.writeFile({ fileName: name + '.pptx' }); },
  };
  return o;
}

/* ----- a chart drawn off screen in the light theme, as a picture ----- */
async function rsChartImage(snap, wIn, hIn) {
  const W = Math.round(wIn * RSX.pxPerIn), Hh = Math.round(hIn * RSX.pxPerIn);
  const box = h('div', { style: `position:fixed;left:-30000px;top:0;width:${W}px;height:${Hh}px;background:#fff` }, h('canvas'));
  document.body.append(box);
  const cv = box.firstChild;
  try {
    drawChart(cv, snap, { cats: snap.cats || [], series: (snap.series || []).map(x => ({ ...x })), all: (snap.series || []).map(x => x.name) });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return cv.toDataURL('image/png');
  } finally { try { freeChart(cv); } catch (e) { /* already gone */ } box.remove(); }
}

/* ----- the page plan: one entry per exported page ----- */
function rsPlan(rep) {
  const plan = [{ kind: 'cover' }];
  for (const p of rep.pages || []) {
    const items = (p.items || []).filter(Boolean);
    if (p.layout === 'divider') plan.push({ kind: 'divider', heading: p.heading || '' });
    else if (p.layout === 'text') { if ((p.text || '').trim() || (p.heading || '').trim()) plan.push({ kind: 'text', heading: p.heading || '', text: p.text || '' }); }
    else if (p.layout === 'table') {
      const it = items[0]; if (!it) continue;
      const per = 15, rows = it.snap.rows || [], n = Math.max(1, Math.ceil(rows.length / per));
      for (let k = 0; k < n; k++) plan.push({ kind: 'table', heading: p.heading || '', item: it, rows: rows.slice(k * per, (k + 1) * per), part: k, parts: n });
    }
    else if (items.length || (p.text || '').trim()) plan.push({ kind: p.layout, heading: p.heading || '', items, text: p.text || '' });
  }
  plan.push({ kind: 'terms' });
  return plan;
}

async function rsExport(kind) {
  const rep = rsReport(); if (!rep) return;
  usageTrack('builder_export', kind);
  if (RS.state === 'Saving…') await rsSave();
  const veil = h('div', { class: 'rs-veil', role: 'status' }, h('div', {}, tr(kind === 'pdf' ? 'Building your PDF…' : 'Building your PowerPoint…')));
  document.body.append(veil);
  const root = document.documentElement, hadTheme = root.getAttribute('data-theme'), anim = Chart.defaults.animation, dpr = Chart.defaults.devicePixelRatio;
  try {
    await new Promise(r => setTimeout(r, 30));   // let the message paint
    if (kind === 'pdf') { if (!(window.jspdf && window.jspdf.jsPDF)) await rsLoadScript('assets/vendor/jspdf-2.5.2.umd.min.js'); }
    else if (!window.PptxGenJS) await rsLoadScript('assets/vendor/pptxgen-3.12.0.bundle.js');
    const logo = await fetch('assets/aia-canada-reverse.png').then(r => { if (!r.ok) throw new Error('logo'); return r.blob(); }).then(b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); }));
    // charts are drawn in the light theme, without animation, at a fixed sharpness, whatever the screen is set to
    root.setAttribute('data-theme', 'light'); Chart.defaults.animation = false; Chart.defaults.devicePixelRatio = 2.5;
    const who = rsEmail(), date = rsToday(), T = rsTerms(), title = (rep.title || '').trim() || tr('Untitled report');
    const out = kind === 'pdf' ? rsPdfOut(window.jspdf.jsPDF) : rsPptOut(window.PptxGenJS, { title, who });
    const plan = rsPlan(rep), N = plan.length;
    const prepared = `${tr('Prepared for')} ${who} · ${date}`;
    const edge = () => out.rect(0, 0, 0.19, RSX.H, RSX.red);
    const logoAt = (x, y, hgt) => out.image(logo, x, y, hgt * RSX.logoRatio, hgt);
    const footer = (n) => {   // dark-blue band: logo, the short notice, who it was prepared for
      out.rect(0, 6.7, RSX.W, 0.8, RSX.navy); edge(); logoAt(0.5, 6.85, 0.5);
      out.text(T.short, 1.3, 6.85, 7.6, 0.5, { size: 8, color: RSX.white, valign: 'middle', lines: 2 });
      out.text(`${prepared} · ${n} / ${N}`, 9.1, 6.85, 3.85, 0.5, { size: 8, color: RSX.sky, valign: 'middle', align: 'right', lines: 2 });
    };
    const heading = s => { if (s) out.text(s, 0.6, 0.35, 12.15, 0.8, { size: 24, bold: true, color: RSX.ink, valign: 'middle', lines: 2 }); };
    const srcLine = snap => `${tr('Source: ')}${snap.source}.${snap.note ? ' ' + snap.note : ''} ${tr('As of')} ${snap.at}.`;
    // one chart with its title, legend, picture, source and caption inside a box
    const figure = async (it, x, y, w, hgt) => {
      const snap = it.snap, many = (snap.series || []).length > 1, cap = (it.caption || '').trim();
      const tH = 0.52, lH = many ? 0.44 : 0, sH = 0.46, cH = cap ? 0.42 : 0;
      out.text(snap.title, x, y, w, tH, { size: 14, bold: true, color: RSX.ink, lines: 2 });
      if (many) out.legend(snap.series.map(sr => ({ name: sr.name, color: rsHex(colorOf(sr.color || '--s1')) })), x, y + tH + 0.04, w, lH - 0.04);
      const iy = y + tH + lH, ih = hgt - tH - lH - sH - cH;
      out.image(await rsChartImage(snap, w, ih), x, iy, w, ih);
      out.text(srcLine(snap), x, iy + ih + 0.06, w, sH - 0.06, { size: 8, color: RSX.muted, lines: 3 });
      if (cap) out.text(cap, x, iy + ih + sH, w, cH, { size: 10.5, italic: true, color: RSX.ink2, lines: 2 });
    };
    const bodySize = s => { const n = (s || '').length; return n <= 700 ? 15 : n <= 1500 ? 13 : n <= 2600 ? 11 : 9.5; };
    const BX = 0.6, BY = 1.25, BW = 12.15, BH = 5.25;
    let n = 0;
    for (const pg of plan) {
      n++;
      if (pg.kind === 'cover') {
        out.page(RSX.navy); edge(); logoAt(0.9, 0.75, 1.7);
        out.text(tr('AIA Canada Research Hub').toUpperCase(), 0.9, 3.05, 11.5, 0.3, { size: 12, bold: true, color: RSX.sky, lines: 1 });
        out.text(title, 0.9, 3.45, 11.5, 1.75, { size: title.length > 70 ? 28 : title.length > 40 ? 34 : 40, bold: true, color: RSX.white, lines: title.length > 70 ? 3 : 2 });
        if ((rep.subtitle || '').trim()) out.text(rep.subtitle.trim(), 0.9, 5.25, 11.5, 0.7, { size: 18, color: RSX.sky, lines: 2 });
        out.text(prepared, 0.9, 6.25, 11.5, 0.3, { size: 11, color: RSX.white, lines: 1 });
        out.text(T.short, 0.9, 6.75, 11.5, 0.3, { size: 8.5, color: RSX.white, lines: 1 });
        continue;
      }
      if (pg.kind === 'divider') {
        out.page(RSX.navy); edge(); logoAt(0.5, 6.85, 0.5);
        out.text(pg.heading || ' ', 0.9, 2.3, 11.5, 2.4, { size: 36, bold: true, color: RSX.white, valign: 'middle', lines: 3 });
        out.text(T.short, 1.3, 6.85, 7.6, 0.5, { size: 8, color: RSX.white, valign: 'middle', lines: 2 });
        out.text(`${prepared} · ${n} / ${N}`, 9.1, 6.85, 3.85, 0.5, { size: 8, color: RSX.sky, valign: 'middle', align: 'right', lines: 2 });
        continue;
      }
      out.page(RSX.white);
      if (pg.kind === 'terms') {
        heading(tr('Sources and terms of use'));
        const seen = new Set(), srcs = [], origins = new Set();
        for (const p of rep.pages || []) for (const it of (p.items || []).filter(Boolean)) { origins.add(rsOrigin(it.snap)); const k = it.snap.source; if (k && !seen.has(k)) { seen.add(k); srcs.push(k); } }
        out.text(tr('Sources'), BX, BY, 5.8, 0.3, { size: 12, bold: true, color: RSX.red, lines: 1 });
        out.text(srcs.length ? srcs.map(s => '• ' + s).join('\n') : tr('This report has no charts or tables from the hub.'), BX, BY + 0.38, 5.8, BH - 0.4, { size: srcs.length > 14 ? 8 : 9.5, color: RSX.ink2 });
        out.text(tr('Terms of use'), BX + 6.35, BY, 5.8, 0.3, { size: 12, bold: true, color: RSX.red, lines: 1 });
        const notices = ['outlook', 'report', 'macro', 'clutch', 'carfax'].filter(k => origins.has(k)).flatMap(k => RS_NOTICES[k]).map(tr);
        out.text([T.full, ...notices].join('\n\n'), BX + 6.35, BY + 0.38, 5.8, BH - 0.4, { size: notices.length > 2 ? 8 : 9, color: RSX.ink2 });
      } else if (pg.kind === 'text') {
        heading(pg.heading); out.text(pg.text, BX, BY, BW, BH, { size: bodySize(pg.text), color: RSX.ink2 });
      } else if (pg.kind === 'table') {
        heading(pg.heading);
        const snap = pg.item.snap, cap = (pg.item.caption || '').trim(), cols = snap.head.length, size = cols > 8 ? 7.5 : cols > 5 ? 9 : 10.5;
        out.text(snap.title + (pg.parts > 1 ? ` (${pg.part + 1} / ${pg.parts})` : ''), BX, BY, BW, 0.4, { size: 14, bold: true, color: RSX.ink, lines: 1 });
        out.table(snap.head, pg.rows, snap.num || [], BX, BY + 0.48, BW, 0.26, size);
        const by = BY + 0.48 + 0.26 * (pg.rows.length + 1) + 0.1;
        out.text(srcLine(snap) + ((snap.total || 0) > (snap.rows || []).length ? ` ${tr('First')} ${snap.rows.length} / ${snap.total} ${tr('rows kept.')}` : ''), BX, by, BW, 0.3, { size: 8, color: RSX.muted, lines: 2 });
        if (cap) out.text(cap, BX, by + 0.34, BW, 0.4, { size: 10.5, italic: true, color: RSX.ink2, lines: 2 });
      } else if (pg.kind === 'two') {
        heading(pg.heading); const w = (BW - 0.45) / 2;
        for (let k = 0; k < Math.min(2, pg.items.length); k++) await figure(pg.items[k], BX + k * (w + 0.45), BY, w, BH);
      } else if (pg.kind === 'chart-text') {
        heading(pg.heading); const w = pg.items.length ? 7.4 : 0;
        if (pg.items.length) await figure(pg.items[0], BX, BY, w, BH);
        if ((pg.text || '').trim()) out.text(pg.text, BX + (w ? w + 0.45 : 0), BY, BW - (w ? w + 0.45 : 0), BH, { size: Math.min(13, bodySize(pg.text)), color: RSX.ink2 });
      } else {
        heading(pg.heading); if (pg.items.length) await figure(pg.items[0], BX, BY, BW, BH);
      }
      footer(n);
    }
    await out.save((title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'report'));
    toast(kind === 'pdf' ? 'PDF downloaded.' : 'PowerPoint downloaded.');
  } catch (e) {
    try { hubLog('export-error', null, { message: String(e && e.message || e), kind }); } catch (x) { /* logging is best effort */ }
    toast('The export could not be created. Try again.');
  } finally {
    Chart.defaults.animation = anim; Chart.defaults.devicePixelRatio = dpr;
    if (hadTheme == null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', hadTheme);
    veil.remove(); window.dispatchEvent(new Event('resize'));
  }
}
