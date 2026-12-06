// Affichage public : projets (avec la signature de l'architecte), liste des architectes, fiche d'un architecte.
// Sans réseau ou sans configuration : les exemples du HTML restent affichés.
(function () {
  var C = window.KWAA;
  if (!C || C.url.indexOf('VOTRE') > -1) return;
  var CAT = { res: 'Résidentiel', urb: 'Urbanisme', des: 'Design intérieur', ins: 'Institutions' },
    ST = { realise: 'Réalisé', chantier: 'En chantier', etude: 'Projet d’étude', visuel: 'Visualisation' };
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }
  function api(path) { return fetch(C.url + '/rest/v1/' + path, { headers: { apikey: C.key } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }
  function pub(bucket, p) { return C.url + '/storage/v1/object/public/' + bucket + '/' + p; }
  function initials(n) { return n.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(); }
  function avatar(a, big) {
    var s = el('span', 'avatar' + (big ? ' big' : ''));
    if (a.avatar_path) { var i = new Image(); i.src = pub('avatars', a.avatar_path); i.alt = ''; i.loading = 'lazy'; s.appendChild(i); }
    else s.textContent = initials(a.display_name || '?');
    return s;
  }
  function row(dl, k, v) { if (v) { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', v)); } }
  function line(a) { return [a.specialty, a.city].filter(Boolean).join(' · '); }

  // Une carte de projet. Si l'architecte est connu, sa signature s'affiche en bas.
  function card(p, a) {
    var li = el('li', 'project'); li.setAttribute('data-cat', p.category);
    var f = el('div', 'frame');
    if (p.image_path) {
      var i = new Image(); i.loading = 'lazy'; i.alt = p.title + (p.location ? ', ' + p.location : '');
      i.src = pub('projets', p.image_path); i.className = 'photo'; f.appendChild(i);
    }
    li.appendChild(f);
    li.appendChild(el('p', 'meta', CAT[p.category] + ' · ' + ST[p.work_status]));
    li.appendChild(el('h3', '', p.title));
    var dl = el('dl'); row(dl, 'Lieu', p.location); row(dl, 'Défi', p.challenge); row(dl, 'Solution', p.solution);
    row(dl, 'Surface', p.surface); row(dl, 'Délai', p.delay); li.appendChild(dl);
    if (a) {
      var b = el('a', 'byline'); b.href = 'architecte.html?id=' + encodeURIComponent(a.id);
      b.appendChild(avatar(a)); b.appendChild(el('span', '', a.display_name)); li.appendChild(b);
    }
    return li;
  }
  function authorsOf(list) {
    var ids = []; list.forEach(function (p) { if (p.author && ids.indexOf(p.author) < 0) ids.push(p.author); });
    if (!ids.length) return Promise.resolve({});
    return api('architects?id=in.(' + ids.join(',') + ')&select=*').then(function (r) {
      var m = {}; r.forEach(function (a) { m[a.id] = a; }); return m;
    });
  }

  // 1. Grille de projets (page Projets : tous ; accueil : les 3 derniers)
  var grid = document.getElementById('grille') || document.getElementById('grille-accueil');
  if (grid) {
    var limit = grid.id === 'grille-accueil' ? 3 : 100;
    api('projects?state=eq.published&order=created_at.desc&limit=' + limit + '&select=*').then(function (list) {
      if (!list.length) return;
      authorsOf(list).then(function (m) {
        grid.textContent = '';
        list.forEach(function (p) { grid.appendChild(card(p, m[p.author])); });
      });
    });
  }
  // Détails professionnels (renseignés par chaque architecte dans « Mon profil »)
  function details(a) {
    var ul = el('ul', 'bio-list');
    [['Diplôme', a.diploma], ['Inscription à l\'Ordre', a.order_no], ['Expérience', a.experience], ['Compétences', a.skills]].forEach(function (x) {
      if (x[1]) ul.appendChild(el('li', '', x[0] + ' : ' + x[1]));
    });
    return ul.children.length ? ul : null;
  }

  // 1b. Page « L'agence » : les fondateurs, générés depuis les profils des administrateurs
  var fond = document.getElementById('fondateurs');
  if (fond) {
    api('architects?team=eq.true&select=*&order=display_name.asc').then(function (list) {
      if (!list.length) return;
      fond.textContent = '';
      list.forEach(function (a) {
        var art = el('article', 'founder'), top = el('div', 'founder-top'); top.appendChild(avatar(a, true)); art.appendChild(top);
        art.appendChild(el('p', 'role', a.title || a.specialty || 'Architecte'));
        var h = el('h3'), l = el('a', '', a.display_name); l.href = 'architecte.html?id=' + encodeURIComponent(a.id); h.appendChild(l); art.appendChild(h);
        if (a.bio) art.appendChild(el('p', '', a.bio));
        var d = details(a); if (d) art.appendChild(d);
        fond.appendChild(art);
      });
    });
  }
  // 2. Liste des architectes (membres du cabinet)
  var liste = document.getElementById('liste-architectes');
  if (liste) {
    api('architects?team=eq.true&select=*&order=display_name.asc').then(function (list) {
      if (!list.length) return;
      liste.textContent = '';
      list.forEach(function (a) {
        var li = el('li'), l = el('a', 'archi-card'); l.href = 'architecte.html?id=' + encodeURIComponent(a.id);
        l.appendChild(avatar(a, true)); l.appendChild(el('strong', '', a.display_name));
        if (line(a)) l.appendChild(el('small', '', line(a)));
        if (a.bio) l.appendChild(el('p', '', a.bio.length > 140 ? a.bio.slice(0, 140) + '…' : a.bio));
        li.appendChild(l); liste.appendChild(li);
      });
    });
  }

  // 3. Fiche d'un architecte : profil + ses projets publiés
  var fiche = document.getElementById('fiche-architecte');
  if (fiche) {
    var id = new URLSearchParams(location.search).get('id') || '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) { fiche.textContent = 'Architecte introuvable.'; return; }
    api('architects?id=eq.' + id + '&select=*').then(function (r) {
      var a = r[0];
      if (!a) { fiche.textContent = 'Architecte introuvable.'; return; }
      document.title = a.display_name + ' · KWA WOTE Architecture & Associés';
      fiche.textContent = '';
      var head = el('div', 'archi-head'); head.appendChild(avatar(a, true));
      var t = el('div'); t.appendChild(el('h1', '', a.display_name));
      if (line(a)) t.appendChild(el('p', '', line(a)));
      head.appendChild(t); fiche.appendChild(head);
      if (a.bio) fiche.appendChild(el('p', 'vision', a.bio));
      var dd = details(a); if (dd) fiche.appendChild(dd);
      var c = el('a', 'btn solid', 'Contacter le cabinet'); c.href = 'contact.html'; fiche.appendChild(c);
      var g = document.getElementById('grille-architecte');
      api('projects?state=eq.published&author=eq.' + id + '&order=created_at.desc&select=*').then(function (list) {
        if (!list.length) { g.parentNode.insertBefore(el('p', '', 'Aucun projet publié pour le moment.'), g); return; }
        list.forEach(function (p) { g.appendChild(card(p, null)); });
      });
    });
  }
})();
