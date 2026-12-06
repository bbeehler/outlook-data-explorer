// Demo recorder: runs the local build with real hub content (mock backend), films it with captions and a visible cursor.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const SBU = 'https://bbrdihxafpgexnfvkshl.supabase.co';
const D = JSON.parse(fs.readFileSync(__dirname + '/data.json', 'utf8'));
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const EMAIL = 'alex@example.com';
function makeSession() { const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', email: EMAIL, exp, role: 'authenticated', aud: 'authenticated' }) + '.sig';
  return { access_token: jwt, refresh_token: 'r', expires_at: exp, expires_in: 3600, token_type: 'bearer', user: { id: 'u1', email: EMAIL, aud: 'authenticated', role: 'authenticated' } }; }
const VEND = path.join(__dirname, '..', 'vend', 'node_modules');
async function wire(page, st) {
  await page.route('https://cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(VEND + '/chart.js/dist/chart.umd.js', 'utf8') }));
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(VEND + '/@supabase/supabase-js/dist/umd/supabase.js', 'utf8') }));
  await page.route(SBU + '/**', async r => { const q = r.request(); const u = decodeURIComponent(q.url()); const M = q.method();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (M === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    const one = (q.headers()['accept'] || '').includes('pgrst.object');
    if (u.includes('/auth/v1/otp')) return j({});
    if (u.includes('/auth/v1/verify')) return j(makeSession());
    if (u.includes('/auth/v1/user')) return j(makeSession().user);
    if (u.includes('/auth/v1/logout')) return r.fulfill({ status: 204, headers: cors });
    if (u.includes('/auth/v1/token')) return j(makeSession());
    if (u.includes('/rpc/hub_access')) return j({ member: true, role: 'member', admin: false, reports: [], until: {}, sections: {} });
    if (u.includes('/rpc/hub_has_any_access')) return j(true);
    if (u.includes('/rpc/outlook_is_admin')) return j(false);
    if (u.includes('/rpc/hub_catalog')) return j(D.reports.map(r => ({ slug: r.slug, title: r.title, lang: r.lang, series: r.series, published_on: r.published_on, summary: r.summary, key_findings: r.key_findings || [], charts: D.figures.filter(f => f.report_id === r.id && !f.hidden).length, sections: (r.sections || []).length, has_pdf: !!r.file_path })).sort((a, b) => (b.published_on || '').localeCompare(a.published_on || '')));
    if (u.includes('/rpc/')) return j(null);
    if (u.includes('/functions/v1/outlook-register')) return j({ status: 'approved' });
    if (u.includes('/functions/v1/outlook-ask')) { let b = {}; try { b = JSON.parse(q.postData() || '{}'); } catch (e) {}
      if (b.ping) return j({ enabled: true });
      st.asks.push(b); await new Promise(z => setTimeout(z, st.askDelay || 1800));
      const last = (b.messages || []).slice(-1)[0] || { content: '' };
      return j({ text: st.answer ? st.answer(last.content, b) : '…', truncated: false }); }
    for (const tb of ['hub_studio_clips', 'hub_studio_reports']) if (u.includes('/rest/v1/' + tb)) { const rows = st.mem[tb], idm = u.match(/id=eq\.([\w-]+)/);
      if (M === 'GET') return j(rows.slice().reverse());
      if (M === 'POST') { const b = JSON.parse(q.postData()); const row = { id: 'id' + (++st.seq), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), title: '', subtitle: '', pages: [], ...b }; rows.push(row); return j(one ? row : [row], 201); }
      if (M === 'PATCH') { const b = JSON.parse(q.postData()); const row = rows.find(x => x.id === idm[1]); if (row) Object.assign(row, b, { updated_at: new Date().toISOString() }); return j(one ? row : (row ? [row] : [])); }
      if (M === 'DELETE') { st.mem[tb] = rows.filter(x => x.id !== idm[1]); return r.fulfill({ status: 204, headers: cors }); } }
    if (u.includes('/rest/v1/hub_reports')) { const rows = D.reports.slice().sort((a, b) => (b.published_on || '').localeCompare(a.published_on || '')); return j(one ? rows[0] : rows); }
    if (u.includes('/rest/v1/hub_figures')) { const m = u.match(/report_id=in\.\(([^)]*)\)/), e = u.match(/report_id=eq\.([\w-]+)/); const ids = m ? m[1].replace(/"/g, '').split(',') : e ? [e[1]] : null;
      return j(D.figures.filter(f => !f.hidden && (!ids || ids.includes(f.report_id))).sort((a, b) => a.sort - b.sort)); }
    if (u.includes('/rest/v1/outlook_figures')) return j(D.outlook.slice().sort((a, b) => a.sort - b.sort));
    if (u.includes('/rest/v1/hub_sections')) return j(D.sections);
    if (u.includes('/rest/v1/hub_sponsors')) return j([]);
    if (u.includes('/storage/')) return j([]);
    if (M === 'GET') return j(one ? null : []);
    return j(one ? {} : [], 201); });
}
const OVERLAY = () => {
  const boot = () => { if (document.getElementById('__demo')) return;
    const st = document.createElement('style'); st.textContent = `
      #__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;transform:translate(-100px,-100px);transition:none}
      #__rip{position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #e31b4c;opacity:0}
      #__rip.go{animation:__rp .5s ease-out}
      @keyframes __rp{0%{opacity:.9;transform:scale(.3)}100%{opacity:0;transform:scale(1.25)}}
      #__cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483645;pointer-events:none;max-width:980px;width:max-content;box-sizing:border-box;padding:13px 24px;background:#101830;color:#fff;font:600 21px/1.35 Arial,Helvetica,sans-serif;text-align:center;border-left:5px solid #e31b4c;box-shadow:0 8px 28px rgba(0,0,0,.35);opacity:0;transition:opacity .25s}
      #__cap.on{opacity:1}
      #__cap.left{left:28px;transform:none;max-width:770px;text-align:left}
      #__cap.top{bottom:auto;top:118px}
      #__card{position:fixed;inset:0;z-index:2147483644;background:#1b2a57;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;font-family:Arial,Helvetica,sans-serif;opacity:0;pointer-events:none;transition:opacity .35s}
      #__card.on{opacity:1}
      #__card small{font:800 15px/1 Arial;letter-spacing:.14em;text-transform:uppercase;color:#8ecbe8}
      #__card b{font:800 46px/1.15 Arial;max-width:900px}
      #__card i{font:400 21px/1.4 Arial;font-style:normal;color:#d6def0;max-width:820px}
      #__card u{display:block;width:70px;height:5px;background:#e31b4c;text-decoration:none}`;
    const root = document.createElement('div'); root.id = '__demo'; root.setAttribute('data-noi18n', ''); root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `<div id="__card"><small></small><b></b><u></u><i></i></div><div id="__cap"></div><div id="__rip"></div><svg id="__cur" viewBox="0 0 26 26"><path d="M3 2l0 19 5.2-4.6 3.3 7.4 3.2-1.4-3.3-7.3 7-.4z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    document.documentElement.append(st, root);
    const cur = root.querySelector('#__cur'), rip = root.querySelector('#__rip');
    addEventListener('mousemove', e => { cur.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`; }, true);
    addEventListener('mousedown', e => { rip.style.left = e.clientX + 'px'; rip.style.top = e.clientY + 'px'; rip.classList.remove('go'); void rip.offsetWidth; rip.classList.add('go'); }, true);
    window.__cap = t => { const c = root.querySelector('#__cap'); if (!t) { c.classList.remove('on'); return; } c.textContent = t; c.classList.add('on'); };
    window.__capPos = c => { const e = root.querySelector('#__cap'); e.classList.remove('left', 'top'); if (c) c.split(' ').forEach(x => e.classList.add(x)); };
    window.__card = (k, t, s) => { const c = root.querySelector('#__card'); if (!t) { c.classList.remove('on'); return; } c.querySelector('small').textContent = k || ''; c.querySelector('b').textContent = t; c.querySelector('i').textContent = s || ''; c.classList.add('on'); };
  };
  if (document.documentElement) boot(); document.addEventListener('DOMContentLoaded', boot);
};
async function film(name, lang, opts, script) {
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const fdir = path.join(__dirname, 'frames', name + '-' + lang); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
  const br = await chromium.launch(); const W = 1280, H = 720, SC = 1.5;
  const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SC, locale: lang === 'fr' ? 'fr-CA' : 'en-CA', timezoneId: 'America/Toronto', acceptDownloads: true, colorScheme: 'light', reducedMotion: 'no-preference' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  const st = { mem: { hub_studio_clips: [], hub_studio_reports: [] }, seq: 0, asks: [], ...opts.state };
  await wire(page, st);
  await ctx.addInitScript(OVERLAY);
  await ctx.addInitScript(([s, l, signedIn]) => { try { if (signedIn) localStorage.setItem('sb-bbrdihxafpgexnfvkshl-auth-token', s); if (!localStorage.getItem('hubLang')) localStorage.setItem('hubLang', l); localStorage.setItem('aia-howto-seen', '1'); } catch (e) {} }, [JSON.stringify(makeSession()), lang, opts.signedIn !== false]);
  await page.goto('http://localhost:8000/' + (opts.hash || '')); await page.waitForTimeout(2200);
  const cdp = await ctx.newCDPSession(page); const frames = []; let n = 0, filming = false;
  cdp.on('Page.screencastFrame', async f => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); if (!filming) return; const fn = path.join(fdir, String(n++).padStart(6, '0') + '.jpg'); fs.writeFileSync(fn, Buffer.from(f.data, 'base64')); frames.push({ fn, t: f.metadata.timestamp }); });
  let startedAt = 0; const capLog = []; const VOALL = fs.existsSync(__dirname + '/vo/segs.json') ? JSON.parse(fs.readFileSync(__dirname + '/vo/segs.json', 'utf8')) : {}; const VO = opts.voice ? VOALL[name + '-' + lang] : null;
  let mx = W / 2, my = H / 2; await page.mouse.move(mx, my);
  const T = lang === 'fr';
  const h = { page, lang, st, W, H,
    L: (en, fr) => T ? fr : en,
    wait: ms => page.waitForTimeout(ms),
    cap: async (en, fr, ms) => { const t = T ? fr : en; await page.evaluate(x => window.__cap(x), t); const seg = VO && VO[capLog.length]; capLog.push(Date.now() / 1000); await page.waitForTimeout(seg ? Math.round((seg[1] - seg[0]) * 1000) + 650 : (ms != null ? ms : Math.max(2200, 900 + t.length * 52))); },
    capOn: async (en, fr) => { await page.evaluate(x => window.__cap(x), T ? fr : en); await page.waitForTimeout(350); },
    capPos: async c => page.evaluate(x => window.__capPos(x), c || ''),
    rail: k => page.locator('#rail button').filter({ hasText: ({ home: ['Home', 'Accueil'], help: ['Help and demos', 'Aide et démonstrations'], studio: ['Report Studio', 'Studio de rapports'], ask: ['Ask the data', 'Interroger les données'], econ: ['Economic indicators', 'Indicateurs économiques'], cities: ['Cities', 'Villes'], prov: ['Vehicles by province', 'Véhicules par province'], jobs: ['Auto care jobs', 'Emplois en entretien automobile'] })[k][T ? 1 : 0] }).first(),
    capOff: async () => { await page.evaluate(() => window.__cap('')); await page.waitForTimeout(250); },
    card: async (k, t, s, ms = 2600) => { await page.evaluate(a => window.__card(a[0], a[1], a[2]), [k, t, s]); await page.waitForTimeout(ms); },
    cardOff: async () => { await page.evaluate(() => window.__card('', '')); await page.waitForTimeout(450); },
    to: async (x, y, ms = 650) => { const steps = Math.max(12, Math.round(ms / 16)); for (let i = 1; i <= steps; i++) { const k = i / steps, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; await page.mouse.move(mx + (x - mx) * e, my + (y - my) * e); await page.waitForTimeout(ms / steps); } mx = x; my = y; },
    over: async (loc, ms) => { const l = typeof loc === 'string' ? page.locator(loc).first() : loc; await l.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(250); const b = await l.boundingBox(); if (!b) throw new Error('no box for ' + loc); await h.to(b.x + Math.min(b.width / 2, 160), b.y + b.height / 2, ms); return l; },
    click: async (loc, ms) => { await h.over(loc, ms); await page.waitForTimeout(220); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); await page.waitForTimeout(450); },
    type: async (loc, text, d = 55) => { await h.click(loc); await page.keyboard.type(text, { delay: d }); await page.waitForTimeout(300); },
    scroll: async (dy, ms = 900) => { const steps = Math.round(ms / 16); for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await page.waitForTimeout(16); } await page.waitForTimeout(250); },
    shot: async f => page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 88 }),
    start: async () => { startedAt = Date.now() / 1000; filming = true; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W * SC, maxHeight: H * SC, everyNthFrame: 1 }); await page.waitForTimeout(150); },
  };
  let err = null;
  try { await script(h); } catch (e) { err = e; await page.screenshot({ path: path.join(out, `FAIL-${name}-${lang}.png`) }).catch(() => {}); }
  await page.waitForTimeout(300); filming = false; await cdp.send('Page.stopScreencast').catch(() => {});
  await br.close();
  if (err) { console.log(`FAILED ${name}-${lang}:`, err.message.split('\n')[0]); return false; }
  if (opts.dry) { console.log(`dry ${name}-${lang} ok, errors`, errs.length, errs.slice(0, 3)); return true; }
  // frames arrive only when the picture changes: hold each one until the next
  const list = frames.map((f, i) => `file '${f.fn}'\nduration ${Math.max(0.001, ((frames[i + 1] ? frames[i + 1].t : f.t + 0.6) - f.t)).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].fn}'\n`;
  const lf = path.join(fdir, 'list.txt'); fs.writeFileSync(lf, list);
  const tmp = path.join(out, `${name}-${lang}.tmp.mp4`), fin = path.join(out, `${name}-${lang}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lf, '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', opts.crf || '25', '-preset', 'slow', '-tune', 'animation', '-movflags', '+faststart', '-an', tmp]);
  if (VO) { if (capLog.length !== VO.length) throw new Error(`captions ${capLog.length} vs voice lines ${VO.length}`);
    const t0 = frames[0].t, mp3 = path.join(__dirname, 'vo', `${name}-${lang}.mp3`), vid = path.join(out, `${name}-${lang}.v.mp4`); fs.renameSync(tmp, vid);
    const parts = VO.map((sg, i) => `[0:a]atrim=start=${Math.max(0, sg[0] - 0.06).toFixed(3)}:end=${(sg[1] + 0.12).toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,adelay=${Math.round((capLog[i] - t0 + 0.3) * 1000)}:all=1[a${i}]`);
    const fc = parts.join(';') + ';' + VO.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${VO.length}:normalize=0:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-i', vid, '-filter_complex', fc, '-map', '1:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', tmp]);
    fs.rmSync(vid); console.log('  voice: first line at', (capLog[0] - t0).toFixed(2) + 's', 'clock check', (frames[0].t - startedAt).toFixed(2)); }
  fs.renameSync(tmp, fin);
  const dur = (frames[frames.length - 1].t - frames[0].t + 0.6).toFixed(1);
  console.log(`${name}-${lang}: ${frames.length} frames, ${dur}s, ${(fs.statSync(fin).size / 1048576).toFixed(2)} MB, page errors ${errs.length}`, errs.slice(0, 2));
  fs.rmSync(fdir, { recursive: true, force: true });
  return true;
}
module.exports = { film, D };
