// Verschickt die Push-Erinnerungen. Läuft per GitHub Actions (siehe erinnerungen.yml).
// Montag ab 9 Uhr: neue Woche. Mittwoch ab 18 Uhr: Halbzeit (nur unter 50 %).
// Sonntag ab 12 Uhr: letzte Warnung (nur wenn noch etwas offen ist). Nach der Abgabe: Ergebnis.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { clean, cleanWeek, ev, key, kw, weekIndex, deadline, dlLabel, shown } from '../docs/logic.js';

let sa = {};
try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}'); } catch (e) {}
if (!sa.project_id) {
  console.error('Das Secret FIREBASE_SERVICE_ACCOUNT fehlt oder ist kein gültiges JSON. Siehe Anleitung, Schritt 9.');
  process.exit(1);
}
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const fcm = getMessaging();

const TEST = process.env.TEST === 'true';
const [owner, repo] = (process.env.REPO || '').split('/');
const APP_URL = process.env.APP_URL || (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '');

const now = new Date();
const T = weekIndex(now);
const k = key(T);
const day = now.getDay();
const hr = now.getHours();
console.log(`Jetzt: ${now.toLocaleString('de-DE')} (KW ${kw(T).w})${TEST ? ', Testlauf' : ''}`);

async function sende(geraete, p, title, body) {
  let n = 0;
  for (const g of geraete) {
    if (p !== null && g.p !== p) continue;
    const msg = { token: g.token, notification: { title, body } };
    if (APP_URL) msg.webpush = { fcmOptions: { link: APP_URL }, notification: { icon: APP_URL + 'icon-192.png' } };
    try {
      await fcm.send(msg);
      n++;
    } catch (e) {
      const code = e.code || (e.errorInfo && e.errorInfo.code) || '';
      if (/registration-token-not-registered|invalid-registration-token/.test(code)) {
        await g.ref.delete();
        console.log('  Gerät entfernt, weil es nicht mehr erreichbar ist.');
      } else {
        console.log('  Fehler beim Senden:', code || e.message);
      }
    }
  }
  return n;
}

const wgs = await db.collection('wgs').get();
console.log(`${wgs.size} WG(s) gefunden.`);

for (const w of wgs.docs) {
  const C = clean(w.get('cfg'));
  const geraete = (await w.ref.collection('geraete').get()).docs
    .map((d) => ({ ref: d.ref, token: d.get('token'), p: d.get('p') }))
    .filter((g) => typeof g.token === 'string' && g.token && Number.isInteger(g.p));
  console.log(`WG ${w.id.slice(0, 4)}…: ${geraete.length} Gerät(e) mit Push`);
  if (!geraete.length) continue;

  if (TEST) {
    const n = await sende(geraete, null, 'WG-Putzplan', 'Test: Push-Nachrichten funktionieren.');
    console.log(`  ${n} Test-Nachricht(en) verschickt.`);
    continue;
  }

  const wref = w.ref.collection('wochen').doc(k);
  const snap = await wref.get();
  const raw = snap.exists ? snap.data() : {};
  const sent = raw.n || {};
  const e = ev(C, T, cleanWeek(raw));
  const dl = deadline(C, T);

  const faellig = [];
  if (day === 1 && hr >= 9 && !sent.mo) faellig.push('mo');
  if (day === 3 && hr >= 18 && !sent.mi) faellig.push('mi');
  if (day === 0 && hr >= 12 && now < dl && !sent.so) faellig.push('so');
  if (now >= dl && !sent.end) faellig.push('end');

  for (const typ of faellig) {
    for (const x of e) {
      if (x.vac) { console.log(`  ${typ}: ${C.people[x.p]} hat Urlaub, keine Nachricht`); continue; }
      const offen = x.tot - x.done;
      const raum = x.r.n;
      const wisch = x.r.t.some((t) => t.w && shown(t, T));
      let titel = null, text = null;
      if (typ === 'mo') {
        titel = `KW ${kw(T).w}: Du hast ${raum}`;
        text = `${x.tot} Sachen bis ${dlLabel(C)}.` + (wisch ? ' Diesmal mit Böden wischen.' : '');
      }
      if (typ === 'mi' && x.pct < 50) {
        titel = 'Halbzeit';
        text = `${raum}: erst ${x.done} von ${x.tot} erledigt. Bis ${dlLabel(C)} brauchst du ${C.rules.min} %.`;
      }
      if (typ === 'so' && offen) {
        titel = `Heute bis ${C.rules.dl} Uhr`;
        text = `Noch ${offen} offen in ${raum}.` + (x.pct < C.rules.min && C.rules.strafe ? ` Unter ${C.rules.min} % heißt es: ${C.rules.strafe}.` : '');
      }
      if (typ === 'end') {
        titel = x.strike ? 'Woche verpasst' : 'Woche geschafft';
        text = x.strike ? `${raum}: nur ${x.pct} %. Strafe: ${C.rules.strafe || 'siehe Plan'}.` : `${raum}: ${x.pct} %, plus ${x.pts} Punkte.`;
      }
      if (titel) {
        const n = await sende(geraete, x.p, titel, text);
        console.log(`  ${typ} an ${C.people[x.p]}: ${n} Gerät(e)`);
      }
    }
    await wref.set({ n: { [typ]: true } }, { merge: true });
  }
  if (!faellig.length) console.log('  Gerade ist nichts fällig.');
}
