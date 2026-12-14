/* ---------- sign-in, data loading and access management (Supabase) ---------- */
const SB = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
let IS_ADMIN = false, LOADED_FOR = null;
const INITIAL_HASH = (() => { const raw = (location.hash || '').slice(1); try { return decodeURI(raw); } catch (e) { return raw; } })();

function gate(kind, info = {}) {
  document.querySelector('.wrap').classList.add('gated');
  document.body.classList.add('is-gated'); if (typeof closeNav === 'function') closeNav();
  $('#rail').hidden = true; $('#askTop').hidden = true; $('.search').hidden = true;
  const main = $('#main');
  for (const c of main.querySelectorAll('canvas')) { freeChart(c); }
  main.replaceChildren();
  const box = h('section', { class: 'gate', 'aria-live': 'polite' });
  document.body.classList.toggle('is-landing', kind === 'signin' || kind === 'denied');
  if (kind === 'loading') {
    box.append(h('p', { class: 'gate-muted' }, info.msg || 'Loading the Research Hub…'));
  } else if (kind === 'signin') {
    renderLanding(box, info);
  } else if (kind === 'notmember') {
    const contact = h('a', { href: `mailto:${CFG.contactEmail}?subject=${encodeURIComponent('Research Hub access')}&body=${encodeURIComponent(`Hello,\n\nI would like access to the AIA Canada Research Hub. My work email is ${info.email}.\n\nCompany:\nName:\n`)}` }, CFG.contactEmail);
    box.append(h('h1', {}, 'We couldn\u2019t find a membership, affiliation or purchase for this email'),
      h('p', {}, h('span', {}, 'We checked '), h('strong', {}, info.email), h('span', {}, ' against AIA Canada\u2019s member records and Research Hub purchases.')),
      h('p', {}, 'If your company is a member, try the email address AIA Canada has on file for you. Otherwise, you can join or buy access:'),
      h('div', { class: 'chips' }, h('a', { class: 'btn-ask', href: JOIN_URL }, 'Become a member'), h('a', { class: 'act', href: AFFILIATE_URL }, 'Become an affiliate (free access)'),
        h('button', { type: 'button', class: 'act', onclick: () => { gate('signin', { email: info.email }); setTimeout(() => $('#reports').scrollIntoView(), 50); } }, `Buy one report \u00b7 ${money(PRICE.report)}`)),
      h('p', {}, 'If you think this is a mistake, contact:'),
      h('p', { class: 'contact-line' }, contact, h('button', { type: 'button', class: 'act', onclick: () => copyText(CFG.contactEmail, 'Email address copied.') }, 'Copy')),
      h('button', { type: 'button', class: 'act', onclick: () => gate('signin', { email: info.email }) }, 'Try a different email'));
  } else if (kind === 'sent') {
    // A typed code, not a link: company email filters (e.g. Microsoft Safe Links) open links to scan them, which uses up a one-time link.
    const code = h('input', { id: 'otp', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6,10}', maxlength: '10', required: true, placeholder: '123456' });
    const err = h('p', { class: 'gate-err', role: 'alert' }); err.hidden = true;
    const form = h('form', { class: 'gate-form' }, h('label', { for: 'otp' }, 'Sign-in code'), code, h('button', { type: 'submit', class: 'btn-ask' }, 'Sign in'));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Signing in\u2026'; err.hidden = true;
      const { error } = await SB.auth.verifyOtp({ email: info.email, token: code.value.replace(/\D/g, ''), type: 'email' });
      if (error) { btn.disabled = false; btn.textContent = 'Sign in'; err.hidden = false; err.textContent = 'That code didn\u2019t work. Check it and try again, or request a new one (codes expire after an hour, and only the newest one works).'; }
    });
    box.append(h('h1', {}, 'Check your email'),
      h('p', {}, h('span', {}, 'We sent a sign-in code to '), h('strong', {}, info.email), h('span', {}, '. Enter it below.')),
      form, err,
      h('p', { class: 'gate-muted' }, 'No email after a few minutes? Check your junk folder.'),
      h('button', { type: 'button', class: 'act', onclick: () => gate('signin', { email: info.email }) }, 'Send a new code or use a different email'));
    setTimeout(() => code.focus(), 50);
  } else if (kind === 'denied') {
    // signed in, but no membership, subscription or purchase (e.g. a subscription that has ended): show the store
    renderLanding(box, { email: info.email, notice: h('span', {}, `You\u2019re signed in as ${info.email}, but this email has no current membership or affiliation, and any report you bought has reached the end of its ${PRICE.days} days. Join, become an affiliate or buy a report below, or `, h('button', { type: 'button', class: 'linkbtn', onclick: signOut }, 'sign out'), '.') });
  } else if (kind === 'error') {
    box.append(h('h1', {}, 'The data could not be loaded'), h('p', {}, 'Check your connection and reload the page.'),
      h('button', { type: 'button', class: 'act', onclick: () => location.reload() }, 'Reload'));
  }
  main.append(box);
}

