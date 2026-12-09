/* Site footer for the standalone data pages (Vehicles by province, Auto care jobs, Ontario, Quebec).
   Skipped when the page is shown inside the Research Hub, which has its own footer. */
(function () {
  if (window.self !== window.top || document.documentElement.classList.contains('embed')) return;
  var fr = false; try { fr = localStorage.getItem('hubLang') === 'fr'; } catch (e) {}
  var T = fr ? { name: 'Association des industries de l’automobile du Canada', tag: 'Ensemble, on fait avancer le Canada.', toll: 'Sans frais : 1-800-808-2920', member: 'Devenir membre', aff: 'Devenir affilié', media: 'Trousse média',
      hub: 'Portail de recherche', home: 'Accueil du portail', welcome: 'Mot de bienvenue et démonstrations', contact: 'Nous joindre', family: 'Notre famille', rights: 'Association des industries de l’automobile du Canada. Tous droits réservés.', privacy: 'Politique de confidentialité' }
    : { name: 'Automotive Industries Association of Canada', tag: 'We keep Canada moving.', toll: 'Toll free: 1-800-808-2920', member: 'Become a member', aff: 'Become an affiliate', media: 'Media kit',
      hub: 'Research Hub', home: 'Research Hub home', welcome: 'Welcome and demos', contact: 'Contact us', family: 'Our family', rights: 'Automotive Industries Association of Canada. All rights reserved.', privacy: 'Privacy policy' };
  var css = '.sitefoot{background:#192b56;color:#d9e3f2;margin-top:40px;position:relative;font-family:"Sofia Sans","Segoe UI",system-ui,Arial,sans-serif;font-size:15px;line-height:1.5;text-align:left}'
    + '.sitefoot:before{content:"";position:absolute;left:0;right:0;top:0;height:5px;background:#e21c47}'
    + '.sitefoot .in{display:grid;grid-template-columns:minmax(0,1.6fr) repeat(3,minmax(0,1fr));gap:32px;max-width:1180px;margin:0 auto;padding:44px 24px 32px}'
    + '.sitefoot a{color:#fff;text-decoration:none}.sitefoot a:hover{text-decoration:underline}'
    + '.sitefoot .mark b{font-size:34px;font-weight:900;letter-spacing:-.02em;color:#fff}.sitefoot .mark span{font-size:18px;font-weight:700;color:#84c8e3;margin-left:6px}'
    + '.sitefoot .name{margin:6px 0 0;font-weight:700;color:#fff}.sitefoot .tag{margin:4px 0 14px;color:#ff5578;font-weight:800;text-transform:uppercase;letter-spacing:.06em;font-size:13px}'
    + '.sitefoot address{font-style:normal;line-height:1.7;font-size:14px}.sitefoot h3{margin:0 0 12px;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#84c8e3}'
    + '.sitefoot ul{list-style:none;margin:0;padding:0;display:grid;gap:9px}'
    + '.sitefoot .bottom{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;max-width:1180px;margin:0 auto;padding:16px 24px;border-top:1px solid rgba(255,255,255,.15);font-size:13px;color:#a9bcd6}'
    + '@media(max-width:900px){.sitefoot .in{grid-template-columns:repeat(2,minmax(0,1fr))}.sitefoot .brand{grid-column:1/-1}}@media(max-width:560px){.sitefoot .in{grid-template-columns:1fr;padding:34px 16px 24px}.sitefoot .bottom{padding:14px 16px}}@media print{.sitefoot{display:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var li = function (t, u) { return '<li><a href="' + u + '">' + t + '</a></li>'; };
  var f = document.createElement('footer'); f.className = 'sitefoot'; f.lang = fr ? 'fr' : 'en';
  f.innerHTML = '<div class="in"><div class="brand"><a class="mark" href="https://www.aiacanada.com/"><b>AIA</b><span>Canada</span></a><p class="name">' + T.name + '</p><p class="tag">' + T.tag + '</p>'
    + '<address>' + (fr ? 'C. P. 11356, succ. H' : 'PO Box 11356 STN H') + '<br>Nepean, ON K2H 7V1<br>Canada<br><a href="tel:+18008082920">' + T.toll + '</a><br><a href="mailto:info@aiacanada.com">info@aiacanada.com</a></address></div>'
    + '<div><h3>AIA Canada</h3><ul>' + li('aiacanada.com', 'https://www.aiacanada.com/') + li(T.member, 'https://join.aiacanada.com') + li(T.aff, 'https://join.aiacanada.com/join-aia-canada/become-an-industry-engagement-network-affiliate') + li(T.media, 'https://www.aiacanada.com/media/media-kit/') + '</ul></div>'
    + '<div><h3>' + T.hub + '</h3><ul>' + li(T.home, '../') + li(T.welcome, '../welcome/') + li(T.contact, 'mailto:brian.beehler@aiacanada.com') + '</ul></div>'
    + '<div><h3>' + T.family + '</h3><ul>' + li('CCIF', 'https://www.ccif.ca/') + li('I-CAR Canada', 'https://www.i-car.ca/') + '</ul></div></div>'
    + '<div class="bottom"><span>© ' + new Date().getFullYear() + ' ' + T.rights + '</span><a href="https://aiacanada.com/privacy-policy/">' + T.privacy + '</a></div>';
  document.body.appendChild(f);
})();
