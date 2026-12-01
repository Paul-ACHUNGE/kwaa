(function(){
    var btn=document.querySelector('.menu-btn'), nav=document.getElementById('menu');
    btn.addEventListener('click',function(){var o=nav.classList.toggle('open');btn.setAttribute('aria-expanded',o);});
    var filters=document.querySelectorAll('.filters button');
    filters.forEach(function(b){b.addEventListener('click',function(){
      filters.forEach(function(x){x.setAttribute('aria-pressed','false');});
      b.setAttribute('aria-pressed','true');
      var f=b.getAttribute('data-f');
      document.querySelectorAll('#grille .project').forEach(function(p){
        p.hidden = !(f==='all' || p.getAttribute('data-cat')===f);
      });
    });});
  })();

// Formulaire de demande de projet : enregistré dans Supabase (table « requests »), visible ensuite dans l'espace admin > Demandes.
(function(){
  var f=document.getElementById('devis'); if(!f)return;
  var C=window.KWAA, msg=f.querySelector('.form-msg'), btn=f.querySelector('button[type=submit]');
  function say(t,bad){msg.textContent=t;msg.style.color=bad?'#9b1c1c':'#2E4A3B';}
  f.addEventListener('submit',function(e){
    e.preventDefault();
    if(f.site&&f.site.value)return;                       // anti-robot
    if(!C||!C.url||C.url.indexOf('VOTRE')>-1){say('Service indisponible pour le moment. Appelez-nous ou écrivez sur WhatsApp.',true);return;}
    var row={name:f.nom.value.trim(),phone:f.tel.value.trim(),email:f.email.value.trim()||null,
             kind:f.type.value,place:f.lieu.value.trim()||null,message:f.message.value.trim()||null};
    btn.disabled=true;say('Envoi en cours…');
    fetch(C.url+'/rest/v1/requests',{method:'POST',
      headers:{apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json',Prefer:'return=minimal'},
      body:JSON.stringify(row)})
    .then(function(r){
      if(!r.ok)throw new Error(r.status);
      f.reset();say('Merci ! Votre demande est bien enregistrée. Nous vous recontactons très vite.');
    })
    .catch(function(){say('Échec de l\'envoi. Vérifiez votre connexion, ou appelez-nous / WhatsApp.',true);})
    .then(function(){btn.disabled=false;});
  });
})();

// Mode « connecté » : seulement si vous êtes connecté à l'espace de travail. Les visiteurs ne voient rien de ceci.
(function(){
  try{
    var C=window.KWAA;if(!C||!C.url||C.url.indexOf('VOTRE')>-1)return;
    var ref=C.url.replace('https://','').split('.')[0];
    var raw=localStorage.getItem('sb-'+ref+'-auth-token');if(!raw)return;
    var s=JSON.parse(raw);if(!s||!s.user)return;
    document.body.classList.add('is-admin');
    // 1. Bandeau en haut
    var bar=document.createElement('div');bar.className='admin-bar';
    var t=document.createElement('span');t.textContent='Connecté : '+s.user.email;
    var a=document.createElement('a');a.href='admin-projets.html';a.textContent='Retour à mon espace de travail';
    bar.appendChild(t);bar.appendChild(a);document.body.insertBefore(bar,document.body.firstChild);
    // 2. Le bouton « Démarrer un projet » devient « Mon espace »
    var cta=document.querySelector('.nav-cta');
    if(cta){cta.href='admin-projets.html';cta.textContent='Mon espace';cta.removeAttribute('aria-current');}
    // 3. Barre du bas sur téléphone : « Devis » devient « Mon espace »
    var mc=document.querySelector('.mobile-cta a[href="contact.html"]');
    if(mc){mc.href='admin-projets.html';mc.textContent='Mon espace';}
  }catch(e){}
})();