async function signOut() { await SB.auth.signOut(); LOADED_FOR = null; IS_ADMIN = false; SAMPLE = null; ACCESS = null; $('#who').hidden = true; gate('signin'); }
$('#signOut').addEventListener('click', signOut);

async function loadApp(session) {
  if (LOADED_FOR === session.user.id) return;
  LOADED_FOR = session.user.id;
  $('#whoEmail').textContent = session.user.email; $('#who').hidden = false;
  gate('loading');
  const acc = await SB.rpc('hub_access');
  if (acc.error) { LOADED_FOR = null; gate('error'); return; }
  ACCESS = acc.data || {};
  if (!(ACCESS.member || ACCESS.admin || ACCESS.subscribed || (ACCESS.reports || []).length)) { gate('denied', { email: session.user.email }); return; }
  const { data, error } = await SB.from('outlook_figures').select('payload').eq('edition', '2025').order('sort');
  if (error) { LOADED_FOR = null; gate('error'); return; }
  DS = data.map(r => r.payload);
  BYID = Object.fromEntries(DS.map(d => [d.id, d]));
  // Check admin rights, load the hub content and check whether AI answers are on, all before the first draw,
  // so the page is drawn once (drawing twice made charts appear and then blank out while the page rebuilt).
  const aiCheck = askFn({ ping: true }).then(r => r.ok ? r.json() : null).then(j => !!(j && j.enabled)).catch(() => false);
  const [adm] = await Promise.all([SB.rpc('outlook_is_admin'), loadHub().catch(e => console.warn('Research Hub content', e))]);
  IS_ADMIN = adm.data === true;
  const aiOn = await Promise.race([aiCheck, new Promise(ok => setTimeout(() => ok(null), 4000))]);
  if (aiOn) { SAMPLE = remoteSample(); $('#askTop').hidden = false; }
  DOWNLOADS = { save: async ({ filename, data }) => {
    const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000); return { status: 'saved' };
  } };
  document.querySelector('.wrap').classList.remove('gated'); document.body.classList.remove('is-gated'); $('#rail').hidden = false; $('.search').hidden = false;
  { let from = INITIAL_HASH;
    try { const s = sessionStorage.getItem('hubLangFrom'); sessionStorage.removeItem('hubLangFrom'); if (s && !from) from = s; } catch (e) {}   // set by the EN / FR switch
    const [base, sec] = from.split('~'), to = PAIR_REDIRECT[base];
    let start = to || from;
    // same section of the other-language version, when both versions have the same number of sections
    if (to && sec && RAWSEC[base] && RAWSEC[to] && RAWSEC[base].length === RAWSEC[to].length) { const k = RAWSEC[to][RAWSEC[base].indexOf(sec)]; if (k && TOPICS.some(t => t.id === `${to}~${k}`)) start = `${to}~${k}`; }
    if (knownPage(start)) { current = start; setHash(start, true); } }   // a link to the other-language version opens this language's version
  render();
  if (BYID[INITIAL_HASH]) jump(INITIAL_HASH);
  if (aiOn === null) aiCheck.then(on => { if (on) { SAMPLE = remoteSample(); $('#askTop').hidden = false; } }); // slow check: just show the button
}

