#!/usr/bin/env python3
"""Builds welcome/index.html: the public introduction page (no sign-in) with the launch message from the
President and CEO, the demo clips and a short how-to. Run after the demo clips change: python3 tools/build_welcome.py

The page is one static file. English is in the markup; French is carried in data-fr attributes and swapped in by the
small script at the bottom (same 'hubLang' choice as the hub, or ?lang=fr in the link)."""
import json, re, html, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tools' / 'help_data.js').read_text(encoding='utf-8')
VER = re.search(r"HELP_VER = '([^']+)'", src).group(1)
CLIPS = json.loads(src[src.index('const HELP_CLIPS = ') + len('const HELP_CLIPS = '):].rstrip().rstrip(';'))
e = lambda s: html.escape(s, quote=True)


def t(en, fr, tag='span', cls='', extra=''):
    return f'<{tag}{" class=" + chr(34) + cls + chr(34) if cls else ""} data-fr="{e(fr)}"{" " + extra if extra else ""}>{e(en)}</{tag}>'


def length(s, fr=False):
    if s < 60:
        return f'{s} secondes' if fr else f'{s} seconds'
    return f'{s // 60} min {s % 60:02d} s'


def clip(c, big=False):
    en, fr = c['en'], c['fr']
    return f'''<article class="clip{' big' if big else ''}">
  <video class="clip-v" controls preload="none" playsinline width="1920" height="1080" poster="../assets/help/{c['id']}-en.jpg?v={VER}" data-id="{c['id']}" aria-label="{e('Demo video: ' + en['t'])}" data-fr-aria-label="{e('Vidéo de démonstration : ' + fr['t'])}"><source src="../assets/help/{c['id']}-en.mp4?v={VER}" type="video/mp4"></video>
  <div class="clip-b">{t(en['t'], fr['t'], 'h3')}{t(length(en['s']), length(fr['s'], True), 'span', 'clip-len')}</div>
</article>'''


first = next(c for c in CLIPS if c['id'] == 'overview')
rest = [c for c in CLIPS if c['id'] != 'overview']
TRANSCRIPT_EN = ' '.join(json.loads((ROOT / 'welcome' / 'transcript.json').read_text(encoding='utf-8'))['en'])
TRANSCRIPT_FR = ' '.join(json.loads((ROOT / 'welcome' / 'transcript.json').read_text(encoding='utf-8'))['fr'])

ICON = lambda d: f'<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'
FEATURES = [
    (ICON('<path d="M4 5h16M4 12h16M4 19h10"/>'), 'Our research in one place', 'Notre recherche au même endroit',
     'Consumer studies, the Outlook Study and the economic data that shapes the industry, together.', 'Les études sur les consommateurs, l’Étude des perspectives et les données économiques qui façonnent l’industrie, réunies.'),
    (ICON('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'), 'Explore every chart', 'Explorez chaque graphique',
     'See the numbers behind any chart, switch to a table, copy the data or download it.', 'Voyez les chiffres derrière chaque graphique, passez au tableau, copiez les données ou téléchargez-les.'),
    (ICON('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>'), 'Ask a question', 'Posez une question',
     'Ask in plain language and get an answer drawn only from the hub’s data, with its sources.', 'Posez votre question en langage clair et obtenez une réponse tirée uniquement des données du portail, avec ses sources.'),
    (ICON('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'), 'Build your own report', 'Créez votre propre rapport',
     'Collect the charts that matter to you and download them as a PDF or PowerPoint for your next meeting.', 'Recueillez les graphiques qui comptent pour vous et téléchargez-les en PDF ou en PowerPoint pour votre prochaine réunion.'),
]
STEPS = [
    ('Sign in with your email', 'Connectez-vous avec votre courriel', 'Go to research.aiacanada.com and enter your work email. We email you a sign-in code. There is no password to remember.', 'Rendez-vous à research.aiacanada.com et entrez votre courriel professionnel. Nous vous envoyons un code de connexion. Aucun mot de passe à retenir.'),
    ('Pick a report', 'Choisissez un rapport', 'Every report is on the home page. Open one to see its summary, key findings and sections.', 'Tous les rapports se trouvent sur la page d’accueil. Ouvrez-en un pour voir son résumé, ses faits saillants et ses sections.'),
    ('Explore any chart', 'Explorez un graphique', 'Switch between Chart and Table, show or hide a series, and copy or download the numbers.', 'Passez du graphique au tableau, affichez ou masquez une série, puis copiez ou téléchargez les chiffres.'),
    ('Ask the data', 'Interrogez les données', 'Ask a question in plain language. The answer reports what the hub’s data shows and names the chart behind each number.', 'Posez une question en langage clair. La réponse présente ce que montrent les données du portail et indique le graphique derrière chaque chiffre.'),
    ('Build your own report', 'Créez votre propre rapport', 'Add charts to Report Studio, arrange them on pages with your own notes, and download a PDF or PowerPoint.', 'Ajoutez des graphiques au Studio de rapports, disposez-les sur des pages avec vos notes et téléchargez un PDF ou un PowerPoint.'),
]

