const { film } = require('./lib'); const caps = require('./caps.json');
(async () => { for (const lang of ['en', 'fr']) await film('posters', lang, { dry: true }, async h => { const p = h.page;
  await p.evaluate(() => { document.getElementById('__cur').style.display = 'none'; });
  for (const n of Object.keys(caps)) { await p.evaluate(a => window.__card(a[0], a[1], ''), [h.L('Research Hub · Help', 'Carrefour de recherche · Aide'), caps[n].t[lang === 'fr' ? 1 : 0]]); await h.wait(600); await h.shot(`${n}-${lang}.jpg`); }
}); })();