async function askFn(body, signal) {
  const { data: { session } } = await SB.auth.getSession();
  return fetch(`${CFG.supabaseUrl}/functions/v1/outlook-ask`, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${session ? session.access_token : ''}` },
    body: JSON.stringify(body),
  });
}

/* Same shape as the in-Claude sample() so the rest of the page is unchanged */
function remoteSample() {
  const fn = async (turns, opts = {}) => {
    const msgs = [];
    for (const t of (typeof turns === 'string' ? [{ role: 'user', content: turns }] : turns)) {
      const last = msgs[msgs.length - 1];
      if (last && last.role === t.role) last.content += '\n\n' + t.content; else msgs.push({ role: t.role, content: t.content });
    }
    // On the French side the server is told to answer in French, and the question carries the same request
    if (LANG === 'fr' && msgs.length && msgs[msgs.length - 1].role === 'user') msgs[msgs.length - 1] = { role: 'user', content: msgs[msgs.length - 1].content + '\n\n(Réponds entièrement en français canadien.)' };
    let res;
    try { res = await askFn({ messages: msgs, lang: LANG }, opts.signal); }
    catch (e) { throw { code: e && e.name === 'AbortError' ? 'cancelled' : 'upstream_error', message: String(e) }; }
    if (res.status === 429) throw { code: 'rate_limited', message: 'rate limited' };
    if (res.status === 401) throw { code: 'session_expired', message: 'sign in' };
    if (res.status === 403) throw { code: 'not_granted', message: 'no access' };
    if (res.status === 413) throw { code: 'prompt_too_large', message: 'too large' };
    if (!res.ok) { const j = await res.json().catch(() => ({})); const map = { key_rejected: 'ai_key', no_credit: 'ai_credit', model_unavailable: 'ai_model', not_configured: 'ai_off' }; throw { code: map[j.error] || 'upstream_error', message: 'HTTP ' + res.status }; }
    const j = await res.json();
    if (!j.text) throw { code: 'empty_completion', message: 'empty' };
    if (opts.onText) opts.onText({ text: j.text, delta: j.text });
    return { text: j.text, truncated: !!j.truncated, modelTierApplied: 'default' };
  };
  fn.limits = async () => ({ maxPromptBytes: 65536 });
  return fn;
}

/* ---------- section access (super admins only): which roles can see each section ---------- */
const SECTION_ROLES = [['admin', 'Admin'], ['member', 'Member'], ['affiliate', 'Affiliate'], ['advertiser', 'Advertiser'], ['buyer', 'Report buyer']];
async function sectionAccessPanel() {
  const { data, error } = await SB.from('hub_sections').select('section,label,roles').order('label');
  if (error || !data || !data.length) return null;
  const panel = h('section', { class: 'panel' });
  const redraw = async () => { const p = await sectionAccessPanel(); if (p) panel.replaceWith(p); };
  const setAll = async (s, roles, ask, done) => {
    if (!confirm(ask)) return;
    const res = await SB.from('hub_sections').update({ roles, updated_at: new Date().toISOString() }).eq('section', s.section);
    if (res.error) { toast('Not saved'); return; }
    toast(done); redraw();
  };
  const ALL = SECTION_ROLES.map(r => r[0]);
  const launchRow = s => {
    const on = (s.roles || []), live = ALL.every(r => on.includes(r));
    const state = live ? 'Live for everyone with access' : on.length ? 'Open to some roles only' : 'Hidden: Super Admins only';
    return h('div', { class: 'chips', style: 'align-items:center;margin:.5rem 0 1rem' },
      h('strong', {}, s.label), h('span', { class: 'gate-muted', role: 'status' }, state),
      live ? null : h('button', { type: 'button', class: 'btn-ask', onclick: () => setAll(s, ALL,
        `Launch ${s.label} to everyone? Every Admin, Member, Affiliate, Advertiser and Report buyer will see it the next time they load the page.`, `${s.label} is live`) }, 'Launch to everyone'),
      on.length ? h('button', { type: 'button', class: 'btn-ghost', onclick: () => setAll(s, [],
        `Hide ${s.label} from everyone except Super Admins?`, `${s.label} is hidden`) }, 'Hide from everyone') : null);
  };
  panel.append(h('h2', {}, 'Section access'),
    ...data.map(launchRow),
    h('p', { class: 'gate-muted' }, 'Or choose role by role. Super Admins always can see every section. A change applies the next time a person loads the page.'),
    h('div', { class: 'tbl-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Section', 'Super Admin', ...SECTION_ROLES.map(r => r[1])].map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, ...data.map(s => h('tr', {}, h('th', { scope: 'row' }, s.label),
        h('td', {}, h('input', { type: 'checkbox', checked: true, disabled: true, 'aria-label': `Super Admin can see ${s.label}` })),
        ...SECTION_ROLES.map(([id, name]) => h('td', {}, h('input', { type: 'checkbox', checked: (s.roles || []).includes(id), 'aria-label': `${name} can see ${s.label}`, onchange: async e => {
          const next = e.target.checked ? [...new Set([...(s.roles || []), id])] : (s.roles || []).filter(x => x !== id);
          const res = await SB.from('hub_sections').update({ roles: next, updated_at: new Date().toISOString() }).eq('section', s.section);
          if (res.error) { e.target.checked = !e.target.checked; toast('Not saved'); } else { toast('Saved'); redraw(); }
        } })))))))));
  return panel;
}

/* ---------- access list (admins only) ---------- */
async function renderAccess(main) {
  main.append(h('div', { class: 'topic-head' }, h('span', { class: 'eyebrow' }, 'Admin'), h('h1', {}, 'Manage access'),
    h('p', {}, 'People on this list can sign in with their email and see the Research Hub. Removing someone takes effect the next time they load the page.')));
  const panel = h('section', { class: 'panel' });
  const ta = h('textarea', { id: 'bulk', rows: '4', class: 'bulk', placeholder: 'One or more emails, separated by commas or new lines' });
  const org = h('input', { id: 'bulkOrg', class: 'tsearch', placeholder: 'Organization (optional)' });
  const roleSel = h('select', { class: 'sel', 'aria-label': 'Add as' }, h('option', { value: 'member' }, 'Add as members'), h('option', { value: 'affiliate' }, 'Add as affiliates'), h('option', { value: 'advertiser' }, 'Add as advertisers'), ...(ACCESS && ACCESS.super ? [h('option', { value: 'admin' }, 'Add as Admins'), h('option', { value: 'super_admin' }, 'Add as Super Admins')] : []));
  const msg = h('p', { class: 'gate-muted', role: 'status' });
  const add = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
    const emails = [...new Set(ta.value.toLowerCase().split(/[\s,;]+/).map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)))];
    if (!emails.length) { msg.textContent = 'Enter at least one valid email address.'; return; }
    add.disabled = true;
    const lvl = roleSel.value === 'admin' || roleSel.value === 'super_admin' ? roleSel.value : null;
    if (lvl && !confirm(`Make ${emails.join(', ')} ${lvl === 'admin' ? 'Admins' : 'Super Admins'}?`)) { add.disabled = false; return; }
    const { error } = await SB.from('outlook_access').upsert(emails.map(email => ({ email, organization: org.value.trim(), source: 'manual', role: lvl ? 'member' : roleSel.value })), { onConflict: 'email', ignoreDuplicates: true });
    let aerr = null;
    if (!error && lvl) for (const email of emails) { const r = await SB.rpc('hub_set_admin', { p_email: email, p_level: lvl }); if (r.error) aerr = r.error; }
    add.disabled = false;
    if (error || aerr) { msg.textContent = 'Could not add: ' + (error || aerr).message; return; }
    ta.value = ''; msg.textContent = `Added ${emails.length} ${emails.length === 1 ? 'address' : 'addresses'}. Send them the page link; they sign in with that email.`;
    list();
  } }, 'Add to list');
  panel.append(h('h2', {}, 'Add people by hand'), h('p', { class: 'gate-muted' }, 'For staff, partners, Industry Engagement Network affiliates or anyone not in Insightly as a member contact. Affiliates get the same access as members; Benchmarking Studio datasets can be hidden from them separately.'), ta, h('div', { class: 'chips' }, org, roleSel, add), msg);
  const listBox = h('section', { class: 'panel' }, h('h2', {}, 'Current list'));
  main.append(panel, listBox);
  if (ACCESS && ACCESS.super) sectionAccessPanel().then(p => { if (p) main.insertBefore(p, panel); });
  const syncBox = h('section', { class: 'panel' });
  main.insertBefore(syncBox, panel);
  async function syncStatus() {
    const { data: runs } = await SB.from('outlook_sync_log').select('started_at, finished_at, ok, member_orgs, member_emails, added, removed, note').order('started_at', { ascending: false }).limit(1);
    const r = runs && runs[0];
    const btn = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
      btn.disabled = true; btn.textContent = 'Checking\u2026 (about a minute)';
      try {
        const { data: { session } } = await SB.auth.getSession();
        const res = await fetch(`${CFG.supabaseUrl}/functions/v1/outlook-member-sync`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${session.access_token}` }, body: '{}' });
        const j = await res.json().catch(() => ({}));
        toast(j.ok ? `Re-check done: ${j.removed} removed for lapsed membership.` : (j.error || 'The re-check did not finish.'));
      } catch { toast('The sync did not finish. Try again in a few minutes.'); }
      syncStatus(); list(); directory();
    } }, 'Re-check members now');
    let line;
    if (!r) line = 'The nightly re-check has not run yet. It starts once the Insightly key is set up.';
    else if (!r.finished_at) line = `A sync started ${new Date(r.started_at).toLocaleString('en-CA')} and is still running.`;
    else if (r.ok) line = `Last re-check ${new Date(r.finished_at).toLocaleString('en-CA')}: ${r.member_orgs} member organisations in Insightly; ${r.removed} registered ${r.removed === 1 ? 'person' : 'people'} removed for lapsed membership. ${r.note.includes('skipped') ? r.note : ''}`;
    else line = `Last sync failed ${new Date(r.started_at).toLocaleString('en-CA')}: ${r.note}`;
    syncBox.replaceChildren(h('h2', {}, 'How members get access'),
      h('p', { style: 'margin:0;color:var(--ink-2)' }, 'Members register with their work email. The site checks Insightly on the spot: if the email belongs to a contact at an organisation whose Last Membership Year is this year or later, they\u2019re approved and sent a sign-in link. Otherwise they\u2019re turned away and given your contact. Every night, registered members are re-checked and removed if their organisation\u2019s membership has lapsed. People you add by hand stay until you remove them.'),
      h('p', { class: 'gate-muted' }, line), h('div', {}, btn));
  }
  syncStatus();

  // Troubleshooting 1: check one email against the same rules registration uses, without adding or emailing anyone.
  const checkBox = h('section', { class: 'panel', id: 'checkBox' });
  const ckIn = h('input', { id: 'checkEmail', type: 'email', class: 'tsearch', placeholder: 'name@company.com', autocomplete: 'off' });
  const ckOut = h('div', { role: 'status' });
  const ckBtn = h('button', { type: 'button', class: 'btn-ask', onclick: async () => {
    const email = ckIn.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { ckOut.replaceChildren(h('p', { class: 'gate-muted' }, 'Enter a full email address.')); return; }
    ckBtn.disabled = true; ckOut.replaceChildren(h('p', { class: 'gate-muted' }, 'Checking Insightly…'));
    try {
      const { data: { session } } = await SB.auth.getSession();
      const res = await fetch(`${CFG.supabaseUrl}/functions/v1/outlook-register`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ email, check: true }) });
      const j = await res.json().catch(() => ({}));
      ckOut.replaceChildren(...checkResult(j));
    } catch { ckOut.replaceChildren(h('p', {}, 'The check did not finish. Try again.')); }
    ckBtn.disabled = false;
  } }, 'Check');
  ckIn.addEventListener('keydown', e => { if (e.key === 'Enter') ckBtn.click(); });
  function checkResult(j) {
    if (j.error === 'admins_only') return [h('p', {}, 'Only Data Portal admins can run this check.')];
    if (j.status === 'invalid') return [h('p', {}, 'That is not a valid email address.')];
    const V = { approved: ['ok', 'Would be approved'], denied: ['no', 'Would be denied'], unavailable: ['warn', 'Can’t tell right now'] }[j.verdict] || ['warn', 'Unknown'];
    const out = [h('p', { class: 'verdict verdict-' + V[0] }, h('strong', {}, V[1]), j.reason ? ' — ' + j.reason : '')];
    if (j.insightly) out.push(h('p', { class: 'gate-muted' }, 'Insightly: ' + j.insightly));
    if (j.rule) out.push(h('p', { class: 'gate-muted' }, 'Rule today: ' + j.rule + ' (2050 = lifetime).'));
    const facts = [];
    facts.push('On the access list: ' + (j.on_list ? `yes (${j.on_list.source === 'manual' ? 'added by hand' : 'registered member'}${j.on_list.organization ? ', ' + j.on_list.organization : ''})` : 'no'));
    facts.push('Data Portal admin: ' + (j.portal_admin ? 'yes' : 'no'));
    out.push(h('ul', { class: 'facts' }, facts.map(f => h('li', {}, f))));
    if (Array.isArray(j.insightly_contacts)) {
      out.push(j.insightly_contacts.length
        ? h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Insightly contact', 'Organisation', 'Last Membership Year', 'Counts as member'].map(c => h('th', { scope: 'col' }, c)))),
            h('tbody', {}, j.insightly_contacts.map(c => h('tr', {}, h('th', { scope: 'row' }, c.name || '(no name)'), h('td', {}, c.organisation || 'Not linked to an organisation'), h('td', {}, c.last_membership_year == null ? '—' : String(c.last_membership_year || 'blank')), h('td', {}, c.member ? 'Yes' : 'No'))))))
        : h('p', { class: 'gate-muted' }, 'No Insightly contact has this exact email address. Check for a typo or an old address on the contact record.'));
    }
    return out;
  }
  checkBox.append(h('h2', {}, 'Check an email'),
    h('p', { class: 'gate-muted' }, 'Runs the same check as registration, live against Insightly, and explains the answer. It does not add the person or send them anything.'),
    h('div', { class: 'chips' }, ckIn, ckBtn), ckOut);
  main.insertBefore(checkBox, panel);

  // Troubleshooting 2: the member directory as of the last sync (organisations and their contacts).
  const dirBox = h('section', { class: 'panel', id: 'dirBox' });
  main.insertBefore(dirBox, panel);
  let dq = '', dStatus = 'current';
  async function directory() {
    let orgs = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await SB.from('outlook_member_orgs').select('org_id, name, last_membership_year, status, contacts, contacts_with_email, synced_at').order('name').range(from, from + 999);
      if (error) { dirBox.replaceChildren(h('h2', {}, 'Member directory'), h('p', {}, 'Could not load the directory.')); return; }
      orgs = orgs.concat(data); if (data.length < 1000) break;
    }
    const cur = orgs.filter(o => o.status === 'current');
    const synced = orgs.reduce((m, o) => o.synced_at > m ? o.synced_at : m, '');
    const head = [h('h2', {}, 'Member directory'),
      h('p', { class: 'gate-muted' }, orgs.length
        ? `As of the last sync (${new Date(synced).toLocaleString('en-CA')}): ${cur.length} current member organisations, ${cur.reduce((n, o) => n + o.contacts_with_email, 0)} contacts with an email who can register. Organisations that lapsed last year are listed too, so you can see why someone is turned away.`
        : 'Empty until the member sync runs with the Insightly key in place. Use “Re-check members now” above once the key is set.')];
    if (!orgs.length) { dirBox.replaceChildren(...head); return; }
    const search = h('input', { id: 'dirSearch', type: 'search', class: 'tsearch', placeholder: 'Find an organisation, person or email', value: dq });
    const sel = h('select', { id: 'dirStatus', class: 'tsearch', onchange: e => { dStatus = e.target.value; draw(); } },
      [['current', 'Current members'], ['lapsed', 'Lapsed'], ['all', 'All']].map(([v, t]) => h('option', { value: v, selected: v === dStatus }, t)));
    const people = h('div', {});
    const body = h('tbody', {});
    const more = h('p', { class: 'gate-muted' });
    const byId = new Map(orgs.map(o => [o.org_id, o]));
    let seq = 0;
    const draw = async () => {
      const f = dq.toLowerCase().trim();
      const rows = orgs.filter(o => (dStatus === 'all' || o.status === dStatus) && (!f || o.name.toLowerCase().includes(f)));
      body.replaceChildren(...rows.slice(0, 300).map(orgRow));
      more.textContent = rows.length > 300 ? `Showing 300 of ${rows.length}. Search to narrow the list.` : rows.length ? '' : 'No organisations match.';
      const my = ++seq;
      if (f.length < 3) { people.replaceChildren(); return; }
      const like = `%${f.replace(/[%_,()]/g, ' ')}%`;
      const { data } = await SB.from('outlook_member_contacts').select('org_id, email, full_name').or(`email.ilike.${like},full_name.ilike.${like}`).order('full_name').limit(50);
      if (my !== seq) return;
      people.replaceChildren(...(data && data.length ? [h('h3', {}, `People matching “${dq.trim()}”`), h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Email', 'Organisation', 'Can register'].map(c => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, data.map(c => { const o = byId.get(c.org_id); return h('tr', {}, h('th', { scope: 'row' }, c.full_name || '(no name)'), h('td', {}, c.email || 'No valid email in Insightly'), h('td', {}, o ? o.name : ''), h('td', {}, !c.email ? 'No: needs an email' : o && o.status === 'current' ? 'Yes' : 'No: membership lapsed')); }))))] : []));
    };
    function orgRow(o) {
      const tr = h('tr', {});
      const btn = h('button', { type: 'button', class: 'act', 'aria-expanded': 'false', onclick: async () => {
        const nxt = tr.nextElementSibling;
        if (nxt && nxt.classList.contains('dir-contacts')) { nxt.remove(); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Contacts'; return; }
        btn.disabled = true;
        const { data } = await SB.from('outlook_member_contacts').select('email, full_name').eq('org_id', o.org_id).order('full_name').limit(1000);
        btn.disabled = false; btn.setAttribute('aria-expanded', 'true'); btn.textContent = 'Hide';
        tr.after(h('tr', { class: 'dir-contacts' }, h('td', { colspan: '5' }, (data || []).length
          ? h('ul', { class: 'facts' }, data.map(c => h('li', {}, (c.full_name || '(no name)') + ' — ', c.email ? c.email : h('em', {}, 'no valid email, can’t register'))))
          : h('p', { class: 'gate-muted' }, 'No contacts linked to this organisation in Insightly.'))));
      } }, 'Contacts');
      const yr = o.last_membership_year >= 2050 ? 'Lifetime' : String(o.last_membership_year);
      tr.append(h('th', { scope: 'row' }, o.name), h('td', {}, o.status === 'current' ? 'Current' : 'Lapsed'), h('td', {}, yr), h('td', {}, `${o.contacts_with_email} of ${o.contacts}`), h('td', {}, btn));
      return tr;
    }
    let t;
    search.addEventListener('input', () => { dq = search.value; clearTimeout(t); t = setTimeout(draw, 250); });
    dirBox.replaceChildren(...head, h('div', { class: 'chips' }, search, sel), people,
      h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Organisation', 'Status', 'Last Membership Year', 'Contacts with email', ''].map(c => h('th', { scope: 'col' }, c)))), body)), more);
    draw();
  }
  directory();

  const reqBox = h('section', { class: 'panel' });
  main.append(reqBox);
  const LABEL = { approved_member: 'Approved: member contact', approved_list: 'Approved: already on list', approved_admin: 'Approved: portal admin', denied_not_found: 'Denied: email not in Insightly', denied_no_org: 'Denied: contact has no organisation', denied_lapsed: 'Denied: membership not current', rate_limited: 'Blocked: too many tries', error: 'Could not check' };
  let onlyDenied = false;
  async function requests() {
    const { data } = await SB.from('outlook_registrations').select('requested_at, email, result, organization').order('requested_at', { ascending: false }).limit(300);
    const rows = (data || []).filter(r => !onlyDenied || r.result.startsWith('denied'));
    const toggle = h('label', { class: 'gate-muted', style: 'display:flex;gap:6px;align-items:center' }, h('input', { type: 'checkbox', id: 'onlyDenied', checked: onlyDenied, onchange: e => { onlyDenied = e.target.checked; requests(); } }), 'Show only denied requests (people to follow up with)');
    reqBox.replaceChildren(h('h2', {}, 'Recent access requests'), toggle,
      rows.length ? h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['When', 'Email', 'Result', 'Organisation'].map(c => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, rows.slice(0, 100).map(r => h('tr', {}, h('td', {}, new Date(r.requested_at).toLocaleString('en-CA')), h('th', { scope: 'row' }, r.email), h('td', {}, LABEL[r.result] || r.result), h('td', {}, r.organization)))))) : h('p', { class: 'gate-muted' }, 'No requests yet.'));
  }
  requests();
  let q = '';
  async function list() {
    const { data, error } = await SB.from('outlook_access').select('email, full_name, organization, added_at, source, role').order('organization').order('email').limit(10000);
    const SUPER = !!(ACCESS && ACCESS.super);
    const ADM = {};
    if (SUPER) { const a = await SB.rpc('hub_admin_list'); (a.data || []).forEach(x => { ADM[x.email] = x; }); }
    const me = ((await SB.auth.getSession()).data.session?.user?.email || '').toLowerCase();
    const ROLE_NAME = { member: 'Member', affiliate: 'Affiliate', advertiser: 'Advertiser', admin: 'Admin', super_admin: 'Super Admin' };
    function roleSelect(r) {
      const adm = ADM[r.email];
      const cur = adm ? adm.level : (r.role || 'member');
      if (!SUPER) return r.source === 'insightly' ? 'Member' : plainSelect(r);
      if (r.email === me) return h('span', { title: 'You can’t change your own role' }, ROLE_NAME[cur] || 'Member');
      const opts = r.source === 'insightly' ? ['member', 'admin', 'super_admin'] : ['member', 'affiliate', 'advertiser', 'admin', 'super_admin'];
      const sel = h('select', { class: 'sel', 'aria-label': `Role for ${r.email}`, onchange: async e => {
        const v = e.target.value, prev = cur;
        if ((v === 'admin' || v === 'super_admin') && !confirm(`Make ${r.email} ${ROLE_NAME[v] === 'Admin' ? 'an Admin' : 'a Super Admin'}? ${v === 'admin' ? 'Admins can add and remove people, see reporting and manage content.' : 'Super Admins can do everything, including making other people Admins.'}`)) { e.target.value = prev; return; }
        sel.disabled = true;
        let res, err;
        if (v === 'admin' || v === 'super_admin') ({ data: res, error: err } = await SB.rpc('hub_set_admin', { p_email: r.email, p_level: v }));
        else {
          if (adm) ({ error: err } = await SB.rpc('hub_set_admin', { p_email: r.email, p_level: 'none' }));
          if (!err && r.source !== 'insightly') ({ error: err } = await SB.from('outlook_access').update({ role: v }).eq('email', r.email));
        }
        sel.disabled = false;
        if (err) { toast('Could not change the role'); e.target.value = prev; return; }
        toast(res === 'pending' ? `${r.email} becomes ${ROLE_NAME[v]} the first time they sign in` : `Saved: ${r.email} is now ${ROLE_NAME[v] === 'Admin' || ROLE_NAME[v] === 'Affiliate' || ROLE_NAME[v] === 'Advertiser' ? 'an' : 'a'} ${ROLE_NAME[v]}`);
        list();
      } }, opts.map(o => h('option', { value: o, selected: o === cur }, ROLE_NAME[o])));
      return adm && adm.pending ? h('span', {}, sel, h('span', { class: 'gate-muted', style: 'display:block;font-size:.8em' }, 'From first sign-in')) : sel;
    }
    function plainSelect(r) {
      return h('select', { class: 'sel', 'aria-label': `Role for ${r.email}`, onchange: async e => { const { error: e3 } = await SB.from('outlook_access').update({ role: e.target.value }).eq('email', r.email); if (e3) { toast('Could not change the role'); e.target.value = r.role; } else { r.role = e.target.value; toast('Saved'); } } },
        h('option', { value: 'member', selected: r.role !== 'affiliate' && r.role !== 'advertiser' }, 'Member'), h('option', { value: 'affiliate', selected: r.role === 'affiliate' }, 'Affiliate'), h('option', { value: 'advertiser', selected: r.role === 'advertiser' }, 'Advertiser'));
    }
    const usage = await SB.from('outlook_ai_log').select('id', { count: 'exact', head: true }).gte('asked_at', new Date(Date.now() - 30 * 864e5).toISOString());
    const nIns = data ? data.filter(r => r.source === 'insightly').length : 0;
    const nAff = data ? data.filter(r => r.role === 'affiliate').length : 0;
    listBox.replaceChildren(h('h2', {}, `People with access (${data ? data.length : 0}: ${nIns} registered members, ${data ? data.length - nIns : 0} added by hand, ${nAff} of them affiliates${SUPER ? `, ${Object.keys(ADM).length} Admins and Super Admins` : ''})`));
    if (usage.count != null) listBox.append(h('p', { class: 'gate-muted' }, `${usage.count} AI questions asked in the last 30 days.`));
    if (error) { listBox.append(h('p', {}, 'Could not load the list.')); return; }
    const search = h('input', { id: 'accessSearch', type: 'search', class: 'tsearch', placeholder: 'Find a person or company', value: q });
    const body = h('tbody', {});
    const draw = () => {
      const f = q.toLowerCase();
      const rows = data.filter(r => !f || (r.email + ' ' + r.full_name + ' ' + r.organization).toLowerCase().includes(f));
      body.replaceChildren(...rows.slice(0, 200).map(r => {
        let act;
        if (r.source === 'insightly') act = h('span', { class: 'gate-muted', title: 'Verified in Insightly; re-checked nightly' }, 'Member (Insightly)');
        else {
          act = h('button', { type: 'button', class: 'act', onclick: async () => {
            if (act.dataset.armed !== '1') { act.dataset.armed = '1'; act.textContent = 'Confirm remove'; return; }
            act.disabled = true;
            const { error: e2 } = await SB.from('outlook_access').delete().eq('email', r.email);
            if (e2) { act.disabled = false; toast('Could not remove ' + r.email); } else list();
          } }, 'Remove');
        }
        const roleCell = roleSelect(r);
        return h('tr', {}, h('th', { scope: 'row' }, r.email), h('td', {}, r.full_name), h('td', {}, r.organization), h('td', {}, roleCell), h('td', {}, new Date(r.added_at).toLocaleDateString('en-CA')), h('td', {}, act));
      }));
      more.textContent = rows.length > 200 ? `Showing 200 of ${rows.length}. Search to narrow the list.` : '';
    };
    const more = h('p', { class: 'gate-muted' });
    search.addEventListener('input', () => { q = search.value; draw(); });
    listBox.append(search, h('div', { class: 'tbl-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Email', 'Name', 'Organization', 'Role', 'Added', ''].map(c => h('th', { scope: 'col' }, c)))), body)), more);
    draw();
  }
  list();
  main.append(purchasesPanel());
}

