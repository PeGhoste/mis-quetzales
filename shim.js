// Conecta la app con Firebase: cuenta de cada persona, base de datos, modo sin internet y descargas.
// La app pide sus servicios con window.mq.use('db') / ('downloads'); aquí se los damos.
(function () {
  const cfg = window.MQ_FIREBASE;
  const $ = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  };
  const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // si hay una versión nueva publicada, la app se recarga sola (tus datos ya están guardados)
  async function checkUpdate() {
    if (!window.MQ_BUILD || location.protocol !== 'https:') return;
    try {
      const v = (await (await fetch('version.txt?t=' + Date.now(), {cache: 'no-store'})).text()).trim();
      if (v && v !== window.MQ_BUILD) {
        if (document.querySelector('.scrim') || document.activeElement?.matches('input,select,textarea')) return;   // no interrumpir si estás anotando algo
        location.reload();
      }
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  setInterval(checkUpdate, 10 * 60 * 1000); setTimeout(checkUpdate, 4000);

  // pantalla que tapa la app mientras entras o creas tu cuenta
  const gate = $('div', {class: 'gate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Entrar'});
  const showGate = (...kids) => { gate.replaceChildren($('div', {class: 'gcard'}, $('div', {class: 'gbrand'}, $('span', {class: 'logo'}, $('b', {}, 'Q')), 'Mis Quetzales'), ...kids)); if (!gate.isConnected) document.body.append(gate); };
  const hideGate = () => gate.remove();
  const onReady = fn => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn();

  let resolveDb; const dbReady = new Promise(r => { resolveDb = r; });
  const downloads = {
    async save({filename, data}) {
      const C = window.Capacitor;
      if (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins.Filesystem && C.Plugins.Share) {
        const w = await C.Plugins.Filesystem.writeFile({path: filename, data, directory: 'CACHE', encoding: 'utf8'});
        try { await C.Plugins.Share.share({title: filename, files: [w.uri]}); } catch (e) { throw {code: 'cancelled'}; }
        return;
      }
      const file = new File([data], filename, {type: 'application/json'});
      if (navigator.canShare && navigator.canShare({files: [file]})) {
        try { await navigator.share({files: [file], title: filename}); } catch (e) { throw {code: 'cancelled'}; }
        return;
      }
      const a = $('a', {href: URL.createObjectURL(file), download: filename}); document.body.append(a); a.click(); a.remove();
    }
  };
  window.mq = {use: async n => n === 'db' ? dbReady : n === 'downloads' ? downloads : null};

  if (!cfg) { startLocal(); return; }

  // ---------- modo local: los datos viven en este teléfono (sin cuentas ni servidor) ----------
  function startLocal() {
    const KEY = 'mq-data';
    let store;
    try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { store = {}; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // que el sistema no lo borre
    const subs = {};   // colección -> [callbacks]
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
    const coll = c => (store[c] = store[c] || {});
    const docSnap = (c, d) => ({exists: d in coll(c), id: d, data: () => JSON.parse(JSON.stringify(coll(c)[d])), metadata: {hasPendingWrites: false}});
    const colSnap = c => ({docs: Object.keys(coll(c)).map(id => ({id, data: () => JSON.parse(JSON.stringify(coll(c)[id]))}))});
    const notify = c => setTimeout(() => (subs[c] || []).forEach(fn => fn()), 0);
    const write = (c, d, v) => { if (v === undefined) delete coll(c)[d]; else coll(c)[d] = JSON.parse(JSON.stringify(v)); save(); notify(c); return Promise.resolve(); };
    const docRef = (c, d) => ({
      get: async () => docSnap(c, d),
      set: v => write(c, d, v),
      delete: () => write(c, d, undefined),
      onSnapshot: cb => { const fn = () => cb(docSnap(c, d)); (subs[c] = subs[c] || []).push(fn); setTimeout(fn, 0); return () => { subs[c] = subs[c].filter(x => x !== fn); }; }
    });
    const colRef = c => ({
      get: async () => colSnap(c),
      doc: d => docRef(c, d),
      onSnapshot: cb => { const fn = () => cb(colSnap(c)); (subs[c] = subs[c] || []).push(fn); setTimeout(fn, 0); return () => { subs[c] = subs[c].filter(x => x !== fn); }; }
    });
    const db = {doc: p => { const [c, d] = p.split('/'); return docRef(c, d); }, collection: colRef};
    // otra pestaña abierta cambió los datos
    addEventListener('storage', e => { if (e.key === KEY) { try { store = JSON.parse(e.newValue) || {}; } catch (er) {} Object.keys(subs).forEach(notify); } });

    window.mq.local = true;
    if (coll('app').config) { resolveDb(db); return; }
    // en iPhone, Safari y la app de la pantalla de inicio guardan datos por separado: primero hay que instalarla
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (ios && !standalone && !sessionStorage.getItem('mq-safari')) {
      onReady(() => showGate($('p', {class: 'gsub'}, 'Primero instálala en tu iPhone:'),
        $('ol', {class: 'gsteps'}, $('li', {}, 'Toca ', $('b', {}, 'Compartir'), ' (el cuadro con la flecha ⬆) abajo en Safari.'), $('li', {}, 'Elige ', $('b', {}, '"Agregar a pantalla de inicio"'), ' y luego ', $('b', {}, 'Agregar'), '.'), $('li', {}, 'Abre ', $('b', {}, 'Quetzales'), ' desde tu pantalla de inicio.')),
        $('p', {class: 'ghint'}, 'Tus datos se guardan dentro de la app instalada. Si empiezas aquí en Safari, no pasan a la app.'),
        $('button', {class: 'glink', type: 'button', onclick: () => { sessionStorage.setItem('mq-safari', '1'); location.reload(); }}, 'Usarla en Safari de todos modos')));
      return;
    }
    // la primera vez: tu sueldo, o subir un respaldo
    onReady(() => {
      const inc = $('input', {type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: '0.00', 'aria-label': 'Sueldo al mes'});
      let freq = 'quincenal';
      const bankSel = $('select', {'aria-label': 'Tu banco', class: 'gname'}, ...['BAC Credomatic', 'Banco Industrial', 'Banrural', 'G&T Continental', 'BAM', 'Promerica', 'Banco Internacional', 'Bantrab', 'Ficohsa', 'Otro'].map(b => $('option', {value: b}, b)));
      const bankPick = () => $('label', {class: 'gfreq'}, '¿Qué banco usas más? (para el tipo de cambio)', bankSel);
      const freqPick = () => { const w = $('div', {class: 'gfreq'}, $('span', {}, '¿Cada cuánto te pagan?'));
        const seg = $('div', {class: 'seg'}); const draw = () => seg.replaceChildren(...[['quincenal', 'Quincenal (15 y fin de mes)'], ['mensual', 'Mensual (fin de mes)']].map(([k, l]) => $('button', {type: 'button', 'aria-pressed': String(freq === k), onclick: () => { freq = k; draw(); }}, l)));
        draw(); w.append(seg); return w; };
      const nm = $('input', {type: 'text', maxlength: '30', autocomplete: 'nickname', placeholder: 'Tu nombre o apodo', 'aria-label': 'Nombre', class: 'gname'});
      const out = $('div', {class: 'gmsg'});
      const file = $('input', {type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
        const f = file.files[0]; if (!f) return;
        try {
          const b = JSON.parse(await f.text()); if (b.app !== 'mis-quetzales' || !b.config) throw 0;
          store = {app: {config: b.config}, pagos: {}, movs: {}};
          for (const [m, ids] of Object.entries(b.pagos || {})) store.pagos[m] = {ids};
          for (const x of b.movs || []) { const {id, ...rest} = x; store.movs[id] = rest; }
          save(); hideGate(); resolveDb(db);
        } catch (e) { out.textContent = 'Ese archivo no es un respaldo de Mis Quetzales.'; }
        file.value = '';
      }});
      const d = new Date(), month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      showGate($('p', {class: 'gsub'}, '¡Bienvenido! ¿Cómo te llamo y cuánto te cae de sueldo al mes (ya con descuentos)?'),
        $('form', {class: 'gform2', onsubmit: e => {
          e.preventDefault(); const v = Math.round((+inc.value || 0) * 100) / 100;
          if (!(v > 0)) { out.textContent = 'Escribe tu sueldo del mes.'; return; }
          store = {app: {config: {...(nm.value.trim() ? {name: nm.value.trim().slice(0, 30)} : {}), income: v, payFreq: freq, bank: bankSel.value, items: [], goals: [], cobros: {}, planStart: month, planEnd: '2030-12'}}, pagos: {}, movs: {}};
          save(); hideGate(); resolveDb(db);
        }}, nm, $('div', {class: 'bigamt'}, $('span', {}, 'Q'), inc), freqPick(), bankPick(), $('button', {class: 'primary', type: 'submit'}, 'Empezar')),
        $('button', {class: 'ghost', type: 'button', onclick: () => file.click()}, 'Ya tengo un respaldo (.json)'), file,
        $('p', {class: 'ghint'}, 'Tus datos se guardan solo en este teléfono: nadie más los ve. Descarga un respaldo de vez en cuando (botón "Respaldo") y guárdalo en ' + (/Android/.test(navigator.userAgent) ? 'Google Drive' : /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? 'iCloud Drive' : 'iCloud Drive o Google Drive') + '.'),
        out, installHint());
    });
  }

  firebase.initializeApp(cfg);
  const auth = firebase.auth(), fs = firebase.firestore();
  fs.enablePersistence({synchronizeTabs: true}).catch(() => {});   // funciona sin internet y sube los cambios al volver

  const ERR = {
    'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/wrong-password': 'Correo o contraseña incorrectos.', 'auth/user-not-found': 'No hay ninguna cuenta con ese correo.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Toca "Entrar".', 'auth/weak-password': 'La contraseña necesita al menos 6 caracteres.',
    'auth/invalid-email': 'Ese correo no es válido.', 'auth/network-request-failed': 'No hay internet. Para entrar la primera vez necesitas conexión.',
    'auth/too-many-requests': 'Demasiados intentos. Espera un momento.', 'auth/missing-password': 'Escribe tu contraseña.'
  };
  function loginForm(msg) {
    const em = $('input', {type: 'email', autocomplete: 'email', placeholder: 'tu@correo.com', 'aria-label': 'Correo'});
    const pw = $('input', {type: 'password', autocomplete: 'current-password', placeholder: 'Contraseña', 'aria-label': 'Contraseña'});
    const out = $('div', {class: 'gmsg'}, msg || '');
    const run = async (fn, ok) => { out.textContent = 'Un momento…'; try { await fn(); if (ok) out.textContent = ok; } catch (e) { out.textContent = ERR[e.code] || 'Algo salió mal. Intenta otra vez.'; } };
    showGate($('p', {class: 'gsub'}, 'Tus finanzas, en quetzales. Cada quien con su cuenta: nadie más ve tus datos.'),
      $('form', {class: 'gform2', onsubmit: e => { e.preventDefault(); run(() => auth.signInWithEmailAndPassword(em.value.trim(), pw.value)); }},
        em, pw,
        $('button', {class: 'primary', type: 'submit'}, 'Entrar'),
        $('button', {class: 'ghost', type: 'button', onclick: () => run(() => auth.createUserWithEmailAndPassword(em.value.trim(), pw.value))}, 'Crear cuenta nueva'),
        $('button', {class: 'glink', type: 'button', onclick: () => em.value.trim() ? run(() => auth.sendPasswordResetEmail(em.value.trim()), 'Te mandé un correo para cambiar tu contraseña.') : (out.textContent = 'Escribe tu correo primero.')}, 'Olvidé mi contraseña')),
      out, installHint());
  }
  // cómo instalarla, según el teléfono
  function installHint() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    if (standalone) return null;
    if (ios) return $('p', {class: 'ghint'}, 'En iPhone: toca Compartir ', $('b', {}, '⬆'), ' y luego ', $('b', {}, '"Agregar a pantalla de inicio"'), '.');
    if (android) return $('p', {class: 'ghint'}, 'En Android: ', $('a', {href: 'https://github.com/PeGhoste/mis-quetzales/releases/latest/download/MisQuetzales.apk'}, 'descarga la app (APK)'), ' o usa el menú ⋮ → "Instalar app".');
    return null;
  }
  // la primera vez: tu sueldo, o subir un respaldo
  function welcome(uid) {
    return new Promise(done => {
      const base = fs.collection('users').doc(uid);
      const inc = $('input', {type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: '0.00', 'aria-label': 'Sueldo al mes'});
      const out = $('div', {class: 'gmsg'});
      const file = $('input', {type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
        const f = file.files[0]; if (!f) return; out.textContent = 'Subiendo tu respaldo…';
        try {
          const b = JSON.parse(await f.text()); if (b.app !== 'mis-quetzales' || !b.config) throw 0;
          let batch = fs.batch(), n = 0;
          const put = (ref, data) => { batch.set(ref, data); if (++n % 400 === 0) { const b2 = batch; batch = fs.batch(); return b2.commit(); } };
          await put(base.collection('app').doc('config'), b.config);
          for (const [m, ids] of Object.entries(b.pagos || {})) await put(base.collection('pagos').doc(m), {ids});
          for (const x of b.movs || []) { const {id, ...rest} = x; await put(base.collection('movs').doc(id), rest); }
          await batch.commit(); done();
        } catch (e) { out.textContent = 'Ese archivo no es un respaldo de Mis Quetzales.'; }
        file.value = '';
      }});
      showGate($('p', {class: 'gsub'}, '¡Bienvenido! Para empezar, ¿cuánto te cae de sueldo al mes (ya con descuentos)?'),
        $('form', {class: 'gform2', onsubmit: async e => {
          e.preventDefault(); const v = Math.round((+inc.value || 0) * 100) / 100;
          if (!(v > 0)) { out.textContent = 'Escribe tu sueldo del mes.'; return; }
          out.textContent = 'Un momento…';
          await base.collection('app').doc('config').set({income: v, payFreq: freq, bank: bankSel.value, items: [], goals: [], cobros: {}, planStart: month(), planEnd: '2030-12'});
          done();
        }}, $('div', {class: 'bigamt'}, $('span', {}, 'Q'), inc), $('button', {class: 'primary', type: 'submit'}, 'Empezar')),
        $('button', {class: 'ghost', type: 'button', onclick: () => file.click()}, 'Ya tengo un respaldo (.json)'), file,
        $('p', {class: 'ghint'}, 'Después agregas tus pagos fijos (luz, teléfono, tarjetas…) en "Pagos fijos".'), out);
    });
  }
  // botón para salir de la cuenta, junto a "Respaldo"
  function addLogout(user) {
    onReady(() => {
      const bk = document.getElementById('bkbtn'); if (!bk || document.getElementById('outbtn')) return;
      bk.after($('button', {type: 'button', class: 'bkbtn', id: 'outbtn', title: `Salir (${user.email})`, 'aria-label': 'Cerrar sesión', onclick: async () => { await auth.signOut(); location.reload(); }},
        $('span', {}, 'Salir')));
    });
  }

  let started = false;
  auth.onAuthStateChanged(async user => {
    if (!user) { if (started) location.reload(); else onReady(() => loginForm()); return; }
    if (started) return; started = true;
    const base = fs.collection('users').doc(user.uid);
    let snap = null; try { snap = await base.collection('app').doc('config').get(); } catch (e) {}
    if (snap && !snap.exists) await welcome(user.uid);
    hideGate(); addLogout(user);
    resolveDb({
      doc: p => { const [c, d] = p.split('/'); return base.collection(c).doc(d); },
      collection: n => base.collection(n)
    });
  });
})();
