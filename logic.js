// Gemeinsame Logik für App und Erinnerungs-Skript: Rotation, Plan, Punkte, Strafen.

export const DEF = {
  people: ['Ben', 'Moritz', 'Eli'],
  rooms: [
    { n: 'Küche + Boden', t: [
      { id: 'k1', t: 'Arbeitsflächen abräumen und abwischen' },
      { id: 'k2', t: 'Herd und Kochfeld reinigen' },
      { id: 'k3', t: 'Spüle und Wasserhahn putzen, Abflusssieb leeren' },
      { id: 'k4', t: 'Schrankfronten, Griffe und Kühlschranktür abwischen' },
      { id: 'k5', t: 'Mikrowelle innen auswischen' },
      { id: 'k6', t: 'Kühlschrank: Abgelaufenes raus, Fächer auswischen' },
      { id: 'k7', t: 'Kaffeemaschine sauber machen: Satz leeren, Tropfschale und Kanne spülen' },
      { id: 'k8', t: 'Geschirrtücher und Lappen waschen, Spülschwamm tauschen' },
      { id: 'k9', t: 'Müll, Bio, Gelben Sack und Altpapier rausbringen' },
      { id: 'k10', t: 'Mülleimer auswischen' },
      { id: 'k11', t: 'Böden in der ganzen Wohnung saugen' },
      { id: 'k12', t: 'Böden in der ganzen Wohnung wischen (Meister Proper)', e: 2, o: 0, w: true },
      { id: 'k13', t: 'Backofen reinigen (Ofenreiniger)', e: 4, o: 1 },
      { id: 'k14', t: 'Dunstabzug-Filter entfetten (Fettlöser), Spülenabfluss mit Rohrreiniger', e: 4, o: 3 }],
      v: [{ id: 's-salz', n: 'Salz' }, { id: 's-pfeffer', n: 'Pfeffer' }, { id: 's-oel', n: 'Olivenöl' }, { id: 's-schwamm', n: 'Schwämme' }, { id: 's-putz', n: 'Putzsachen (Spülmittel, Müllbeutel …)' }, { id: 's-ofen', n: 'Ofenreiniger' }, { id: 's-fett', n: 'Fettlöser' }, { id: 's-rohr', n: 'Rohrreiniger' }, { id: 's-back', n: 'Backpapier' }, { id: 's-wisch', n: 'Wischmittel (Meister Proper)' }] },
    { n: 'Esszimmer + Wohnzimmer', t: [
      { id: 'w1', t: 'Aufräumen: Geschirr in die Küche, Herumliegendes wegräumen' },
      { id: 'w2', t: 'Esstisch und Stühle abwischen' },
      { id: 'w3', t: 'Oberflächen wischen: Couchtisch, Regale, Sideboard, Fensterbänke' },
      { id: 'w4', t: 'Staub wischen: Fernseher, Lampen, Bilder, Deko' },
      { id: 'w5', t: 'Sofa absaugen, Kissen aufschütteln, Decken falten' },
      { id: 'w6', t: 'Türklinken und Lichtschalter abwischen' },
      { id: 'w7', t: 'Pflanzen gießen' },
      { id: 'w8', t: 'Fenster putzen (Glasreiniger)', e: 4, o: 0 },
      { id: 'w9', t: 'Heizkörper und Fußleisten abstauben', e: 4, o: 2 }], v: [] },
    { n: 'Bad', t: [
      { id: 'b1', t: 'Spiegel putzen (Glasreiniger)' },
      { id: 'b2', t: 'Waschbecken und Armaturen reinigen' },
      { id: 'b3', t: 'Klo putzen: innen mit WC-Ente, Brille, Deckel und Spülknopf desinfizieren' },
      { id: 'b4', t: 'Dusche bzw. Wanne reinigen (Badreiniger), Haare aus dem Abfluss' },
      { id: 'b5', t: 'Fliesen und Duschwand abwischen' },
      { id: 'b6', t: 'Ablagen und Oberflächen wischen (Allzweckreiniger)' },
      { id: 'b7', t: 'Türklinke und Lichtschalter desinfizieren' },
      { id: 'b8', t: 'Mülleimer leeren' },
      { id: 'b9', t: 'Handtücher und Badvorleger abhängen, waschen und frisch aufhängen' },
      { id: 'b10', t: 'Badboden feucht wischen, vor allem rund ums Klo' },
      { id: 'b11', t: 'Duschkopf und Armaturen entkalken', e: 4, o: 1 },
      { id: 'b12', t: 'Abflüsse von Dusche und Waschbecken mit Rohrreiniger', e: 4, o: 3 }],
      v: [{ id: 's-glas', n: 'Glasreiniger' }, { id: 's-desi', n: 'Desinfektionsmittel' }, { id: 's-wc', n: 'WC-Ente' }, { id: 's-allz', n: 'Allzweckreiniger' }, { id: 's-bad', n: 'Badreiniger' }, { id: 's-hand', n: 'Einweghandschuhe' }, { id: 's-seife', n: 'Seife' }, { id: 's-klo', n: 'Klopapier' }] }],
  rules: { dl: '20:00', min: 80, strafe: 'Eine Woche lang zusätzlich den Müll rausbringen', bonus: 5, preis: 'Die anderen zwei geben ein Getränk aus', urlaub: 5 }
};

