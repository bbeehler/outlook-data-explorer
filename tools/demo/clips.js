const { film } = require('./lib');
const K = ['Research Hub · Help', 'Carrefour de recherche · Aide'];
const DECLINE_EN = "I can share what the Research Hub's data shows, but I'm not able to interpret it or recommend a course of action. If there's a figure or trend you'd like to see, I'm happy to pull it up.";
const DECLINE_FR = "Je peux vous présenter ce que montrent les données du Carrefour de recherche, mais je ne suis pas en mesure de les interpréter ni de recommander une marche à suivre. S'il y a un chiffre ou une tendance que vous aimeriez voir, je vous le trouverai avec plaisir.";
const VIO_EN = 'There were about 25.1 million passenger cars and light trucks in operation in Canada in 2023: 9.5 million passenger cars and 15.6 million light trucks [VIO, Tables 1–2]. That is up from 24.9 million in 2022 [VIO, Tables 1–2].';
const VIO_FR = 'Environ 25,1 millions de voitures particulières et de camions légers étaient en circulation au Canada en 2023 : 9,5 millions de voitures particulières et 15,6 millions de camions légers [VIO, Tables 1–2]. C’est une hausse par rapport à 24,9 millions en 2022 [VIO, Tables 1–2].';
const answer = (q, b) => { const fr = b.lang === 'fr'; return /should my shop|devrait faire mon atelier/i.test(q) ? (fr ? DECLINE_FR : DECLINE_EN) : (fr ? VIO_FR : VIO_EN); };
const intro = async h => { const c = h.clip; await h.page.evaluate(a => window.__card(a[0], a[1], a[2]), [h.L(...K), h.L(...c.t), c.sub.length ? h.L(...c.sub) : '']); await h.wait(600); if (!h.dry) await h.shot(`${h.name}-${h.lang}.jpg`); await h.start(); await h.wait(2300); await h.cardOff(); };
const outro = async h => { await h.capOff(); await h.wait(700); };
const toSection = async h => { const p = h.page; await p.locator('.tcard.rcard').first().click(); await h.wait(1200); await p.locator('.secs .tcard').first().click(); await h.wait(1600); };

