import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, onSnapshot, setDoc, getDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { getMessaging, getToken, onMessage, isSupported } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js';
import * as L from './logic.js';

const { DEF, SV, RH, WKR, m, clone, str, kw, key, mon, fmt, who, shown, mk, mname, tagOf, clean, cleanWeek } = L;
const COL = ['var(--k)', 'var(--w)', 'var(--b)'];
const SL = { da: 'Da', fehlt: 'Fehlt', gekauft: 'Gekauft' };
const DROP = '<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M6 1C6 1 1.5 6.3 1.5 9.1a4.5 4.5 0 0 0 9 0C10.5 6.3 6 1 6 1Z" fill="var(--b)"/></svg>';
const D = L.D;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lget = (k) => { try { const v = localStorage.getItem(k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const showCode = (c) => c.replace(/(.{4})(?=.)/g, '$1-');

const CFG = self.PUTZPLAN_CONFIG || {};
const ready = !!(CFG.firebase && CFG.firebase.apiKey && !/^HIER/.test(CFG.firebase.apiKey));
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let fb = null, db = null, code = normCode(lget('putz:wg')), unsubs = [];
let C = clean(null), W = {}, loaded = false, msg = '', view = 'woche', sample = false, resetArm = false, leaveArm = false;
let me = Number.isInteger(lget('putz:me2')) ? lget('putz:me2') : -1;
let deviceId = lget('putz:device') || (() => { const v = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); lset('putz:device', v); return v; })();
let pushOn = lget('putz:push') === true, pushBusy = false, toastPrev = null, toastT = null;
const T = L.weekIndex(new Date());
let sel = T;

const deadline = (i) => L.deadline(C, i);
const closed = (i) => L.closed(C, i);
const left = (i) => L.left(C, i);
const dlLabel = () => L.dlLabel(C);
const ev = (i, wd, neg) => L.ev(C, i, wd, neg);
const agg = (Wm, i0) => L.agg(C, Wm, i0, T);
const rulesTxt = () => `Punkte: 1 pro Aufgabe, 2 für Aufgaben im 2- oder 4-Wochen-Rhythmus, 1 pro geprüftem Vorrat, 2 fürs Nachkaufen und +${C.rules.bonus} für eine komplette Woche.`;

// ---------- Start ----------
if (!ready) {
  $('setup').hidden = false;
  $('setupmsg').textContent = 'Die Datei config.js ist noch nicht ausgefüllt. Trag dort die Firebase-Werte ein (siehe Anleitung).';
  $('join').disabled = $('create').disabled = true;
} else {
  fb = initializeApp(CFG.firebase);
  try { db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) { db = getFirestore(fb); }
  if (code) start(); else $('setup').hidden = false;
}

async function join() {
  const c = normCode($('joincode').value);
  if (c.length < 12) { $('setupmsg').textContent = 'Der Code hat 12 Zeichen, zum Beispiel ABCD-EFGH-JKLM.'; return; }
  $('join').disabled = true;
  try {
    const s = await getDoc(doc(db, 'wgs', c));
    if (!s.exists()) { $('setupmsg').textContent = 'Diesen Code gibt es nicht. Prüf ihn nochmal.'; return; }
    code = c; lset('putz:wg', c); start();
  } catch (e) { $('setupmsg').textContent = 'Keine Verbindung zur Datenbank. Bist du online?'; }
  finally { $('join').disabled = false; }
}
async function create() {
  $('create').disabled = true;
  let c = '';
  const r = crypto.getRandomValues(new Uint32Array(12));
  for (const x of r) c += CODE_ABC[x % CODE_ABC.length];
  try {
    await setDoc(doc(db, 'wgs', c), { cfg: clone(clean(null)), erstellt: serverTimestamp() });
    code = c; lset('putz:wg', c); view = 'bearbeiten'; location.hash = 'bearbeiten'; start();
    toast('WG angelegt. Teil jetzt den Code mit den anderen.');
  } catch (e) { $('setupmsg').textContent = 'Anlegen hat nicht geklappt. Bist du online, und sind die Firestore-Regeln eingetragen?'; }
  finally { $('create').disabled = false; }
}

function start() {
  $('setup').hidden = true;
  $('appview').hidden = false;
  route();
  unsubs.forEach((u) => u()); unsubs = [];
  const wgRef = doc(db, 'wgs', code);
  const err = (e) => { msg = 'Keine Verbindung zur Datenbank. Der Stand ist vielleicht nicht aktuell.'; render(true); console.error(e); };
  unsubs.push(onSnapshot(wgRef, (s) => {
    if (!s.exists()) { msg = 'Diese WG gibt es nicht mehr. Unter Bearbeiten kannst du die WG verlassen.'; render(true); return; }
    C = clean(s.data().cfg); loaded = true; render(true);
  }, err));
  unsubs.push(onSnapshot(collection(wgRef, 'wochen'), (s) => {
    const o = {};
    s.forEach((d) => { if (WKR.test(d.id)) o[d.id] = cleanWeek(d.data()); });
    W = o; loaded = true; render(true);
  }, err));
  if (pushOn) setupPush(false);
}

// ---------- Speichern ----------
const chain = {};
const q = (p, fn) => { chain[p] = (chain[p] || Promise.resolve()).then(fn).catch((e) => { console.error(e); msg = 'Speichern hat nicht geklappt. Bitte nochmal versuchen.'; render(); }); };
function saveWeek(k, patch) {
  const cur = W[k] || (W[k] = { h: {}, s: {} });
  for (const f of ['h', 's', 'u']) if (patch[f]) cur[f] = Object.assign(cur[f] || {}, patch[f]);
  q('w/' + k, () => setDoc(doc(db, 'wgs', code, 'wochen', k), patch, { merge: true }));
}
function saveCfg() { const snap = clone(C); q('cfg', () => updateDoc(doc(db, 'wgs', code), { cfg: snap })); }
function setV(id, v) {
  const k = key(sel), cur = ((W[k] && W[k].h) || {})[id];
  if (typeof v === 'string' && cur === v) v = false;
  msg = ''; saveWeek(k, { h: { [id]: v || false } }); render();
}
function edit(fn, undoMsg) {
  const prev = clone(C); fn(C); C = clean(C); saveCfg();
  if (undoMsg) toast(undoMsg, prev);
  setTimeout(() => render(), 0);
}
function toast(t, prev) {
  toastPrev = prev || null; $('toastmsg').textContent = t; $('undo').hidden = !prev; $('toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; toastPrev = null; }, 8000);
}
const nid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- Push ----------
async function setupPush(ask) {
  if (pushBusy) return;
  if (!('serviceWorker' in navigator) || !('Notification' in window)) { if (ask) { msg = isIOS && !standalone ? 'Push geht auf dem iPhone nur, wenn die App über Safari zum Home-Bildschirm hinzugefügt wurde.' : 'Dieses Gerät oder dieser Browser kann keine Push-Nachrichten empfangen.'; render(); } return; }
  pushBusy = true; render();
  try {
    if (!(await isSupported())) throw new Error('nicht unterstützt');
    const perm = ask ? await Notification.requestPermission() : Notification.permission;
    if (perm !== 'granted') { pushOn = false; lset('putz:push', false); if (ask) msg = perm === 'denied' ? 'Mitteilungen sind blockiert. Erlaube sie in den iPhone-Einstellungen unter Mitteilungen → Putzplan.' : ''; return; }
    if (!CFG.vapidKey || /^HIER/.test(CFG.vapidKey)) { msg = 'In config.js fehlt noch der vapidKey (siehe Anleitung).'; return; }
    const reg = await navigator.serviceWorker.register('./firebase-messaging-sw.js', { scope: './' });
    await navigator.serviceWorker.ready;
    const messaging = getMessaging(fb);
    const token = await getToken(messaging, { vapidKey: CFG.vapidKey, serviceWorkerRegistration: reg });
    if (!token) throw new Error('kein Token');
    await saveDevice(token);
    pushOn = true; lset('putz:push', true);
    if (!onMessageSet) { onMessageSet = true; onMessage(messaging, (p) => { const n = p.notification || {}; toast((n.title ? n.title + ': ' : '') + (n.body || '')); }); }
    if (ask) toast(me < 0 ? 'Push ist an. Wähl oben noch, wer du bist.' : 'Push ist an.');
  } catch (e) {
    console.error(e);
    if (ask) msg = 'Push konnte nicht eingeschaltet werden' + (isIOS && !standalone ? '. Öffne die App vom Home-Bildschirm aus.' : '. Versuch es später nochmal.');
  } finally { pushBusy = false; render(); }
}
let onMessageSet = false, lastToken = null;
async function saveDevice(token) {
  if (token) lastToken = token;
  if (!lastToken) return;
  await setDoc(doc(db, 'wgs', code, 'geraete', deviceId), { token: lastToken, p: me, t: serverTimestamp() });
}

// ---------- Ansichten ----------
function render(remote) {
  if ($('appview').hidden) return;
  const k = kw(sel);
  $('kw').textContent = 'KW ' + k.w;
  $('rng').textContent = fmt(mon(sel)) + ' – ' + fmt(new Date(mon(sel).getTime() + 6 * D)) + k.y;
  $('today').hidden = sel === T;
  $('wnav').hidden = view !== 'woche';
  for (const v of ['woche', 'statistik', 'bearbeiten']) { const a = $('t-' + v); if (v === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  $('mebtns').innerHTML = C.people.map((p, i) => `<button class="pill" id="me-${i}" data-me="${i}" aria-pressed="${me === i}">${esc(p)}</button>`).join(' ');
  $('stat').textContent = loaded ? 'Gemeinsam gespeichert: alle sehen sofort dieselben Häkchen.' : 'Lädt …';
  let pb = '';
  if (isIOS && !standalone) pb = '<span class="stat">Für Push: in Safari auf Teilen → „Zum Home-Bildschirm“, dann die App von dort öffnen.</span>';
  else if (typeof Notification === 'undefined') pb = '<span class="stat">Dieser Browser kann keine Push-Nachrichten empfangen.</span>';
  else if (!pushOn || Notification.permission !== 'granted') pb = `<button class="btn dark" id="push"${pushBusy ? ' disabled' : ''}>${pushBusy ? 'Einen Moment …' : 'Push-Nachrichten einschalten'}</button>`;
  else if (me < 0) pb = '<span class="stat">Push ist an. Wähl oben, wer du bist.</span>';
  else pb = '<span class="stat">Push ist an.</span>';
  $('pushbox').innerHTML = pb;
  $('note').innerHTML = msg ? '<div class="note">' + esc(msg) + '</div>' : '';
  const a = document.activeElement;
  if (remote && view === 'bearbeiten' && a && a.closest && a.closest('#main') && /INPUT|SELECT/.test(a.tagName)) return;
  const f = a && a.id, sc = [...document.querySelectorAll('#main .strip,#main .scroll')].map((e) => e.scrollLeft);
  $('main').innerHTML = view === 'statistik' ? vStats() : view === 'bearbeiten' ? vEdit() : vWoche();
  document.querySelectorAll('#main .strip,#main .scroll').forEach((e, j) => { if (sc[j]) e.scrollLeft = sc[j]; });
  if (f) { const el = $(f); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
}

function vWoche() {
  const pre = sel > T ? `<div class="note">Vorarbeiten: Was ihr hier abhakt, zählt schon für KW ${kw(sel).w}. Praktisch, wenn jemand weg ist und keine Urlaubswoche mehr hat.</div>` : '';
  return `<div class="wrap">${press()}${pre}<div class="strip" id="strip">${strip()}</div></div><div class="wrap"><section class="cards">${cards()}</section><section class="shop">${shop()}</section>` +
    `<p class="foot">Abgerechnet wird jeden ${esc(dlLabel())}. Wer dann unter ${C.rules.min} % liegt, bekommt eine Strafe${C.rules.strafe ? ': ' + esc(C.rules.strafe) : ''}. Sie steht in der Woche danach als Extra-Aufgabe auf der eigenen Karte. ${rulesTxt()}</p></div>`;
}

function press() {
  if (me < 0 || sel !== T) return '';
  const x = ev(T, W[key(T)]).find((e) => e.p === me), open = x.tot - x.done;
  if (x.vac) return `<div class="press" style="--c:${COL[x.ri]}"><div><b>${esc(C.people[me])}, du hast diese Woche Urlaub.</b> Keine Strafe und keine Erinnerungen. Schöne Zeit!</div></div>`;
  const hot = open && deadline(T) - Date.now() < 2 * D && x.pct < C.rules.min;
  let h = `<div class="press${hot ? ' hot' : ''}" style="--c:${COL[x.ri]}"><div><b>${esc(C.people[me])}, du hast ${esc(x.r.n)}.</b> ` +
    (open ? `Noch ${open} offen, ${left(T)} bis ${esc(dlLabel())}.${x.pct < C.rules.min && C.rules.strafe ? ` Unter ${C.rules.min} % heißt es: ${esc(C.rules.strafe)}.` : ''}` : `Alles erledigt, +${x.pts} Punkte diese Woche.`) +
    `</div><div class="big">${x.pct} %</div></div>`;
  const owe = agg(W, 0).strikes.filter((s) => s.p === me && !s.paid);
  if (owe.length) h += `<div class="note">Offen aus ${owe.map((s) => 'KW ' + kw(s.i).w).join(', ')}: ${owe.length} ${owe.length === 1 ? 'Strafe' : 'Strafen'}. Steht als Extra-Aufgabe auf deiner Karte.</div>`;
  return h;
}

function strip() {
  let s0 = T - 1; if (sel < s0 || sel > s0 + 7) s0 = sel - 2;
  const hasW = C.rooms.some((r) => r.t.some((x) => x.w));
  let h = '<div class="lab"><span></span>' + C.rooms.map((r) => `<span>${esc(r.n)}</span>`).join('') + `<span>${hasW ? 'Böden wischen' : ''}</span></div>`;
  for (let i = s0; i < s0 + 8; i++) {
    const e = ev(i, W[key(i)]), ww = C.rooms.some((r) => r.t.some((x) => x.w && shown(x, i)));
    h += `<button class="wk${i === sel ? ' on' : ''}${i < T ? ' past' : ''}" id="wk${i + 500}" data-wk="${i}" aria-pressed="${i === sel}"><span class="h"><b>KW ${kw(i).w}${i === T ? '<em>jetzt</em>' : ''}</b><small>ab ${fmt(mon(i))}</small></span>` +
      e.map((x) => `<span class="cell${x.p === me ? ' mine' : ''}${x.strike ? ' fail' : ''}${x.vac ? ' vac' : ''}" style="background-color:${COL[x.ri]}">${esc(C.people[x.p])}${x.vac ? '<small>Urlaub</small>' : x.cl && i >= 0 ? `<small>${x.pct} %</small>` : ''}</span>`).join('') +
      `<span class="wi">${ww ? DROP + 'wischen' : ''}</span></button>`;
  }
  return h;
}

function cards() {
  const h = (W[key(sel)] || {}).h || {}, e = ev(sel, W[key(sel)]);
  const strikes = sel === T && C.rules.strafe ? agg(W, 0).strikes.filter((s) => !s.paid) : [];
  return e.map((x) => {
    const r = x.r, p = x.p, ts = r.t.filter((t) => shown(t, sel)), open = x.tot - x.done;
    const hot = sel === T && open && deadline(T) - Date.now() < 2 * D && x.pct < C.rules.min;
    const line = x.vac ? 'Urlaub, keine Strafe' : sel === T ? (closed(T) ? (x.strike ? 'Abgelaufen: Strafe fällig' : 'Geschafft') : `${left(T)} bis ${dlLabel()}`) : sel < T ? (sel < 0 ? 'vor dem Start' : x.strike ? 'nicht geschafft: Strafe' : 'geschafft') : 'kommt noch';
    let tl = ts.map((t) => `<li><input type="checkbox" id="c-${t.id}" data-t="${t.id}"${h[t.id] === true ? ' checked' : ''}><label for="c-${t.id}">${esc(t.t)}${tagOf(t) ? `<span class="tag">${tagOf(t)}</span>` : ''}</label></li>`).join('');
    const wt = r.t.find((t) => t.w);
    if (wt && !shown(wt, sel)) { let j = sel + 1; while (!shown(wt, j) && j < sel + 8) j++; tl += `<li class="info">Keine Wischwoche. Gewischt wird wieder in KW ${kw(j).w}.</li>`; }
    if (!ts.length) tl = '<li class="info">Diese Woche keine Aufgaben.</li>';
    tl = strikes.filter((s) => s.p === p).map((s) => `<li><input type="checkbox" id="c-st${s.i + 500}" data-pay="${s.i}:${p}"><label for="c-st${s.i + 500}">${esc(C.rules.strafe)}<span class="tag strafe">Strafe aus KW ${kw(s.i).w}</span></label></li>`).join('') + tl;
    const sl = r.v.map((s) => {
      const v = h[s.id];
      return `<li><span class="nm">${esc(s.n)}${v === 'fehlt' ? `<small>${esc(C.people[p])} kauft nach</small>` : ''}</span><span class="seg" role="group" aria-label="${esc(s.n)}">` +
        SV.map((o) => `<button id="v-${s.id}-${o}" data-s="${s.id}" data-v="${o}" aria-pressed="${v === o}">${SL[o]}</button>`).join('') + '</span></li>';
    }).join('');
    const canVac = sel >= T && !closed(sel), yr = kw(sel).y, used = L.urlaubCount(W, p, yr), max = C.rules.urlaub;
    let vrow = '';
    if (x.vac) vrow = `<div class="vacbox"><span><b>${esc(C.people[p])} hat Urlaub.</b> Die Aufgaben sind freiwillig, es gibt keine Strafe.</span>${canVac ? `<button class="btn" id="vac-${p}" data-vac="${sel}:${p}">Zurücknehmen</button>` : ''}</div>`;
    else if (canVac && max > 0) vrow = `<div class="vacrow"><button class="btn" id="vac-${p}" data-vac="${sel}:${p}"${used >= max ? ' disabled' : ''}>Urlaub nehmen</button><span class="for">${used >= max ? `Keine Urlaubswoche mehr in ${yr}. Dann in der Woche davor vorarbeiten.` : `noch ${max - used} von ${max} in ${yr}`}</span></div>`;
    return `<article class="card${p === me ? ' mine' : ''}${hot ? ' hot' : ''}${x.vac ? ' away' : ''}" style="--c:${COL[x.ri]}"><div class="ch"><div><h2>${esc(r.n)}</h2><div class="who">${esc(C.people[p])}${p === me ? '<span class="du">Du</span>' : ''}</div><div class="dl">${esc(line)}</div></div><div class="pr"><b>${x.done}/${x.tot}</b>${x.tot && x.done === x.tot ? 'alles erledigt' : x.pts + (x.pts === 1 ? ' Punkt' : ' Punkte')}</div></div>` +
      `<div class="bar"><i style="width:${x.pct}%"></i></div><div class="bd">${vrow}<h3>Aufgaben</h3><ul class="t">${tl}</ul>` +
      (r.v.length ? `<h3>Vorrat prüfen <span>· was fehlt, kauft ${esc(C.people[p])}</span></h3><ul class="s">${sl}</ul>` : '<p class="empty">Keine Vorräte zu prüfen. Unter Bearbeiten kannst du welche anlegen.</p>') + '</div></article>';
  }).join('');
}

function groups() { const h = (W[key(sel)] || {}).h || {}; return C.rooms.map((r, ri) => ({ r, ri, p: who(ri, sel), miss: r.v.filter((x) => h[x.id] === 'fehlt'), open: r.v.filter((x) => !h[x.id]).length })).filter((g) => g.r.v.length); }

function shop() {
  const gs = groups(), n = gs.reduce((a, g) => a + g.miss.length, 0);
  return `<div class="hd"><div><h2>${n ? `Einkaufen in KW ${kw(sel).w}: ${n} ${n === 1 ? 'Sache' : 'Sachen'}` : `Einkaufsliste KW ${kw(sel).w}`}</h2><p class="lead">Was als „Fehlt“ markiert ist, kauft die Person, die den Bereich gerade hat.</p></div><button class="btn" id="copy"${n ? '' : ' disabled'}>Liste kopieren</button></div>` +
    '<div class="grp">' + gs.map((g) => `<div class="g" style="--c:${COL[g.ri]}"><b>${esc(C.people[g.p])}</b> <span class="for">für ${esc(g.r.n)}</span><div class="chips">${g.miss.length ? g.miss.map((x) => `<span class="chip">${esc(x.n)}</span>`).join('') : '<span class="for">Nichts zu kaufen</span>'}</div><small>${g.open ? `${g.open} von ${g.r.v.length} noch nicht geprüft` : 'Alles geprüft'}</small></div>`).join('') + '</div>';
}

function sampleW() {
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, o = clone(W), sk = [0.97, 0.84, 0.7];
  for (let i = -9; i < 0; i++) {
    const h = {};
    C.rooms.forEach((r, ri) => {
      const qq = sk[who(ri, i)] - (rnd() < 0.2 ? 0.3 : 0);
      r.t.forEach((x) => { if (shown(x, i) && rnd() < qq) h[x.id] = true; });
      r.v.forEach((x) => { const z = rnd(); if (z < qq * 0.8) h[x.id] = 'da'; else if (z < qq) h[x.id] = 'gekauft'; else if (z < qq + 0.1) h[x.id] = 'fehlt'; });
    });
    o[key(i)] = { h, s: { 2: i < -4 } };
  }
  return o;
}

function vStats() {
  const Wm = sample ? sampleW() : W, i0 = sample ? -9 : 0, G = agg(Wm, i0);
  const rank = [...G.P].sort((a, b) => b.pts - a.pts), max = Math.max(1, rank[0].pts);
  const realClosed = agg(W, 0).P.some((a) => a.cl > 0);
  const title = rank[0].pts === 0 ? 'Noch keine Punkte' : rank[0].pts === rank[1].pts ? `Gleichstand bei ${rank[0].pts} Punkten` : `${esc(rank[0].n)} führt mit ${rank[0].pts} Punkten`;
  let h = '<div class="wrap sec">';
  if (sample) h += '<div class="note"><span>Du siehst erfundene Beispieldaten, damit du weißt, wie die Statistik später aussieht.</span><button class="btn" id="sample">Zurück zu euren Daten</button></div>';
  else if (!realClosed) h += '<div class="note"><span>Die erste Woche läuft noch, abgerechnet wird ' + esc(dlLabel()) + '.</span><button class="btn" id="sample">Beispiel ansehen</button></div>';
  h += `<h2 class="find">${title}</h2><p class="lead">Stand KW ${kw(T).w}, gezählt ab KW ${kw(i0).w}. ${rulesTxt()}</p><div class="lb">` +
    rank.map((a, j) => `<div class="lr${j === 0 && a.pts > 0 ? ' first' : ''}"><span class="rk">${j + 1}</span><div><b>${esc(a.n)}</b><small>${a.cl ? `${a.ok} von ${a.cl} ${a.cl === 1 ? 'Woche' : 'Wochen'} geschafft${a.st ? `, ${a.st} ${a.st === 1 ? 'Strafe' : 'Strafen'}` : ''}${a.open ? ` (${a.open} offen)` : ''}` : 'Noch keine Woche abgerechnet'}${a.vac ? `, ${a.vac}× Urlaub` : ''}</small></div><div class="lbar"><i style="width:${Math.round((a.pts / max) * 100)}%"></i></div><span class="pts">${a.pts} <small>Pkt.</small></span></div>`).join('') + '</div>';
  h += '<h3>Verlauf</h3><div class="scroll"><div class="hm" style="grid-template-columns:auto repeat(' + G.heat.length + ',34px)"><span></span>' + G.heat.map((w) => `<span class="wh">${kw(w.i).w}</span>`).join('') +
    C.people.map((n, p) => `<span class="pn">${esc(n)}</span>` + G.heat.map((w) => { const x = w.e.find((e) => e.p === p); return `<span class="c${w.i === T && !x.cl ? ' now' : ''}${x.strike ? ' fail' : ''}${x.vac ? ' vac' : ''}" style="background:color-mix(in srgb,${COL[x.ri]} ${15 + Math.round(x.pct * 0.85)}%,var(--soft))" title="KW ${kw(w.i).w}: ${esc(x.r.n)}, ${x.vac ? 'Urlaub' : x.pct + ' %'}"></span>`; }).join('')).join('') +
    '</div></div><p class="leg">Spalten sind Kalenderwochen. Farbe zeigt den Bereich, je kräftiger, desto mehr erledigt. Kreuz heißt Strafe, grau gestreift heißt Urlaub, gestrichelt ist die laufende Woche.</p>';
  const mks = Object.keys(G.months).sort(), cm = mk(T), cur = G.months[cm], prevK = mks.filter((x) => x < cm).pop();
  const lead = (o) => { const mx = Math.max(...o.p); return mx > 0 ? o.p.map((v, p) => (v === mx ? C.people[p] : null)).filter(Boolean) : []; };
  const cl = cur ? lead(cur) : [], pl = prevK ? lead(G.months[prevK]) : [];
  const paid = G.strikes.filter((s) => s.paid).length, opn = G.strikes.length - paid;
  const top = Object.entries(G.miss).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, c]) => { for (const r of C.rooms) { const v = r.v.find((x) => x.id === id); if (v) return [v.n, c]; } return null; }).filter(Boolean);
  const curMax = cur ? Math.max(...cur.p) : 0;
  h += '<div class="two">' +
    `<div class="box"><h3>Belohnung</h3><p class="big">${cl.length ? esc(cl.join(' & ')) : 'Noch offen'}</p><p>${cl.length ? `vorne im ${esc(mname(cur.i))} mit ${curMax} ${curMax === 1 ? 'Punkt' : 'Punkten'}.` : ''} Am Monatsende bekommt der Sieger: ${esc(C.rules.preis || 'eine Belohnung eurer Wahl')}.</p>${pl.length ? `<p>Sieger im ${esc(mname(G.months[prevK].i))}: <b>${esc(pl.join(' & '))}</b></p>` : ''}</div>` +
    `<div class="box"><h3>Strafen</h3><p class="big">${opn ? opn + ' offen' : 'Keine offen'}</p><p>${G.strikes.length ? `${paid} von ${G.strikes.length} abgeleistet. ` : ''}Strafe: ${esc(C.rules.strafe || 'eine Extra-Aufgabe')}.</p></div>` +
    `<div class="box"><h3>Geht am häufigsten aus</h3>${top.length ? '<table class="tb"><tbody>' + top.map(([n, c]) => `<tr><td>${esc(n)}</td><td class="n">${c}×</td></tr>`).join('') + '</tbody></table>' : '<p>Noch nichts als fehlend markiert.</p>'}</div></div>`;
  const dis = sample ? ' disabled' : '';
  h += '<h3>Strafen</h3>' + (G.strikes.length ? '<div class="scroll"><table class="tb"><thead><tr><th>KW</th><th>Wer</th><th>Bereich</th><th class="n">Geschafft</th><th>Status</th></tr></thead><tbody>' +
    G.strikes.slice().reverse().map((s) => `<tr><td>${kw(s.i).w}</td><td>${esc(C.people[s.p])}</td><td>${esc(s.r.n)}</td><td class="n">${s.pct} %</td><td><button class="btn" id="pay-${s.i + 500}-${s.p}" data-pay="${s.i}:${s.p}" aria-pressed="${s.paid}"${dis}>${s.paid ? 'Abgeleistet' : 'Offen'}</button></td></tr>`).join('') + '</tbody></table></div>' : '<p class="lead">Noch keine Strafen. Weiter so.</p>');
  return h + '<p class="foot">Strafe gibt es, wenn ein Bereich bis ' + esc(dlLabel()) + ' unter ' + C.rules.min + ' % liegt. Sie landet als Extra-Aufgabe auf der Karte der Person und wird dort abgehakt. Regeln, Strafe und Belohnung kannst du unter Bearbeiten ändern.</p></div>';
}

function vEdit() {
  const R = C.rules;
  const sel1 = (id, e, extra) => `<select class="fin" id="${id}" aria-label="Rhythmus"${extra || ''}>${RH.map(([v, l]) => `<option value="${v}"${v === e ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  let h = `<div class="wrap sec ed"><h2>Plan bearbeiten</h2><p class="lead">Änderungen gelten sofort für alle. Gelöschte Aufgaben zählen auch in der Statistik nicht mehr.</p><div class="ecols"><div>`;
  h += C.rooms.map((r, ri) => `<div class="eb" style="--c:${COL[ri]}"><div class="eh"><span class="dot"></span><input class="fin rn" id="e-rn${ri}" data-ern="${ri}" value="${esc(r.n)}" aria-label="Name des Bereichs"></div>` +
    `<h3>Aufgaben</h3><ul class="el">${r.t.map((x) => `<li><input class="fin" id="e-t-${x.id}" data-et="${ri}:${x.id}" value="${esc(x.t)}" aria-label="Aufgabe">${sel1('e-r-' + x.id, x.e, ` data-er="${ri}:${x.id}"`)}<button class="x" id="d-${x.id}" data-del="t:${ri}:${x.id}" aria-label="Aufgabe löschen">×</button></li>`).join('')}</ul>` +
    `<div class="add"><input class="fin" id="e-nt${ri}" data-addin="t:${ri}" placeholder="Neue Aufgabe" aria-label="Neue Aufgabe">${sel1('e-nr' + ri, 1)}<button class="btn" id="a-t${ri}" data-add="t:${ri}">Hinzufügen</button></div>` +
    `<h3>Vorräte</h3><ul class="el">${r.v.map((x) => `<li><input class="fin" id="e-v-${x.id}" data-ev="${ri}:${x.id}" value="${esc(x.n)}" aria-label="Vorrat"><button class="x" id="d-${x.id}" data-del="v:${ri}:${x.id}" aria-label="Vorrat löschen">×</button></li>`).join('') || '<li class="lead">Noch keine Vorräte.</li>'}</ul>` +
    `<div class="add"><input class="fin" id="e-nv${ri}" data-addin="v:${ri}" placeholder="Neuer Vorrat" aria-label="Neuer Vorrat"><button class="btn" id="a-v${ri}" data-add="v:${ri}">Hinzufügen</button></div></div>`).join('');
  h += `</div><div><div class="eb"><h3>WG-Code zum Einladen</h3><p class="code">${esc(showCode(code))}</p><p class="lead">Die anderen öffnen die App und geben diesen Code ein.</p><p><button class="btn" id="copycode">Code kopieren</button></p></div>` +
    `<div class="eb"><h3>Mitbewohner</h3><div class="fields">${C.people.map((p, i) => `<label class="fld">Person ${i + 1}<input class="fin" id="e-p${i}" data-ep="${i}" value="${esc(p)}" maxlength="20"></label>`).join('')}</div></div>` +
    `<div class="eb"><h3>Druck, Strafe und Belohnung</h3><div class="fields">` +
    `<label class="fld">Abgabe sonntags um<input class="fin" type="time" id="r-dl" data-rule="dl" value="${esc(R.dl)}"></label>` +
    `<label class="fld">Mindestens erledigt (%)<input class="fin" type="number" min="0" max="100" step="5" id="r-min" data-rule="min" value="${R.min}"></label>` +
    `<label class="fld">Strafe darunter (Extra-Aufgabe)<input class="fin" id="r-strafe" data-rule="strafe" value="${esc(R.strafe)}" maxlength="120"></label>` +
    `<label class="fld">Bonus für komplette Woche (Punkte)<input class="fin" type="number" min="0" max="50" id="r-bonus" data-rule="bonus" value="${R.bonus}"></label>` +
    `<label class="fld">Urlaubswochen pro Person und Jahr<input class="fin" type="number" min="0" max="52" id="r-urlaub" data-rule="urlaub" value="${R.urlaub}"></label>` +
    `<label class="fld">Belohnung für den Monatssieger<input class="fin" id="r-preis" data-rule="preis" value="${esc(R.preis)}" maxlength="120"></label>` +
    `</div></div><div class="eb"><h3>Alles zurück</h3><p class="lead">Setzt Aufgaben, Vorräte, Namen und Regeln auf den Anfangsplan zurück. Häkchen bleiben.</p><p><button class="btn" id="reset">${resetArm ? 'Wirklich zurücksetzen?' : 'Auf Anfangsplan zurücksetzen'}</button></p></div>` +
    `<div class="eb"><h3>Dieses Gerät</h3><p class="lead">Meldet nur dieses Handy von der WG ab. Der Plan und die Häkchen bleiben für die anderen.</p><p><button class="btn" id="leave">${leaveArm ? 'Wirklich abmelden?' : 'WG auf diesem Gerät verlassen'}</button></p></div></div></div></div>`;
  return h;
}

// ---------- Bedienung ----------
function go(i) { sel = i; msg = ''; render(); const on = document.querySelector('.wk.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function route() { const h = location.hash.slice(1); view = h === 'statistik' || h === 'bearbeiten' ? h : 'woche'; render(); }
async function copyText(b, t, label) {
  try { await navigator.clipboard.writeText(t); b.textContent = 'Kopiert'; } catch (e) { b.textContent = 'Kopieren nicht möglich'; }
  setTimeout(() => { b.textContent = label; }, 1800);
}
function findX(kind, ri, id) { const r = C.rooms[+ri]; return r ? (kind === 't' ? r.t : r.v).find((x) => x.id === id) : null; }
function addItem(spec) {
  const [kind, ri] = spec.split(':'), inp = $((kind === 't' ? 'e-nt' : 'e-nv') + ri), txt = str(inp && inp.value, kind === 't' ? 140 : 80);
  if (!txt) { if (inp) inp.focus(); return; }
  if (kind === 't') { const e = +$('e-nr' + ri).value || 1; edit((c) => { c.rooms[+ri].t.push({ id: nid(), t: txt, e, o: m(T, e) }); }); }
  else edit((c) => { c.rooms[+ri].v.push({ id: nid(), n: txt }); });
  setTimeout(() => { const el = $((kind === 't' ? 'e-nt' : 'e-nv') + ri); if (el) el.focus(); }, 10);
}
function leave() {
  unsubs.forEach((u) => u()); unsubs = [];
  try { localStorage.removeItem('putz:wg'); } catch (e) {}
  code = ''; W = {}; C = clean(null); loaded = false; msg = ''; leaveArm = false;
  $('appview').hidden = true; $('setup').hidden = false; $('setupmsg').textContent = 'Gib den Code deiner WG ein oder leg eine neue WG an.';
}

$('join').addEventListener('click', join);
$('create').addEventListener('click', create);
$('joincode').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled || !$('setup').hidden) return;
  const d = b.dataset;
  if (d.wk != null) go(+d.wk);
  else if (b.id === 'prev') go(sel - 1);
  else if (b.id === 'next') go(sel + 1);
  else if (b.id === 'today') go(T);
  else if (d.me != null) { me = me === +d.me ? -1 : +d.me; lset('putz:me2', me); if (pushOn) saveDevice().catch(() => {}); render(); }
  else if (d.s) setV(d.s, d.v);
  else if (b.id === 'copy') copyText(b, 'Einkauf KW ' + kw(sel).w + '\n' + groups().filter((g) => g.miss.length).map((g) => C.people[g.p] + ': ' + g.miss.map((x) => x.n).join(', ')).join('\n'), 'Liste kopieren');
  else if (b.id === 'copycode') copyText(b, showCode(code), 'Code kopieren');
  else if (b.id === 'push') setupPush(true);
  else if (b.id === 'sample') { sample = !sample; render(); }
  else if (d.pay) { const [i, p] = d.pay.split(':'); const k = key(+i), paid = !!((W[k] || {}).s || {})[p]; saveWeek(k, { s: { [p]: !paid } }); render(); }
  else if (d.vac) { const [i, p] = d.vac.split(':').map(Number); const k = key(i), cur = !!((W[k] || {}).u || {})[p]; if (!cur && L.urlaubCount(W, p, kw(i).y) >= C.rules.urlaub) return; saveWeek(k, { u: { [p]: !cur } }); render(); }
  else if (d.add) addItem(d.add);
  else if (d.del) { const [kind, ri, id] = d.del.split(':'), x = findX(kind, ri, id); if (x) edit((c) => { const r = c.rooms[+ri]; if (kind === 't') r.t = r.t.filter((y) => y.id !== id); else r.v = r.v.filter((y) => y.id !== id); }, 'Gelöscht: ' + (x.t || x.n)); }
  else if (b.id === 'reset') { if (!resetArm) { resetArm = true; render(); setTimeout(() => { resetArm = false; if (view === 'bearbeiten') render(); }, 5000); } else { resetArm = false; edit((c) => { const d0 = clone(DEF); c.people = d0.people; c.rooms = d0.rooms; c.rules = d0.rules; }, 'Plan zurückgesetzt'); } }
  else if (b.id === 'leave') { if (!leaveArm) { leaveArm = true; render(); setTimeout(() => { leaveArm = false; if (view === 'bearbeiten') render(); }, 5000); } else leave(); }
});
$('undo').addEventListener('click', () => { if (toastPrev) { C = clean(toastPrev); saveCfg(); toastPrev = null; render(); } $('toast').hidden = true; });
document.addEventListener('change', (e) => {
  const t = e.target, d = t.dataset || {};
  if (d.t) { setV(d.t, t.checked); return; }
  if (d.pay) { const [i, p] = d.pay.split(':'); saveWeek(key(+i), { s: { [p]: t.checked } }); render(); return; }
  const val = t.value;
  if (d.ep != null) edit((c) => { c.people[+d.ep] = str(val, 20) || c.people[+d.ep]; });
  else if (d.ern != null) edit((c) => { c.rooms[+d.ern].n = str(val, 40) || c.rooms[+d.ern].n; });
  else if (d.et) { const [ri, id] = d.et.split(':'); edit((c) => { const x = c.rooms[+ri].t.find((y) => y.id === id); if (x && str(val, 140)) x.t = str(val, 140); }); }
  else if (d.er) { const [ri, id] = d.er.split(':'); edit((c) => { const x = c.rooms[+ri].t.find((y) => y.id === id); if (x) { x.e = +val || 1; x.o = m(T, x.e); } }); }
  else if (d.ev) { const [ri, id] = d.ev.split(':'); edit((c) => { const x = c.rooms[+ri].v.find((y) => y.id === id); if (x && str(val, 80)) x.n = str(val, 80); }); }
  else if (d.rule) edit((c) => { c.rules[d.rule] = t.type === 'number' ? Number(val) : val; });
});
document.addEventListener('keydown', (e) => { const t = e.target; if (e.key === 'Enter' && t.dataset && t.dataset.addin) { e.preventDefault(); addItem(t.dataset.addin); } });
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(true); });