export const SV = ['da', 'fehlt', 'gekauft'];
export const RH = [[1, 'jede Woche'], [2, 'alle 2 Wochen'], [4, 'alle 4 Wochen']];
export const A = Date.UTC(2026, 10, 30); // Montag KW 49/2026: Person 1 hat Bereich 1
export const D = 864e5;
export const IDR = /^[A-Za-z0-9_-]{1,40}$/;
export const WKR = /^\d{4}-W\d\d$/;

export const m = (a, n) => ((a % n) + n) % n;
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const str = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
export const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)) : d; };
export const mon = (i) => new Date(A + i * 7 * D);
export const thu = (i) => new Date(A + i * 7 * D + 3 * D);
export const kw = (i) => { const t = thu(i), y = t.getUTCFullYear(); return { y, w: 1 + Math.floor((t - Date.UTC(y, 0, 1)) / D / 7) }; };
export const key = (i) => { const k = kw(i); return k.y + '-W' + String(k.w).padStart(2, '0'); };
export const fmt = (d) => d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.';
export const who = (r, i) => m(r - i, 3);
export const shown = (x, i) => x.e === 1 || m(i, x.e) === m(x.o, x.e);
export const mk = (i) => { const t = thu(i); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
export const mname = (i) => thu(i).toLocaleDateString('de-DE', { month: 'long', timeZone: 'UTC' });
export const weekIndex = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - A) / D / 7);
export const tagOf = (x) => (x.w ? 'Wischwoche' : x.e === 2 ? 'alle 2 Wochen' : x.e === 4 ? 'alle 4 Wochen' : '');

function fix(o) {
  for (const r of o.rooms) for (const x of r.t) { x.e = [1, 2, 4].includes(x.e) ? x.e : 1; x.o = Number.isInteger(x.o) ? m(x.o, x.e) : 0; x.w = !!x.w; }
  return o;
}

export function clean(c) {
  const o = clone(DEF);
  if (!c || typeof c !== 'object') return fix(o);
  if (Array.isArray(c.people)) o.people = o.people.map((p, i) => str(c.people[i], 20) || p);
  if (Array.isArray(c.rooms)) o.rooms = o.rooms.map((r, ri) => {
    const s = c.rooms[ri];
    if (!s || typeof s !== 'object') return r;
    return {
      n: str(s.n, 40) || r.n,
      t: Array.isArray(s.t) ? s.t.filter((x) => x && IDR.test(x.id)).slice(0, 60).map((x) => ({ id: x.id, t: str(x.t, 140) || 'Aufgabe', e: x.e, o: x.o, w: !!x.w })) : r.t,
      v: Array.isArray(s.v) ? s.v.filter((x) => x && IDR.test(x.id)).slice(0, 60).map((x) => ({ id: x.id, n: str(x.n, 80) || 'Artikel' })) : r.v
    };
  });
  const r = c.rules || {}, d = o.rules;
  o.rules = {
    dl: /^\d\d:\d\d$/.test(r.dl) ? r.dl : d.dl,
    min: num(r.min, 0, 100, d.min),
    strafe: typeof r.strafe === 'string' ? str(r.strafe, 120) : d.strafe,
    bonus: num(r.bonus, 0, 50, d.bonus),
    preis: typeof r.preis === 'string' ? str(r.preis, 120) : d.preis,
    urlaub: num(r.urlaub, 0, 52, d.urlaub)
  };
  return fix(o);
}