const CLIPS = {
  reports: { t: ['Find and read a report', 'Trouver et lire un rapport'], sub: [], run: async h => { const p = h.page;
    await intro(h);
    await h.cap('Every AIA Canada research report in the hub is on the home page.', 'Tous les rapports de recherche d’AIA Canada offerts dans le carrefour se trouvent sur la page d’accueil.');
    await h.over('.tcard.rcard'); await h.cap('Open a report to see its summary and its sections.', 'Ouvrez un rapport pour voir son résumé et ses sections.');
    await h.click('.tcard.rcard'); await h.wait(2200);
    await h.over('.secs .tcard'); await h.cap('Each section groups the charts on one topic.', 'Chaque section regroupe les graphiques sur un même sujet.');
    await h.click('.secs .tcard'); await h.wait(1500);
    await h.over(p.locator('.rmenu-list .rmenu-sub').nth(2)); await h.cap('The menu on the right lists every chart in the section. Click one to jump straight to it.', 'Le menu de droite présente tous les graphiques de la section. Cliquez sur un titre pour y accéder directement.');
    await h.click(p.locator('.rmenu-list .rmenu-sub').nth(2)); await h.wait(1800);
    await h.over(p.locator('.rmenu-list > button:not(.rmenu-sub):not(.rmenu-top), .rmenu-list button:not(.rmenu-sub):not(.rmenu-top)').nth(3)); await h.cap('The same menu takes you to any other section of the report.', 'Le même menu vous mène à toute autre section du rapport.');
    await h.click(p.locator('.rmenu-list button:not(.rmenu-sub):not(.rmenu-top)').nth(3)); await h.wait(1900);
    await h.over('#rail select'); await h.cap('To switch to another report, use the report list in the left menu.', 'Pour passer à un autre rapport, utilisez la liste des rapports dans le menu de gauche.');
    await outro(h); } },

  charts: { t: ['Work with a chart', 'Travailler avec un graphique'], sub: [], pre: toSection, run: async h => { const p = h.page; const card = p.locator('#main article.card').nth(1);
    await intro(h);
    await card.scrollIntoViewIfNeeded(); await p.evaluate(() => { const c = document.querySelectorAll('#main article.card')[1]; scrollTo({ top: c.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); }); await h.wait(1000);
    await h.over(card.locator('.insight')); await h.cap('Every chart starts with a one-line summary of what it shows.', 'Chaque graphique commence par un résumé d’une ligne de ce qu’il montre.');
    await h.click(card.locator('.lg').nth(1)); await h.cap('Click an item in the legend to hide or show that series.', 'Cliquez sur un élément de la légende pour masquer ou afficher une série.'); await h.click(card.locator('.lg').nth(1));
    await h.click(card.locator('.seg button').nth(1)); await h.cap('Switch to Table to see the exact numbers.', 'Passez à Tableau pour voir les chiffres exacts.'); await h.wait(600);
    await h.click(card.locator('.seg button').nth(0)); await h.wait(500);
    await card.locator('.acts').scrollIntoViewIfNeeded(); await h.wait(500);
    await h.click(card.locator('details.more summary')); await h.cap('Under More, copy the data, download a CSV file, or copy a link that opens the hub at this chart.', 'Sous Plus, copiez les données, téléchargez un fichier CSV ou copiez un lien qui ouvre le carrefour à ce graphique.');
    await h.click(card.locator('.more-menu button').nth(3)); await h.wait(1500);
    await h.over(card.locator('.act.ai')); await h.cap('Explain describes the chart in plain language.', 'Expliquer décrit le graphique en langage clair.');
    await h.over(card.locator('.rel').first()); await h.cap('Related data links the chart to economic figures on the same topic.', 'Données connexes relie le graphique aux données économiques sur le même sujet.');
    await h.click(card.locator('.pop-btn')); await h.cap('Pop out opens the chart larger, on its own.', 'Agrandir ouvre le graphique seul, en plus grand.'); await h.wait(500);
    await p.keyboard.press('Escape'); await outro(h); } },

  data: { t: ['Economic and market data', 'Données économiques et de marché'], sub: [], run: async h => { const p = h.page;
    await intro(h);
    await h.click(h.rail('econ')); await h.wait(1200);
    await h.cap('Economic indicators bring in Statistics Canada and Bank of Canada figures, updated twice a month.', 'Les indicateurs économiques regroupent des données de Statistique Canada et de la Banque du Canada, mises à jour deux fois par mois.');
    await h.over(p.locator('.rmenu-sub').nth(3)); await h.cap('They are grouped by topic. Use the menu on the right to jump to any chart.', 'Ils sont regroupés par sujet. Utilisez le menu de droite pour accéder à un graphique.');
    await h.click(p.locator('.rmenu-sub').nth(3)); await h.wait(2000);
    await h.capOff(); await h.click(h.rail('cities')); await h.wait(1500);
    await h.cap('Cities compares metro areas on population, jobs, income and electric vehicle adoption.', 'Villes compare les régions métropolitaines : population, emplois, revenus et adoption des véhicules électriques.');
    await h.over(p.locator('.cpicks select').first()); await h.wait(500); await p.locator('.cpicks select').first().selectOption({ index: 6 }); await h.wait(1800); await h.scroll(420); await h.wait(900);
    await h.capOff(); await h.click(h.rail('prov')); await h.wait(3000);
    await h.to(760, 420); await h.cap('Vehicles by province shows the vehicles on the road in each province.', 'Véhicules par province présente les véhicules en circulation dans chaque province.'); await h.scroll(380); await h.wait(700);
    await h.capOff(); await h.click(h.rail('jobs')); await h.wait(3000);
    await h.to(760, 420); await h.cap('Auto care jobs covers workers, wages and the job outlook for the trades.', 'Emplois en entretien automobile porte sur les travailleurs, les salaires et les perspectives d’emploi dans les métiers.'); await h.scroll(380); await h.wait(700);
    await outro(h); } },

  ask: { t: ['Ask the data', 'Interroger les données'], sub: [], state: { answer, askDelay: 2000 }, run: async h => { const p = h.page;
    await intro(h);
    await h.capPos('left');
    await h.click(h.rail('ask')); await h.wait(900);
    await h.cap('Ask a question in plain language.', 'Posez une question en langage clair.', 1600);
    await h.type('#drIn', h.L('How many vehicles are on the road in Canada?', 'Combien de véhicules circulent au Canada?'), 45); await p.keyboard.press('Enter'); await h.wait(3200);
    await h.cap('Answers come only from the figures in the hub, and each one names its source.', 'Les réponses proviennent uniquement des données du carrefour, et chacune indique sa source.');
    await h.capOff();
    await h.type('#drIn', h.L('What should my shop do about that?', 'Que devrait faire mon atelier?'), 45); await p.keyboard.press('Enter'); await h.wait(3200);
    await h.cap('It reports what the data shows. It does not give advice or recommendations.', 'L’outil présente ce que montrent les données. Il ne donne ni conseils ni recommandations.');
    await h.cap('You can ask up to 30 questions an hour. Check important numbers in the chart before you quote them.', 'Vous pouvez poser jusqu’à 30 questions par heure. Vérifiez les chiffres importants dans le graphique avant de les citer.');
    await h.over('#drNew'); await h.cap('New chat starts over. Close returns you to the page.', 'Nouvelle conversation recommence à zéro. Fermer vous ramène à la page.');
    await h.click('#drClose');
    await outro(h); } },

  studio: { t: ['Build your own report', 'Créer votre propre rapport'], sub: ['Report Studio', 'Studio de rapports'], pre: toSection, run: async h => { const p = h.page;
    await intro(h);
    await p.locator('#main article.card').first().locator('.acts').scrollIntoViewIfNeeded(); await h.wait(600);
    await h.over(p.locator('.rs-add').nth(0)); await h.cap('On any chart, choose Add to Report Studio.', 'Sur un graphique, choisissez Ajouter au Studio de rapports.'); await h.click(p.locator('.rs-add').nth(0)); await h.wait(900);
    await p.locator('#main article.card').nth(1).locator('.acts').scrollIntoViewIfNeeded(); await h.wait(600);
    await h.click(p.locator('.rs-add').nth(1)); await h.cap('Collect as many as 50 charts and tables.', 'Vous pouvez recueillir jusqu’à 50 graphiques et tableaux.');
    await h.capOff(); await h.click(h.rail('studio')); await h.wait(1300);
    await h.cap('Report Studio keeps your collection and your reports.', 'Le Studio de rapports conserve votre collection et vos rapports.');
    await h.capOff(); await h.click('#rsNew'); await h.wait(1200);
    await p.locator('#rsTitle').click(); await p.keyboard.press('Control+A'); await p.keyboard.type(h.L('Younger owners: what we learned', 'Jeunes propriétaires : ce que nous avons appris'), { delay: 45 }); await h.cap('Give your report a title.', 'Donnez un titre à votre rapport.', 1500);
    await h.click(p.locator('.rs-primary').first()); await h.wait(900); await h.click(p.locator('.rs-primary').first()); await h.wait(900);
    await h.cap('Add items from your collection. Each one goes on its own page.', 'Ajoutez des éléments de votre collection. Chacun est placé sur sa propre page.');
    await h.scroll(520); await h.cap('Add headings, captions and text, choose a page layout, and drag pages to reorder them.', 'Ajoutez des titres, des légendes et du texte, choisissez une mise en page et faites glisser les pages pour les réordonner.');
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await h.wait(900);
    await h.click('#rsSaveBtn'); await h.cap('Save your work. You can keep up to 20 reports.', 'Enregistrez votre travail. Vous pouvez conserver jusqu’à 20 rapports.');
    await h.over('#rsPdf'); await h.wait(500); await h.over('#rsPpt'); await h.cap('When it is ready, download it as a PDF or a PowerPoint file.', 'Quand il est prêt, téléchargez-le en format PDF ou PowerPoint.');
    await h.click('.rs-back'); await h.wait(1200); await h.cap('Your reports stay here until you delete them.', 'Vos rapports restent ici jusqu’à ce que vous les supprimiez.');
    await outro(h); } },

  language: { t: ['English and French', 'Français et anglais'], sub: [], pre: toSection, run: async h => { const p = h.page;
    await intro(h);
    await h.over('.lang-btn'); await h.cap('The hub works in English and French. Switch with the button at the top right.', 'Le carrefour fonctionne en français et en anglais. Changez de langue avec le bouton en haut à droite.');
    await h.click('.lang-btn'); await h.wait(2600); await h.to(700, 380, 500);
    await h.cap('When a report exists in both languages, you stay on the same page in the other language.', 'Quand un rapport existe dans les deux langues, vous restez sur la même page dans l’autre langue.');
    await h.scroll(420); await h.cap('Menus, charts and Ask the data all follow the language you choose.', 'Les menus, les graphiques et l’outil Interroger les données suivent la langue choisie.');
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await h.wait(800);
    await h.click('.lang-btn'); await h.wait(2600); await h.to(700, 380, 500);
    await h.cap('Switch back at any time. The hub remembers your choice.', 'Revenez à l’autre langue en tout temps. Le carrefour retient votre choix.');
    await outro(h); } },

  signin: { t: ['Sign in with an emailed code', 'Se connecter avec un code reçu par courriel'], sub: [], signedIn: false, run: async h => { const p = h.page;
    await intro(h);
    await h.cap('Go to research.aiacanada.com and find the sign-in box.', 'Rendez-vous à research.aiacanada.com et repérez la zone de connexion.');
    await h.type('#email', 'alex@example.com', 50); await h.cap('Enter your work email, or the email you used to buy a report.', 'Entrez votre courriel professionnel, ou celui utilisé pour acheter un rapport.');
    await h.click(p.locator('form.gate-form button').first()); await h.wait(1500);
    await h.cap('We email you a sign-in code. There is no password to remember.', 'Nous vous envoyons un code de connexion par courriel. Aucun mot de passe à retenir.');
    await h.type('#otp', '482913', 140); await h.wait(400);
    await h.click(p.locator('form.gate-form button').first()); await h.wait(2600); await h.to(640, 300, 500);
    await h.cap('Enter the code and you are in. Use the same email every time.', 'Entrez le code et vous y êtes. Utilisez toujours le même courriel.');
    await h.click('#profileBtn'); await h.cap('To sign out, open the menu under your email.', 'Pour vous déconnecter, ouvrez le menu sous votre courriel.'); await h.over('#signOut'); await h.wait(900);
    await outro(h); } },

  overview: { t: ['A quick tour of the Research Hub', 'Tour d’horizon du Carrefour de recherche'], sub: [], state: { answer, askDelay: 1800 }, run: async h => { const p = h.page;
    await intro(h);
    await h.cap('All of AIA Canada’s research in one place.', 'Toute la recherche d’AIA Canada au même endroit.');
    await h.click('.tcard.rcard'); await h.wait(1600); await h.click('.secs .tcard'); await h.wait(1400);
    await h.cap('Read each report as interactive charts, section by section.', 'Consultez chaque rapport sous forme de graphiques interactifs, section par section.');
    const card = p.locator('#main article.card').nth(1); await p.evaluate(() => { const c = document.querySelectorAll('#main article.card')[1]; scrollTo({ top: c.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); }); await h.wait(1000);
    await h.click(card.locator('.seg button').nth(1)); await h.cap('See the numbers behind any chart, copy them or download them.', 'Voyez les chiffres derrière chaque graphique, copiez-les ou téléchargez-les.');
    await h.capOff(); await card.locator('.acts').scrollIntoViewIfNeeded(); await h.wait(400); await h.click(card.locator('.rs-add')); await h.wait(700);
    await h.capPos('left'); await h.click(h.rail('ask')); await h.wait(800);
    await h.type('#drIn', h.L('How many vehicles are on the road in Canada?', 'Combien de véhicules circulent au Canada?'), 40); await p.keyboard.press('Enter'); await h.wait(3000);
    await h.cap('Ask a question and get an answer drawn only from the hub’s data, with its sources.', 'Posez une question et obtenez une réponse tirée uniquement des données du carrefour, avec ses sources.');
    await h.click('#drClose'); await h.capOff(); await h.capPos('');
    await h.click(h.rail('econ')); await h.wait(1300); await h.scroll(700, 1200);
    await h.cap('Follow the economy: prices, vehicles, jobs and interest rates.', 'Suivez l’économie : prix, véhicules, emplois et taux d’intérêt.');
    await h.capOff(); await h.click(h.rail('studio')); await h.wait(1300);
    await h.cap('Collect charts in Report Studio, build your own report and download it as a PDF or PowerPoint.', 'Recueillez des graphiques dans le Studio de rapports, créez votre propre rapport et téléchargez-le en PDF ou en PowerPoint.');
    await h.capOff(); await h.card(h.L('AIA Canada', 'AIA Canada'), h.L('Explore the Research Hub', 'Explorez le Carrefour de recherche'), 'research.aiacanada.com', 2600); } },
};
const CAPS = {};
(async () => { const [, , which, langs, mode] = process.argv; const names = which === 'all' ? Object.keys(CLIPS) : which.split(','); let bad = 0;
  for (const n of names) for (const lang of (langs || 'en').split(',')) { const c = CLIPS[n];
    const ok = await film(n, lang, { dry: mode === 'dry', voice: mode !== 'silent', signedIn: c.signedIn, state: c.state }, async h => { h.clip = c; h.name = n; h.dry = mode === 'dry'; if (c.pre) await c.pre(h); if (mode === 'dry') { h.start = async () => {}; const cap = h.cap; let i = 0; h.cap = async (a, b, ms) => { CAPS[n] = CAPS[n] || { en: [], fr: [] }; if (lang === 'en') { CAPS[n].en.push(a); CAPS[n].fr.push(b); } await h.page.evaluate(x => window.__cap(x), h.L(a, b)); await h.wait(500); await h.shot(`dry-${n}-${lang}-${String(++i).padStart(2, '0')}.jpg`); }; h.to = async (x, y) => { await h.page.mouse.move(x, y); }; h.scroll = async dy => { await h.page.mouse.wheel(0, dy); await h.wait(300); }; }
      await c.run(h); });
    if (!ok) bad++; }
  if (mode === 'dry') { for (const n of Object.keys(CAPS)) CAPS[n].t = CLIPS[n].t; require('fs').writeFileSync(__dirname + '/caps-' + names.join('_').slice(0, 40) + '.json', JSON.stringify(CAPS, null, 1)); }
  process.exit(bad ? 1 : 0); })();