PAGE = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>/* portail.aiacanada.com is the French address: send it to the hub in French */if(location.hostname==="portail.aiacanada.com")location.replace("https://research.aiacanada.com"+location.pathname+"?lang=fr"+location.hash);</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Welcome to the AIA Canada Research Hub</title>
<meta name="description" content="A message from Emily Chung, President and CEO of AIA Canada, introducing the AIA Canada Research Hub, with short demos and a guide to getting started.">
<meta property="og:title" content="Welcome to the AIA Canada Research Hub">
<meta property="og:description" content="A message from Emily Chung, President and CEO of AIA Canada, with short demos and a guide to getting started.">
<meta property="og:type" content="video.other">
<meta property="og:url" content="https://research.aiacanada.com/welcome/">
<meta property="og:image" content="https://research.aiacanada.com/welcome/emily-chung.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="https://research.aiacanada.com/welcome/">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="icon" href="../favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="../apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sofia+Sans:wght@400;500;600;700;800;900&display=swap">
<style>
:root {{ --navy:#192b56; --navy-2:#13224a; --red:#e21c47; --sky:#84c8e3; --ink:#14203d; --ink-2:#3d4a66; --muted:#5d6880; --line:#dfe5ee; --bg:#f4f6fa; --surface:#fff; color-scheme: light; }}
*,*::before,*::after {{ box-sizing: border-box; }}
html {{ scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }}
body {{ margin: 0; background: var(--bg); color: var(--ink); font-family: "Sofia Sans", "Segoe UI", system-ui, Arial, sans-serif; font-size: 17px; line-height: 1.55; }}
a {{ color: inherit; }}
img, video {{ max-width: 100%; }}
:focus-visible {{ outline: 3px solid var(--sky); outline-offset: 3px; }}
.skip {{ position: absolute; left: -9999px; top: 0; background: #fff; color: var(--ink); padding: 10px 14px; z-index: 10; }}
.skip:focus {{ left: 12px; top: 12px; }}
.wrap {{ width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }}

/* top bar */
.top {{ background: var(--navy); color: #fff; }}
.top-in {{ display: flex; align-items: center; gap: 16px; min-height: 68px; }}
.brand {{ display: flex; align-items: center; gap: 14px; text-decoration: none; color: #fff; margin-right: auto; min-width: 0; }}
.brand img {{ height: 46px; width: auto; display: block; }}
.brand span {{ font-weight: 800; font-size: 19px; letter-spacing: .01em; padding-left: 14px; border-left: 1px solid rgba(255,255,255,.3); white-space: nowrap; }}
.lang {{ appearance: none; background: none; border: 1px solid rgba(255,255,255,.45); color: #fff; font: 700 14px/1 inherit; font-family: inherit; padding: 10px 12px; cursor: pointer; }}
.lang:hover {{ background: rgba(255,255,255,.12); }}
.btn {{ display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; font-weight: 800; font-size: 16px; padding: 13px 22px; border: 2px solid transparent; cursor: pointer; }}
.btn-red {{ background: var(--red); color: #fff; }}
.btn-red:hover {{ background: #c8163d; }}
.btn-line {{ border-color: rgba(255,255,255,.6); color: #fff; }}
.btn-line:hover {{ background: rgba(255,255,255,.12); }}
.btn-navy {{ border-color: var(--navy); color: var(--navy); background: #fff; }}
.btn-navy:hover {{ background: var(--navy); color: #fff; }}
.top .btn {{ padding: 9px 16px; font-size: 15px; }}

/* hero */
.hero {{ background: linear-gradient(160deg, var(--navy) 0%, var(--navy-2) 100%); color: #fff; padding: 56px 0 60px; }}
.hero-in {{ display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 372px); gap: 56px; align-items: center; }}
.eyebrow {{ display: inline-block; font-size: 13px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--sky); }}
.hero h1 {{ margin: 12px 0 16px; font-size: clamp(34px, 5vw, 58px); line-height: 1.05; font-weight: 900; letter-spacing: -.015em; max-width: 15ch; }}
.hero h1 em {{ font-style: normal; box-shadow: inset 0 -0.16em 0 var(--red); }}
.hero .lead {{ margin: 0 0 26px; font-size: clamp(17px, 2vw, 20px); color: #d9e3f2; max-width: 52ch; }}
.hero .note {{ margin: 18px 0 0; font-size: 15px; color: #a9bcd6; }}
.ctas {{ display: flex; flex-wrap: wrap; gap: 12px; }}
.player {{ margin: 0; }}
.player video {{ display: block; width: 100%; height: auto; aspect-ratio: 9/16; background: #0d1730; border-top: 5px solid var(--red); box-shadow: 0 24px 60px rgba(4,10,28,.55); }}
video::cue {{ font-family: "Sofia Sans", Arial, sans-serif; font-weight: 600; background: rgba(16,24,48,.86); color: #fff; font-size: 62%; white-space: pre-line; }}
.player figcaption {{ display: grid; gap: 1px; padding: 14px 2px 0; }}
.player figcaption b {{ font-size: 19px; font-weight: 800; }}
.player .role {{ color: #d9e3f2; }}
.player .meta {{ font-size: 14px; color: #a9bcd6; margin-top: 4px; }}
.said {{ padding: 46px 0 !important; background: var(--surface); border-bottom: 1px solid var(--line); }}
.said blockquote {{ margin: 0; padding: 4px 0 4px 26px; border-left: 5px solid var(--red); max-width: 900px; }}
.said blockquote p {{ margin: 0 0 10px; font-size: clamp(22px, 3vw, 32px); line-height: 1.25; font-weight: 800; color: var(--navy); letter-spacing: -.005em; }}
.said blockquote footer {{ color: var(--ink-2); font-size: 16px; }}
details.transcript {{ margin: 26px 0 0; border: 1px solid var(--line); background: var(--bg); max-width: 900px; }}
details.transcript summary {{ cursor: pointer; padding: 14px 18px; font-weight: 800; color: var(--navy); }}
details.transcript p {{ margin: 0; padding: 0 18px 18px; color: var(--ink-2); }}

/* sections */
section.band {{ padding: 56px 0; }}
.sec-head {{ margin: 0 0 26px; }}
.kicker {{ font-size: 13px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--red); }}
.sec-head h2 {{ margin: 6px 0 8px; font-size: clamp(26px, 3.4vw, 36px); line-height: 1.12; font-weight: 900; color: var(--navy); letter-spacing: -.01em; }}
.sec-head p {{ margin: 0; color: var(--ink-2); max-width: 64ch; }}
.features {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }}
.feature {{ background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--navy); padding: 22px 20px 24px; }}
.feature svg {{ color: var(--red); }}
.feature h3 {{ margin: 12px 0 6px; font-size: 19px; line-height: 1.2; font-weight: 800; color: var(--navy); }}
.feature p {{ margin: 0; font-size: 16px; color: var(--ink-2); }}
.demos {{ background: var(--surface); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }}
.clip {{ background: var(--surface); border: 1px solid var(--line); min-width: 0; }}
.clip-v {{ display: block; width: 100%; height: auto; aspect-ratio: 16/9; background: #1b2a57; }}
.clip-b {{ padding: 13px 16px 15px; display: flex; flex-direction: column; gap: 2px; }}
.clip-b h3 {{ margin: 0; font-size: 17px; line-height: 1.25; font-weight: 800; color: var(--navy); }}
.clip-len {{ font-size: 14px; color: var(--muted); }}
.clip.big {{ max-width: 860px; margin: 0 0 22px; border-top: 4px solid var(--red); }}
.clip.big h3 {{ font-size: 21px; }}
.clips {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px; align-items: start; }}
.sub-h {{ margin: 0 0 12px; font-size: 14px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }}
.steps {{ list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; counter-reset: s; max-width: 860px; }}
.steps li {{ counter-increment: s; display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 16px; align-items: start; background: var(--surface); border: 1px solid var(--line); padding: 18px 20px; }}
.steps li::before {{ content: counter(s); display: grid; place-items: center; width: 46px; height: 46px; background: var(--navy); color: #fff; font-weight: 900; font-size: 20px; }}
.steps b {{ display: block; font-size: 18px; font-weight: 800; color: var(--navy); }}
.steps span {{ color: var(--ink-2); }}
.more {{ margin: 22px 0 0; color: var(--ink-2); max-width: 70ch; }}
.more a {{ color: var(--navy); font-weight: 700; }}
.close {{ background: var(--navy); color: #fff; padding: 54px 0; position: relative; }}
.close::before {{ content: ""; position: absolute; left: 0; right: 0; top: 0; height: 5px; background: var(--red); }}
.close-in {{ display: flex; flex-wrap: wrap; align-items: center; gap: 22px 40px; }}
.close h2 {{ margin: 0 0 6px; font-size: clamp(26px, 3.4vw, 38px); line-height: 1.1; font-weight: 900; }}
.close p {{ margin: 0; color: #d9e3f2; max-width: 52ch; }}
.close .ctas {{ margin-left: auto; }}

/* footer (same as the hub) */
.site-foot {{ background: var(--navy); color: #d9e3f2; border-top: 1px solid rgba(255,255,255,.15); }}
.ft-in {{ display: grid; grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)); gap: 32px; padding: 44px 24px 32px; max-width: 1120px; margin: 0 auto; }}
.ft-mark {{ display: inline-flex; align-items: baseline; gap: 6px; text-decoration: none; color: #fff; }}
.ft-mark b {{ font-size: 34px; font-weight: 900; letter-spacing: -.02em; }}
.ft-mark span {{ font-size: 18px; font-weight: 700; color: var(--sky); }}
.ft-name {{ margin: 6px 0 0; font-weight: 700; color: #fff; }}
.ft-tag {{ margin: 4px 0 14px; color: #ff5578; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; font-size: 13px; }}
.site-foot address {{ font-style: normal; line-height: 1.7; font-size: 14px; }}
.site-foot a {{ color: #fff; text-decoration: none; }}
.site-foot a:hover {{ text-decoration: underline; }}
.ft-col h3 {{ margin: 0 0 12px; font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--sky); }}
.ft-col ul {{ list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; font-size: 15px; }}
.ft-bottom {{ display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; padding: 16px 24px; max-width: 1120px; margin: 0 auto; border-top: 1px solid rgba(255,255,255,.15); font-size: 13px; color: #a9bcd6; }}

@media (max-width: 860px) {{ .hero-in {{ grid-template-columns: 1fr; gap: 30px; }} .player {{ max-width: 380px; width: 100%; margin: 0 auto; order: -1; }} .hero h1 {{ max-width: none; }} }}
@media (max-width: 980px) {{ .features {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }} .ft-in {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }} .ft-brand {{ grid-column: 1 / -1; }} }}
@media (max-width: 620px) {{
  body {{ font-size: 16px; }} .wrap {{ padding: 0 16px; }} .brand span {{ display: none; }} .brand img {{ height: 40px; }}
  .hero {{ padding: 30px 0 36px; }}
  .ctas .btn {{ flex: 1 1 100%; }} section.band {{ padding: 40px 0; }} .features {{ grid-template-columns: 1fr; }} .clips {{ grid-template-columns: 1fr; }}
  .steps li {{ grid-template-columns: 40px minmax(0, 1fr); gap: 12px; padding: 16px; }} .steps li::before {{ width: 40px; height: 40px; font-size: 18px; }}
  .close .ctas {{ margin-left: 0; width: 100%; }} .ft-in {{ padding: 34px 16px 24px; }} .ft-bottom {{ padding: 14px 16px; }}
}}
@media (prefers-reduced-motion: reduce) {{ html {{ scroll-behavior: auto; }} }}
@media print {{ .top .lang, .top .btn, .ctas, .player video, .clip-v {{ display: none; }} .hero {{ background: none; color: #000; }} .hero h1, .hero .lead {{ color: #000; }} details.transcript p {{ display: block; }} }}
</style>
</head>
<body>
<a class="skip" href="#main" data-fr="Aller au contenu">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="../" aria-label="AIA Canada Research Hub: home" data-fr-aria-label="Portail de recherche de l’AIA Canada : accueil"><img src="../assets/aia-canada-reverse.png" alt="AIA Canada" width="1200" height="1289">{t('Research Hub', 'Portail de recherche')}</a>
    <button type="button" class="lang" id="lang" aria-label="Voir cette page en français" lang="fr">FR</button>
    <a class="btn btn-line" href="../#signin" data-fr="Se connecter">Sign in</a>
  </div>
</header>

<main id="main">
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      {t('A message from our President and CEO', 'Un message de notre présidente & directrice générale', 'span', 'eyebrow')}
      <h1 data-fr-html="Vous nous avez dit ce dont vous aviez besoin. <em>Le voici.</em>">You told us what you needed. <em>Here it is.</em></h1>
      {t('Emily Chung introduces the AIA Canada Research Hub: our research, the numbers behind it and the tools to put it to work, in one place.', 'Emily Chung présente le Portail de recherche de l’AIA Canada : notre recherche, les chiffres derrière celle-ci et les outils pour la mettre à profit, au même endroit.', 'p', 'lead')}
      <div class="ctas">
        <a class="btn btn-red" href="../#signin" data-fr="Se connecter au portail">Sign in to the hub</a>
        <a class="btn btn-line" href="#demos" data-fr="Voir les démonstrations">Watch the demos</a>
        <a class="btn btn-line" href="#how" data-fr="Comment utiliser le portail">How to use the hub</a>
      </div>
      {t('Included with your AIA Canada membership. Available in English and French.', 'Inclus dans votre adhésion à l’AIA Canada. Offert en français et en anglais.', 'p', 'note')}
    </div>
    <figure class="player">
      <video id="intro" controls playsinline preload="metadata" width="1080" height="1920" poster="emily-chung.jpg?v={VER}" aria-label="Emily Chung, President and CEO of AIA Canada, introduces the Research Hub" data-fr-aria-label="Emily Chung, présidente & directrice générale de l’AIA Canada, présente le Portail de recherche">
        <source src="emily-chung.mp4?v={VER}" type="video/mp4">
        <track kind="captions" src="emily-chung.en.vtt?v={VER}" srclang="en" label="English" default>
        <track kind="subtitles" src="emily-chung.fr.vtt?v={VER}" srclang="fr" label="Français">
        <a href="emily-chung.mp4">Download the video</a>
      </video>
      <figcaption><b>Emily Chung</b>{t('President and CEO, AIA Canada', 'Présidente & directrice générale, AIA Canada', 'span', 'role')}{t('1 min 13 s · Captions in English, subtitles in French', '1 min 44 s · Vidéo en français, avec sous-titres', 'span', 'meta')}</figcaption>
    </figure>
  </div>
</section>

<section class="band said" aria-labelledby="saidH">
  <div class="wrap">
    <blockquote>
      <p data-fr="« Je crois vraiment que lorsque nos membres sont bien informés, toute l’industrie en sort plus forte. »">“I really believe that when our members have good information, the whole industry gets stronger.”</p>
      <footer><span id="saidH">Emily Chung</span>, {t('President and CEO, AIA Canada', 'présidente & directrice générale, AIA Canada')}</footer>
    </blockquote>
    <details class="transcript">
      <summary data-fr="Lire la transcription de la vidéo">Read the video transcript</summary>
      <p data-fr="{e(TRANSCRIPT_FR)}">{e(TRANSCRIPT_EN)}</p>
    </details>
  </div>
</section>

<section class="band" aria-labelledby="insideH">
  <div class="wrap">
    <div class="sec-head">{t('What’s inside', 'Ce que vous y trouverez', 'span', 'kicker')}{t('Research you can put to work', 'De la recherche à mettre à profit', 'h2', '', 'id="insideH"')}</div>
    <div class="features">
      {''.join(f'<div class="feature">{ic}{t(en, fr, "h3")}{t(pen, pfr, "p")}</div>' for ic, en, fr, pen, pfr in FEATURES)}
    </div>
  </div>
</section>

<section class="band demos" id="demos" aria-labelledby="demosH">
  <div class="wrap">
    <div class="sec-head">{t('Demos', 'Démonstrations', 'span', 'kicker')}{t('See how it works', 'Voyez comment ça fonctionne', 'h2', '', 'id="demosH"')}{t('Short videos, each narrated and captioned. Start with the quick tour, then watch one feature at a time.', 'De courtes vidéos, narrées et sous-titrées. Commencez par le tour d’horizon, puis regardez une fonction à la fois.', 'p')}</div>
    {t('Start here', 'Commencez ici', 'h3', 'sub-h')}
    {clip(first, True)}
    {t('One feature at a time', 'Une fonction à la fois', 'h3', 'sub-h')}
    <div class="clips">
      {''.join(clip(c) for c in rest)}
    </div>
  </div>
</section>

<section class="band" id="how" aria-labelledby="howH">
  <div class="wrap">
    <div class="sec-head">{t('Getting started', 'Pour commencer', 'span', 'kicker')}{t('How to use the hub', 'Comment utiliser le portail', 'h2', '', 'id="howH"')}{t('Five steps from signing in to your own report.', 'Cinq étapes, de la connexion à votre propre rapport.', 'p')}</div>
    <ol class="steps">
      {''.join(f'<li><div>{t(a, b, "b")}{t(c, d)}</div></li>' for a, b, c, d in STEPS)}
    </ol>
    <p class="more" data-fr-html="Une fois connecté, vous trouverez le guide complet sous <a href=&quot;../#howto&quot;>Comment utiliser le portail</a> et toutes les vidéos sous <a href=&quot;../#help&quot;>Aide et démonstrations</a>, dans le menu de gauche.">Once you are signed in, the full guide is under <a href="../#howto">How to use the hub</a> and every video is under <a href="../#help">Help and demos</a>, in the left menu.</p>
  </div>
</section>

<section class="close" aria-labelledby="closeH">
  <div class="wrap close-in">
    <div>{t('Included with your membership', 'Inclus dans votre adhésion', 'h2', '', 'id="closeH"')}{t('AIA Canada members sign in with their work email. Not a member yet? See the ways to get access.', 'Les membres de l’AIA Canada se connectent avec leur courriel professionnel. Pas encore membre? Voyez les façons d’obtenir l’accès.', 'p')}</div>
    <div class="ctas">
      <a class="btn btn-red" href="../#signin" data-fr="Se connecter au portail">Sign in to the hub</a>
      <a class="btn btn-line" href="../#plans" data-fr="Obtenir l’accès">Get access</a>
    </div>
  </div>
</section>
</main>

<footer class="site-foot">
  <div class="ft-in">
    <div class="ft-brand">
      <a class="ft-mark" href="https://www.aiacanada.com/"><b>AIA</b><span>Canada</span></a>
      <p class="ft-name" data-fr="Association des industries de l’automobile du Canada">Automotive Industries Association of Canada</p>
      <p class="ft-tag" data-fr="Ensemble, on fait avancer le Canada.">We keep Canada moving.</p>
      <address>PO Box 11356 STN H<br>Nepean, ON K2H 7V1<br>Canada<br><a href="tel:+18008082920" data-fr="Sans frais : 1-800-808-2920">Toll free: 1-800-808-2920</a><br><a href="mailto:info@aiacanada.com">info@aiacanada.com</a></address>
    </div>
    <div class="ft-col"><h3>AIA Canada</h3><ul><li><a href="https://www.aiacanada.com/">aiacanada.com</a></li><li><a href="https://join.aiacanada.com/" data-fr="Devenir membre">Become a member</a></li><li><a href="https://join.aiacanada.com/join-aia-canada/become-an-industry-engagement-network-affiliate" data-fr="Devenir affilié">Become an affiliate</a></li><li><a href="https://www.aiacanada.com/media/media-kit/" data-fr="Trousse média">Media kit</a></li></ul></div>
    <div class="ft-col"><h3 data-fr="Portail de recherche">Research Hub</h3><ul><li><a href="./" aria-current="page" data-fr="Mot de bienvenue et démonstrations">Welcome and demos</a></li><li><a href="../#plans" data-fr="Obtenir l’accès">Get access</a></li><li><a href="../#reports" data-fr="Rapports dans le portail">Reports in the hub</a></li><li><a href="../#signin" data-fr="Se connecter">Sign in</a></li><li><a href="mailto:brian.beehler@aiacanada.com" data-fr="Nous joindre">Contact us</a></li></ul></div>
    <div class="ft-col"><h3 data-fr="Notre famille">Our family</h3><ul><li><a href="https://www.ccif.ca/">CCIF</a></li><li><a href="https://www.i-car.ca/">I-CAR Canada</a></li></ul></div>
  </div>
  <div class="ft-bottom"><span data-fr="© <!--y--> Association des industries de l’automobile du Canada. Tous droits réservés.">© <!--y--> Automotive Industries Association of Canada. All rights reserved.</span><a href="https://aiacanada.com/privacy-policy/" data-fr="Politique de confidentialité">Privacy policy</a></div>
</footer>

<script src="../config.js"></script>
<script>
(function () {{
  var VER = '{VER}', intro = document.getElementById('intro'), btn = document.getElementById('lang');
  var store = function (k, v) {{ try {{ if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }} catch (e) {{ return null; }} }};
  var q = (location.search.match(/[?&]lang=(en|fr)/) || [])[1];
  var lang = q || store('hubLang') || ((navigator.language || '').slice(0, 2) === 'fr' ? 'fr' : 'en');
  if (q) store('hubLang', q);
  document.querySelectorAll('.ft-bottom span').forEach(function (s) {{ s.innerHTML = s.innerHTML.replace('<!--y-->', new Date().getFullYear()); s.dataset.fr = s.dataset.fr.replace('<!--y-->', new Date().getFullYear()); }});
  // Emily recorded one message in each language: the French page plays her French video
  var INTRO = {{
    en: {{ src: 'emily-chung.mp4', poster: 'emily-chung.jpg', tracks: [['captions', 'emily-chung.en.vtt', 'en', 'English'], ['subtitles', 'emily-chung.fr.vtt', 'fr', 'Français']] }},
    fr: {{ src: 'emily-chung-fr.mp4', poster: 'emily-chung-fr.jpg', tracks: [['captions', 'emily-chung-fr.vtt', 'fr', 'Français']] }}
  }};
  function setCaptions() {{
    var tt = intro.textTracks; for (var i = 0; i < tt.length; i++) tt[i].mode = tt[i].language === lang ? 'showing' : 'disabled';
  }}
  function setIntro() {{
    var c = INTRO[lang], s = intro.querySelector('source'), want = c.src + '?v=' + VER;
    if (s.getAttribute('src') === want) return;
    intro.pause(); s.setAttribute('src', want); intro.poster = c.poster + '?v=' + VER;
    intro.querySelectorAll('track').forEach(function (t) {{ t.remove(); }});
    c.tracks.forEach(function (t) {{ var el = document.createElement('track'); el.kind = t[0]; el.src = t[1] + '?v=' + VER; el.srclang = t[2]; el.label = t[3]; if (t[2] === lang) el.default = true; intro.appendChild(el); }});
    var a = intro.querySelector('a'); if (a) a.href = c.src;
    intro.load();
  }}
  function apply() {{
    var fr = lang === 'fr'; document.documentElement.lang = lang;
    document.querySelectorAll('[data-fr]').forEach(function (el) {{ if (el.dataset.en === undefined) el.dataset.en = el.textContent; el.textContent = fr ? el.dataset.fr : el.dataset.en; }});
    document.querySelectorAll('[data-fr-html]').forEach(function (el) {{ if (el.dataset.enHtml === undefined) el.dataset.enHtml = el.innerHTML; el.innerHTML = fr ? el.dataset.frHtml : el.dataset.enHtml; }});
    document.querySelectorAll('[data-fr-aria-label]').forEach(function (el) {{ if (el.dataset.enAria === undefined) el.dataset.enAria = el.getAttribute('aria-label'); el.setAttribute('aria-label', fr ? el.dataset.frAriaLabel : el.dataset.enAria); }});
    document.title = fr ? 'Bienvenue au Portail de recherche de l’AIA Canada' : 'Welcome to the AIA Canada Research Hub';
    btn.textContent = fr ? 'EN' : 'FR'; btn.lang = fr ? 'en' : 'fr'; btn.setAttribute('aria-label', fr ? 'View this page in English' : 'Voir cette page en français');
    document.querySelectorAll('video.clip-v').forEach(function (v) {{
      var want = '../assets/help/' + v.dataset.id + '-' + lang + '.mp4?v=' + VER, s = v.querySelector('source');
      if (s.getAttribute('src') !== want) {{ v.pause(); s.setAttribute('src', want); v.poster = '../assets/help/' + v.dataset.id + '-' + lang + '.jpg?v=' + VER; v.load(); }}
    }});
    setIntro(); setCaptions();
  }}
  btn.addEventListener('click', function () {{ lang = lang === 'fr' ? 'en' : 'fr'; store('hubLang', lang); apply(); }});
  // anonymous usage counts for the admin Reporting page: no name, email or cookie, just a random id for this tab
  var CFG = window.AIA_EXPLORER_CONFIG || {{}}, sid = '';
  try {{ sid = sessionStorage.getItem('hubSid'); if (!sid) {{ sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('hubSid', sid); }} }} catch (e) {{}}
  function track(kind, item) {{
    try {{ if (!CFG.supabaseUrl || !window.fetch) return;
      fetch(CFG.supabaseUrl + '/rest/v1/rpc/hub_track', {{ method: 'POST', keepalive: true, headers: {{ 'content-type': 'application/json', apikey: CFG.supabaseKey }},
        body: JSON.stringify({{ kind: kind, page: 'welcome', item: item || '', lang: lang, sid: sid }}) }}).catch(function () {{}});
    }} catch (e) {{}}
  }}
  var once = {{}}; function trackOnce(kind, item) {{ var k = kind + '|' + (item || ''); if (once[k]) return; once[k] = 1; track(kind, item); }}
  try {{ if (!sessionStorage.getItem('hubWelcome')) {{ sessionStorage.setItem('hubWelcome', '1'); track('welcome_view'); }} }} catch (e) {{ track('welcome_view'); }}
  intro.addEventListener('play', function () {{ trackOnce('welcome_play'); }});
  intro.addEventListener('ended', function () {{ trackOnce('welcome_done'); }});
  document.querySelectorAll('a[href$="#signin"]').forEach(function (a) {{ a.addEventListener('click', function () {{ trackOnce('welcome_cta'); }}); }});
  document.querySelectorAll('video.clip-v').forEach(function (v) {{ v.addEventListener('play', function () {{ trackOnce('welcome_demo', v.dataset.id); }}); }});
  intro.addEventListener('loadedmetadata', setCaptions);
  // one video at a time
  document.addEventListener('play', function (ev) {{ document.querySelectorAll('video').forEach(function (v) {{ if (v !== ev.target) v.pause(); }}); }}, true);
  apply();
}})();
</script>
</body>
</html>
'''
(ROOT / 'welcome' / 'index.html').write_text(PAGE, encoding='utf-8')
print('built welcome/index.html', len(PAGE))
