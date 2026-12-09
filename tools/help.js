/* ---------- Help: short demo videos, one per feature ----------
   The clips are filmed from the hub itself (tools/demo in the build notes) with a voiceover and captions burned in, so they work with the sound on or off.
   Each card also lists the same steps as text, for people who cannot or would rather not watch a video.
   HELP_CLIPS (titles, steps, lengths) is generated with the clips: see tools/help_data.js. */
const HELP_T = {
  en: { eyebrow: 'Help', h1: 'Help and demos', lead: 'Short videos that show how each part of the Research Hub works. Each one is narrated and captioned, so you can watch with the sound on or off.',
    start: 'Start here', more: 'One feature at a time', steps: 'Read the steps', len: s => (s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`),
    video: t => `Demo video: ${t}`, contact: 'Still stuck? Email', nav: 'Help and demos', en_only: '' },
  fr: { eyebrow: 'Aide', h1: 'Aide et démonstrations', lead: 'De courtes vidéos qui montrent le fonctionnement de chaque partie du Portail de recherche. Chacune est narrée et sous-titrée : regardez-la avec ou sans le son.',
    start: 'Commencez ici', more: 'Une fonction à la fois', steps: 'Lire les étapes', len: s => (s < 60 ? `${s} secondes` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`),
    video: t => `Vidéo de démonstration : ${t}`, contact: 'Encore une question? Écrivez à', nav: 'Aide et démonstrations' },
};
const helpT = () => HELP_T[LANG === 'fr' ? 'fr' : 'en'];
function helpCard(c, big) {
  const T = helpT(), L = LANG === 'fr' ? 'fr' : 'en', d = c[L];
  const src = `assets/help/${c.id}-${L}.mp4?v=${HELP_VER}`;
  const v = h('video', { class: 'help-v', controls: '', preload: 'none', playsinline: '', poster: `assets/help/${c.id}-${L}.jpg?v=${HELP_VER}`, 'aria-label': T.video(d.t), width: '1920', height: '1080' }, h('source', { src, type: 'video/mp4' }));
  v.addEventListener('play', () => { document.querySelectorAll('video.help-v').forEach(o => { if (o !== v) o.pause(); }); if (!v.dataset.counted) { v.dataset.counted = '1'; usageTrack('help_video', c.id); } });   // one at a time
  return h('article', { class: 'help-card' + (big ? ' big' : ''), id: 'help-' + c.id, 'data-noi18n': '' },
    v,
    h('div', { class: 'help-b' },
      h('h3', {}, d.t), h('span', { class: 'help-len' }, T.len(d.s)),
      h('details', { class: 'help-steps' }, h('summary', {}, T.steps), h('ol', {}, d.steps.map(s => h('li', {}, s))))));
}
function renderHelp(main) {
  const T = helpT();
  main.append(h('div', { class: 'topic-head', 'data-noi18n': '' }, h('span', { class: 'eyebrow' }, T.eyebrow), h('h1', {}, T.h1), h('p', {}, T.lead)));
  const first = HELP_CLIPS.find(c => c.id === 'overview'), rest = HELP_CLIPS.filter(c => c.id !== 'overview');
  if (first) main.append(h('h2', { class: 'sec-h', 'data-noi18n': '' }, T.start), helpCard(first, true));
  main.append(h('h2', { class: 'sec-h', 'data-noi18n': '' }, T.more), h('div', { class: 'help-grid' }, rest.map(c => helpCard(c))));
  main.append(h('p', { class: 'gate-muted', 'data-noi18n': '' }, T.contact + ' ', h('a', { href: 'mailto:' + CFG.contactEmail }, CFG.contactEmail), '.'));
}
