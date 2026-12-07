// Espace de travail : data-page = login | list | new | profil | demandes
(function () {
  var C = window.KWAA, page = document.body.getAttribute('data-page');
  var $ = function (i) { return document.getElementById(i); };
  var db = supabase.createClient(C.url, C.key);
  function say(t, bad) {
    var m = $('msg'); if (!m) return; m.textContent = t || ''; m.className = bad ? 'err' : '';
    if (t && m.scrollIntoView) m.scrollIntoView({ block: 'center' });
  }
  function go(u) { location.href = u; }
  function pub(bucket, p) { return C.url + '/storage/v1/object/public/' + bucket + '/' + p; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(); }

  if (page === 'login') return login();

  // Pages protégées : sans session, retour à la connexion.
  db.auth.getSession().then(function (r) {
    if (!r.data.session) return go('admin.html');
    var u = r.data.session.user;
    db.from('profiles').select('*').eq('id', u.id).single().then(function (p) {
      document.body.hidden = false;
      if (p.error) { return say('Profil introuvable (' + p.error.message + '). Avez-vous exécuté supabase/profils.sql ?', true); }
      var me = p.data, admin = me.role === 'admin';
      $('who').textContent = (me.display_name || u.email) + (admin ? ' · admin' : ' · contributeur');
      $('out').onclick = function () { db.auth.signOut().then(function () { go('admin.html'); }); };
      if ($('notice')) $('notice').hidden = !!me.display_name;
      if (page === 'list') list(admin);
      if (page === 'new') create(u, admin, me);
      if (page === 'profil') profil(u, me);
      if (page === 'demandes') demandes(admin);
      if (page === 'temoignages') temoignages(admin);
    });
  }).catch(function () { document.body.hidden = false; say('Connexion impossible. Vérifiez votre réseau.', true); });

  function login() {
    db.auth.getSession().then(function (r) { if (r.data.session) go('admin-projets.html'); });
    $('login').onsubmit = function (e) {
      e.preventDefault(); say('Connexion…');
      db.auth.signInWithPassword({ email: this.email.value, password: this.pw.value }).then(function (r) {
        if (r.error) return say('Connexion refusée : ' + r.error.message, true);
        go('admin-projets.html');
      });
    };
  }
  // Demandes de projet envoyées par les clients (réservé aux admins)
  function demandes(admin) {
    var ul = $('list');
    if (!admin) { ul.textContent = ''; return say('Cette page est réservée aux administrateurs.', true); }
    function esc(t) { return t == null ? '' : String(t); }
    function row(d) {
      var li = document.createElement('li'); li.className = 'adm-req';
      var b = document.createElement('div'); b.className = 'adm-info';
      var h = document.createElement('strong'); h.textContent = d.name; b.appendChild(h);
      var st = document.createElement('span'); st.className = 'badge ' + (d.state === 'nouvelle' ? 'pending' : 'published');
      st.textContent = d.state === 'nouvelle' ? 'Nouvelle' : 'Traitée'; h.appendChild(document.createTextNode(' ')); h.appendChild(st);
      var d1 = document.createElement('p'); d1.className = 'adm-meta';
      d1.textContent = new Date(d.created_at).toLocaleString('fr-FR') + ' · ' + esc(d.kind) + (d.place ? ' · ' + d.place : ''); b.appendChild(d1);
      var c = document.createElement('p');
      var tel = document.createElement('a'); tel.href = 'tel:' + d.phone.replace(/[^+\d]/g, ''); tel.textContent = d.phone; c.appendChild(tel);
      var wa = document.createElement('a'); wa.href = 'https://wa.me/' + d.phone.replace(/\D/g, ''); wa.textContent = 'WhatsApp'; wa.target = '_blank'; wa.rel = 'noopener';
      c.appendChild(document.createTextNode(' · ')); c.appendChild(wa);
      if (d.email) { var em = document.createElement('a'); em.href = 'mailto:' + d.email; em.textContent = d.email; c.appendChild(document.createTextNode(' · ')); c.appendChild(em); }
      b.appendChild(c);
      if (d.message) { var m = document.createElement('p'); m.textContent = d.message; b.appendChild(m); }
      li.appendChild(b);
      var act = document.createElement('div'); act.className = 'adm-actions';
      act.appendChild(btn(d.state === 'nouvelle' ? 'Marquer traitée' : 'Remettre en nouvelle', function () {
        db.from('requests').update({ state: d.state === 'nouvelle' ? 'traitee' : 'nouvelle' }).eq('id', d.id).then(function (r) {
          if (r.error) return say('Erreur : ' + r.error.message, true); load();
        });
      }, 'solid'));
      act.appendChild(btn('Supprimer', function () {
        if (!confirm('Supprimer cette demande ?')) return;
        db.from('requests').delete().eq('id', d.id).then(function (r) {
          if (r.error) return say('Erreur : ' + r.error.message, true); load();
        });
      }));
      li.appendChild(act); return li;
    }

    function load() {
      db.from('requests').select('*').order('created_at', { ascending: false }).then(function (r) {
        if (r.error) return say('Erreur : ' + r.error.message + ' (avez-vous exécuté supabase/demandes.sql ?)', true);
        ul.textContent = ''; say('');
        $('empty').hidden = r.data.length > 0;
        r.data.forEach(function (d) { ul.appendChild(row(d)); });
      });
    }
    load();
  }
  // Modération des témoignages (admins seulement) : on valide ou refuse, jamais on ne modifie le texte
  function temoignages(admin) {
    var ul = $('list');
    if (!admin) { ul.textContent = ''; return say('Cette page est réservée aux administrateurs.', true); }
    var LAB = { pending: 'En attente', approved: 'Publié', rejected: 'Refusé' };
    function set(t, s) {
      db.from('testimonials').update({ state: s }).eq('id', t.id).then(function (r) {
        if (r.error) return say('Erreur : ' + r.error.message, true); load();
      });
    }
    function row(t) {
      var li = document.createElement('li'); li.className = 'adm-req';
      var b = document.createElement('div'); b.className = 'adm-info';
      var h = document.createElement('strong'); h.textContent = t.author_name + ' ';
      var st = document.createElement('span'); st.className = 'badge ' + (t.state === 'approved' ? 'published' : t.state === 'rejected' ? 'rejected' : 'pending');
      st.textContent = LAB[t.state]; h.appendChild(st); b.appendChild(h);
      var m = document.createElement('p'); m.className = 'adm-meta';
      m.textContent = 'Projet : ' + (t.projects ? t.projects.title : '(supprimé)') + ' · ' + new Date(t.created_at).toLocaleString('fr-FR') + ' · Contact (privé) : ' + t.contact;
      b.appendChild(m);
      var q = document.createElement('p'); q.textContent = '« ' + t.message + ' »'; b.appendChild(q);
      li.appendChild(b);
      var act = document.createElement('div'); act.className = 'adm-actions';
      if (t.state !== 'approved') act.appendChild(btn('Approuver', function () { set(t, 'approved'); }, 'solid'));
      if (t.state === 'approved') act.appendChild(btn('Retirer', function () { set(t, 'pending'); }));
      if (t.state === 'pending') act.appendChild(btn('Refuser', function () { set(t, 'rejected'); }));
      act.appendChild(btn('Supprimer', function () {
        if (!confirm('Supprimer ce témoignage ?')) return;
        db.from('testimonials').delete().eq('id', t.id).then(function (r) {
          if (r.error) return say('Erreur : ' + r.error.message, true); load();
        });
      }));
      li.appendChild(act); return li;
    }
    function load() {
      db.from('testimonials').select('*, projects(title)').order('created_at', { ascending: false }).then(function (r) {
        if (r.error) return say('Erreur : ' + r.error.message + ' (avez-vous exécuté le SQL des témoignages ?)', true);
        ul.textContent = ''; say('');
        $('empty').hidden = r.data.length > 0;
        var order = { pending: 0, approved: 1, rejected: 2 };
        r.data.sort(function (a, b) { return order[a.state] - order[b.state]; });
        r.data.forEach(function (t) { ul.appendChild(row(t)); });
      });
    }
    load();
  }

  function btn(t, fn, c) { var b = document.createElement('button'); b.className = 'btn' + (c ? ' ' + c : ''); b.textContent = t; b.onclick = fn; return b; }

  // ---- Liste des projets
  function list(admin) {
    $('lt').textContent = admin ? 'Tous les projets' : 'Vos projets';
    var q = location.search.match(/ok=(\w+)/);
    if (q) say(q[1] === 'published' ? 'Projet publié.' : 'Projet envoyé : il sera visible après validation par un administrateur.');
    function setState(id, s) { return db.from('projects').update({ state: s }).eq('id', id).then(load); }
    function load() {
      db.from('projects').select('id,title,state,image_path,location,author').order('created_at', { ascending: false }).then(function (r) {
        var rows = r.data || [], ids = []; rows.forEach(function (p) { if (ids.indexOf(p.author) < 0) ids.push(p.author); });
        var who = ids.length ? db.from('architects').select('id,display_name').in('id', ids) : Promise.resolve({ data: [] });
        who.then(function (w) {
          var names = {}; (w.data || []).forEach(function (a) { names[a.id] = a.display_name; });
          var ul = $('list'); ul.textContent = ''; $('empty').hidden = rows.length > 0;
          rows.forEach(function (p) {
            var li = document.createElement('li'), info = document.createElement('div'); info.className = 'adm-info';
            if (p.image_path) { var im = new Image(); im.src = pub('projets', p.image_path); im.alt = ''; im.className = 'adm-thumb'; info.appendChild(im); }
            var t = document.createElement('div'), n = document.createElement('strong'); n.textContent = p.title; t.appendChild(n);
            t.appendChild(document.createElement('br'));
            var g = document.createElement('span'); g.className = 'badge ' + p.state;
            g.textContent = { pending: 'En attente', published: 'Publié', rejected: 'Refusé' }[p.state]; t.appendChild(g);
            var by = [p.location, names[p.author] ? 'par ' + names[p.author] : ''].filter(Boolean).join(' · ');
            if (by) { var l = document.createElement('small'); l.className = 'adm-by'; l.textContent = by; t.appendChild(l); }
            info.appendChild(t); li.appendChild(info);
            if (admin) {
              var a = document.createElement('div'); a.className = 'adm-actions';
              if (p.state !== 'published') a.appendChild(btn('Publier', function () { setState(p.id, 'published'); }, 'solid'));
              else a.appendChild(btn('Retirer', function () { setState(p.id, 'pending'); }));
              if (p.state === 'pending') a.appendChild(btn('Refuser', function () { setState(p.id, 'rejected'); }));
              a.appendChild(btn('Supprimer', function () {
                if (confirm('Supprimer définitivement ce projet ?'))
                  db.from('projects').delete().eq('id', p.id).then(function () { if (p.image_path) db.storage.from('projets').remove([p.image_path]); load(); });
              }));
              li.appendChild(a);
            }
            ul.appendChild(li);
          });
        });
      });
    }
    load();
  }

  // Réduit une photo à 1600 px max (économise les données mobiles).
  function shrink(file) {
    return new Promise(function (ok, ko) {
      var i = new Image(); i.onload = function () {
        var s = Math.min(1, 1600 / i.width), c = document.createElement('canvas'); c.width = i.width * s; c.height = i.height * s;
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); c.toBlob(ok, 'image/jpeg', .8);
      }; i.onerror = ko; i.src = URL.createObjectURL(file);
    });
  }
  // Recadre une photo de profil en carré.
  function square(file, size) {
    return new Promise(function (ok, ko) {
      var i = new Image(); i.onload = function () {
        var s = Math.min(i.width, i.height), c = document.createElement('canvas'); c.width = c.height = size;
        c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, size, size); c.toBlob(ok, 'image/jpeg', .85);
      }; i.onerror = ko; i.src = URL.createObjectURL(file);
    });
  }

  // ---- Nouveau projet
  function create(user, admin, me) {
    if (!me.display_name) { $('send').disabled = true; }
    $('new').onsubmit = function (e) {
      e.preventDefault(); var f = this, b = $('send'); b.disabled = true; say('Envoi en cours…');
      var d = new FormData(f), file = d.get('img'), rec = {};
      ['title', 'category', 'work_status', 'location', 'challenge', 'solution', 'surface', 'delay'].forEach(function (k) { rec[k] = d.get(k) || null; });
      rec.state = admin ? 'published' : 'pending';
      var up = file && file.size ? shrink(file).then(function (bl) {
        var p = user.id + '/' + Date.now() + '.jpg';
        return db.storage.from('projets').upload(p, bl, { contentType: 'image/jpeg' }).then(function (r) { if (r.error) throw r.error; rec.image_path = p; });
      }) : Promise.resolve();
      up.then(function () { return db.from('projects').insert(rec); }).then(function (r) {
        if (r.error) throw r.error; go('admin-projets.html?ok=' + rec.state);
      })
        .catch(function (err) { say('Erreur : ' + (err.message || err), true); b.disabled = false; });
    };
  }

  // ---- Mon profil
  function profil(u, me) {
    var f = $('prof');
    f.display_name.value = me.display_name || ''; f.specialty.value = me.specialty || '';
    f.city.value = me.city || ''; f.bio.value = me.bio || ''; f.show_photo.checked = me.show_photo !== false;
    ['title', 'diploma', 'order_no', 'experience', 'skills'].forEach(function (k) { f[k].value = me[k] || ''; });
    function preview() {
      var s = $('prev'); s.textContent = '';
      if (me.avatar_path) { var i = new Image(); i.src = pub('avatars', me.avatar_path); i.alt = ''; s.appendChild(i); }
      else s.textContent = initials(me.display_name);
    }
    preview();
    f.onsubmit = function (e) {
      e.preventDefault(); var b = $('send'); b.disabled = true; say('Enregistrement…');
      var d = new FormData(f), file = d.get('img'), old = me.avatar_path, newPath = null;
      var rec = {
        display_name: (d.get('display_name') || '').trim(), specialty: d.get('specialty') || null,
        city: d.get('city') || null, bio: d.get('bio') || null, show_photo: f.show_photo.checked,
        title: d.get('title') || null, diploma: d.get('diploma') || null, order_no: d.get('order_no') || null,
        experience: d.get('experience') || null, skills: d.get('skills') || null
      };
      var up = file && file.size ? square(file, 600).then(function (bl) {
        newPath = u.id + '/avatar-' + Date.now() + '.jpg';
        return db.storage.from('avatars').upload(newPath, bl, { contentType: 'image/jpeg' }).then(function (r) { if (r.error) throw r.error; rec.avatar_path = newPath; });
      }) : Promise.resolve();
      up.then(function () { return db.from('profiles').update(rec).eq('id', u.id); }).then(function (r) {
        if (r.error) throw r.error;
        if (newPath && old) db.storage.from('avatars').remove([old]);
        me.display_name = rec.display_name; if (newPath) me.avatar_path = newPath;
        preview(); $('who').textContent = rec.display_name + (me.role === 'admin' ? ' · admin' : ' · contributeur');
        say('Profil enregistré.'); b.disabled = false; f.img.value = '';
      })
        .catch(function (err) { say('Erreur : ' + (err.message || err), true); b.disabled = false; });
    };
  }
})();