/* ---------- boot ---------- */
(async function boot() {
  const err = new URLSearchParams(location.hash.slice(1)).get('error_description');
  gate('loading', { msg: 'Checking your sign-in…' });
  SB.auth.onAuthStateChange((event, session) => {
    if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) loadApp(session);
    if (event === 'SIGNED_OUT') { LOADED_FOR = null; gate('signin'); }
  });
  const back = new URLSearchParams(location.search).get('checkout') ? (gate('loading', { msg: 'Confirming your purchase\u2026' }), await checkoutReturn()) : null;
  const { data: { session } } = await SB.auth.getSession();
  if (back && back.ready && session && session.user.email.toLowerCase() === back.email) { LOADED_FOR = null; toast('Thank you. Your purchase is ready.'); }
  if (session) loadApp(session);
  else if (back && back.ready) gate('signin', { email: back.email, autoSend: true, notice: `Thank you. Your purchase is ready. We\u2019re emailing a sign-in code to ${back.email}.` });
  else if (back && back.paid) gate('signin', { email: back.email, notice: `Thank you. Your payment went through and your access is being set up. In a minute, sign in with ${back.email}.` });
  else if (back && back.cancelled) gate('signin', { notice: 'Checkout was cancelled. You haven\u2019t been charged.' });
  else gate('signin', { error: err ? 'That sign-in link has expired or was already used. Request a new one.' : '' });
})();