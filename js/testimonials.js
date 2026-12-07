// Témoignages : liste publique (approuvés seulement) + formulaire de dépôt (en attente de validation).
(function () {
    var C = window.KWAA; if (!C || !C.url || C.url.indexOf('VOTRE') > -1) return;
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }
    function api(p) { return fetch(C.url + '/rest/v1/' + p, { headers: { apikey: C.key } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }

    var list = document.getElementById('liste-temoignages');
    if (list) {
        var lim = list.getAttribute('data-limit');
        api('public_testimonials?select=*&order=created_at.desc' + (lim ? '&limit=' + lim : '')).then(function (rows) {
            if (!rows.length) { if (!list.getAttribute('data-keep')) list.innerHTML = '<p>Les premiers témoignages de nos clients seront publiés ici.</p>'; return; }
            list.textContent = '';
            rows.forEach(function (t) {
                var f = el('figure', 'quote'), b = el('blockquote', '', t.message); f.appendChild(b);
                var c = el('figcaption'), ci = el('cite', '', t.author_name + ' · ');
                var a = el('a', '', t.project_title); a.href = 'projets.html'; ci.appendChild(a); c.appendChild(ci); f.appendChild(c);
                list.appendChild(f);
            });
        });
    }

    var f = document.getElementById('form-temoignage'); if (!f) return;
    var sel = f.projet, msg = f.querySelector('.form-msg'), btn = f.querySelector('button[type=submit]');
    function say(t, bad) { msg.textContent = t; msg.style.color = bad ? '#9b1c1c' : '#2E4A3B'; }
    api('projects?state=eq.published&select=id,title,location&order=title.asc').then(function (ps) {
        if (!ps.length) { sel.innerHTML = '<option value="">Aucun projet publié pour le moment</option>'; btn.disabled = true; return; }
        sel.innerHTML = '<option value="">— Choisissez le projet concerné —</option>';
        ps.forEach(function (p) { var o = document.createElement('option'); o.value = p.id; o.textContent = p.title + (p.location ? ' (' + p.location + ')' : ''); sel.appendChild(o); });
    });
    f.addEventListener('submit', function (e) {
        e.preventDefault(); if (f.site.value) return;
        if (!sel.value) { say('Choisissez un projet réalisé par le cabinet et publié sur ce site.', true); return; }
        btn.disabled = true; say('Envoi en cours…');
        fetch(C.url + '/rest/v1/testimonials', {
            method: 'POST',
            headers: { apikey: C.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ project_id: sel.value, author_name: f.nom.value.trim(), contact: f.contact.value.trim(), message: f.message.value.trim() })
        })
            .then(function (r) {
                if (r.ok) { f.reset(); say('Merci ! Votre témoignage a bien été reçu. Il sera publié après vérification par le cabinet.'); return; }
                if (r.status === 401 || r.status === 403) throw new Error('Ce témoignage est refusé : il doit concerner un projet publié sur ce site.');
                throw new Error('Vérifiez les champs (message de 20 caractères minimum).');
            })
            .catch(function (er) { say(er.message || 'Échec de l\'envoi. Réessayez plus tard.', true); })
            .then(function () { btn.disabled = false; });
    });
})();