export function cleanWeek(d) {
  const o = { h: {}, s: {}, u: {} };
  if (!d || typeof d !== 'object') return o;
  if (d.h && typeof d.h === 'object') for (const k in d.h) { const v = d.h[k]; if (IDR.test(k) && (v === true || SV.includes(v))) o.h[k] = v; }
  if (d.s && typeof d.s === 'object') for (const k of ['0', '1', '2']) if (d.s[k] === true) o.s[k] = true;
  if (d.u && typeof d.u === 'object') for (const k of ['0', '1', '2']) if (d.u[k] === true) o.u[k] = true;
  return o;
}

export const dlLabel = (C) => 'Sonntag ' + C.rules.dl;
export function deadline(C, i) {
  const d = mon(i), [hh, mm] = C.rules.dl.split(':').map(Number);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 6, hh, mm);
}
export const closed = (C, i, now = Date.now()) => now >= deadline(C, i).getTime();
export function left(C, i, now = Date.now()) {
  const ms = deadline(C, i) - now;
  if (ms <= 0) return 'abgelaufen';
  const d = Math.floor(ms / D);
  if (d >= 1) return 'noch ' + d + (d === 1 ? ' Tag' : ' Tage');
  return 'noch ' + Math.ceil(ms / 36e5) + ' Std.';
}

// Auswertung einer Woche: pro Bereich Person, erledigt, Quote, Punkte, Strafe.
export function ev(C, i, wd, neg) {
  const h = (wd && wd.h) || {}, s = (wd && wd.s) || {}, u = (wd && wd.u) || {};
  return C.rooms.map((r, ri) => {
    const p = who(ri, i), ts = r.t.filter((x) => shown(x, i));
    const tot = ts.length + r.v.length;
    let done = 0, pts = 0;
    for (const x of ts) if (h[x.id] === true) { done++; pts += x.e > 1 ? 2 : 1; }
    for (const x of r.v) { const v = h[x.id]; if (v === 'da' || v === 'gekauft') { done++; pts += v === 'gekauft' ? 2 : 1; } }
    const pct = tot ? Math.round((done / tot) * 100) : 100;
    if (tot && done === tot) pts += C.rules.bonus;
    const cl = i >= 0 || neg ? closed(C, i) : false;
    const vac = !!u[p];
    return { r, ri, p, tot, done, pct, pts, cl, vac, strike: cl && !vac && pct < C.rules.min, paid: !!s[p] };
  });
}

export function agg(C, Wm, i0, T) {
  const P = C.people.map((n, p) => ({ p, n, pts: 0, ok: 0, cl: 0, st: 0, open: 0, vac: 0 }));
  const strikes = [], heat = [], miss = {}, months = {};
  for (let i = i0; i <= T; i++) {
    const wd = Wm[key(i)], e = ev(C, i, wd, i0 < 0);
    heat.push({ i, e });
    for (const x of e) {
      const a = P[x.p];
      a.pts += x.pts;
      (months[mk(i)] = months[mk(i)] || { i, p: [0, 0, 0] }).p[x.p] += x.pts;
      if (x.vac) a.vac++;
      else if (x.cl) { a.cl++; if (x.strike) { a.st++; if (!x.paid) a.open++; strikes.push(Object.assign({ i }, x)); } else a.ok++; }
    }
    const h = (wd && wd.h) || {};
    for (const r of C.rooms) for (const v of r.v) if (h[v.id] === 'fehlt' || h[v.id] === 'gekauft') miss[v.id] = (miss[v.id] || 0) + 1;
  }
  return { P, strikes, heat, miss, months };
}

// Urlaubswochen einer Person im Kalenderjahr y (nach ISO-Woche).
export function urlaubCount(Wm, p, y) {
  let n = 0;
  for (const k in Wm) if (k.startsWith(y + '-W') && Wm[k] && Wm[k].u && Wm[k].u[p]) n++;
  return n;
}
