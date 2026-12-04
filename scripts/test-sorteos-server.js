// #271 / #271b SORTEOS: ejecuta el bloque de server.js (entre '// ===== #271 SORTEOS' y '// ===== fin #271 SORTEOS =====') con modelos,
// Config y 1girox simulados, moviendo el reloj. Cubre: interruptor APAGADO (rutas 404 FEATURE_OFF, GET off:true, motor y aviso quietos),
// interruptor de adentro también para "Recalcular" (sólo admin general), motor (tickets correlativos, idempotentes aunque se pierdan los
// puntajes o se repita la emisión), celular VERIFICADO, inscripción (no después del cierre; anotado tarde no entra a la lista del mes
// cerrado), Gran Sorteo sin cambiar fechas con tickets, config ilegible ⇒ no se guarda, sorteos sin "adelantar" (huella sólo con el período
// cerrado + 6 h, semilla con ≥12 h de diferencia y desde la hora publicada), semilla oculta en el panel antes de revelar, ganador uniforme
// sobre la lista CONGELADA, el mes que cerró del mensual (puntuado hasta el fin, huella y semilla automáticas, 2° y 3° guardados),
// SORTEO EXTRA con huella y sin repetir, PAGO con reference fija (falla → reintento → 1 acreditación; doble click; marca perdida; marca sólo
// si sigue siendo el ganador), multicuenta por banco, explicación de Soporte, aviso semanal como lote con tope, caché de la pantalla y
// batch de 1girox caído. #271c: mezcla del EXTRA en otro dominio que la huella, 2°/3° filtrando anotados primero, lista pública
// ("ver lista"), pago sin marcar si falla la Transaction, monto del quincenal fijo al publicar, lock del motor que descansa 50 min,
// activación (nada de períodos cerrados antes de prender, nada con PRÓXIMAMENTE), escritura del acta sin upsert y lista en partes.
// #271d: pago en pasos (acreditado → Transaction con id fijo → pagado; el reintento no vuelve a llamar a 1girox), aviso cuando ESTA
// llamada marca pagado, rollover propio de los premios con nota honesta, huella vieja del EXTRA (409 + descartar), reiniciar activación
// (botón y automático), "ver lista" sólo con todo prendido y sin páginas fuera de rango, el acta se recrea si se borró, el lock del motor
// sólo descansa tras una pasada real y prender "Sorteos visibles" dispara una pasada.
const fs = require('fs'); const vm = require('vm'); const assert = require('assert');
const R = require('../src/services/sorteos');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8');
const a = src.indexOf('// ===== #271 SORTEOS'); const b = src.indexOf('// ===== fin #271 SORTEOS =====');
if (a < 0 || b < 0) throw new Error('bloque no encontrado'); const block = src.slice(a, b);
// --- mocks
function q(data) { const o = { select: () => o, sort: () => o, limit: () => o, skip: () => o, lean: () => o, catch: () => o, then: (res, rej) => Promise.resolve().then(() => (typeof data === 'function' ? data() : data)).then(res, rej) }; return o; }
const store = { entries: [], scores: [], tickets: [], counters: {}, config: {}, pushes: [], notes: [], msgs: [], txs: [], credits: [], stories: [], batches: [], bank: [] };
const flags = { sorteos: false, stories: false }; let cfgReadFails = false; let txFail = 0;
const users = [{ id: 'u1', username: 'lalodj', role: 'user', team: 'T1', phone: '', fcmToken: 't', fcmTokenContext: 'standalone', fcmTokens: [] }, { id: 'u2', username: 'juanperez22', role: 'user', phone: '+5491155551234', fcmToken: null, fcmTokens: [] }, { id: 'u3', username: 'nuevito', role: 'user', fcmTokens: [] }];
const DEPS = [{ _id: 'u1', n: 4, total: 150000, first: new Date('2026-12-10T15:00:00Z'), username: 'lalodj' }, { _id: 'u2', n: 1, total: 20000, first: new Date('2026-12-12T15:00:00Z'), username: 'juanperez22' }];
const DAYS = [{ _id: { u: 'u1', d: '2026-12-10' }, total: 50000 }, { _id: { u: 'u1', d: '2026-12-11' }, total: 50000 }, { _id: { u: 'u1', d: '2026-12-12' }, total: 50000 }, { _id: { u: 'u2', d: '2026-12-12' }, total: 20000 }];
const Transaction = { aggregate: async (pipe) => JSON.stringify(pipe).includes('$dateToString') ? DAYS : DEPS,
  findOne: (f) => q(() => f.$or ? (store.txs.find((t) => f.$or.some((o) => (o.id && t.id === o.id) || (o['metadata.sorteoRef'] && t.metadata.sorteoRef === o['metadata.sorteoRef']))) || null) : f['metadata.sorteoRef'] ? (store.txs.find((t) => t.metadata.sorteoRef === f['metadata.sorteoRef']) || null) : (DEPS.some((d) => d._id === f.userId) ? { _id: 1 } : null)),
  create: async (d) => { if (txFail > 0) { txFail--; throw new Error('base caída'); } if (store.txs.some((t) => t.id === d.id)) throw Object.assign(new Error('E11000 id'), { code: 11000 }); store.txs.push(d); return d; }, distinct: async () => ['u1', 'u2', 'u3'] };
const User = { findOne: (f) => q(() => users.find((u) => u.id === f.id) || null),
  find: (f) => q(() => users.filter((u) => (!f.id || !f.id.$in || f.id.$in.includes(u.id)) && (f.$or ? (u.isBlocked === true || (Array.isArray(u.fraudFlags) && u.fraudFlags.length > 0) || (u.role && u.role !== 'user')) : (u.role === 'user' && !u.isBlocked)))) };
const cmp = (x, y) => (x instanceof Date || y instanceof Date ? new Date(x).getTime() - new Date(y).getTime() : (x < y ? -1 : x > y ? 1 : 0));
const match = (s, f) => Object.keys(f).every((k) => { const v = f[k]; if (k === '$or') return v.some((o) => match(s, o)); if (v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof RegExp)) { if ('$gt' in v && !(s[k] != null && cmp(s[k], v.$gt) > 0)) return false; if ('$gte' in v && !(s[k] != null && cmp(s[k], v.$gte) >= 0)) return false; if ('$lt' in v && !(s[k] != null && cmp(s[k], v.$lt) < 0)) return false; if ('$lte' in v && !(s[k] != null && cmp(s[k], v.$lte) <= 0)) return false; if ('$ne' in v && s[k] === v.$ne) return false; if ('$in' in v && !v.$in.includes(s[k])) return false; if ('$nin' in v && v.$nin.includes(s[k])) return false; return true; } if (v instanceof RegExp) return v.test(String(s[k] || '')); return s[k] === v; });
const SorteoEntry = { find: (f) => q(() => store.entries.filter((e) => match(e, f))), countDocuments: async (f) => store.entries.filter((e) => match(e, f)).length, distinct: async (fld, f) => store.entries.filter((e) => match(e, f)).map((e) => e[fld]),
  findOneAndUpdate: (f, u) => q(() => { let e = store.entries.find((x) => x.userId === f.userId && x.key === f.key); if (!e) { e = Object.assign({}, f, u.$setOnInsert); store.entries.push(e); } Object.assign(e, u.$set); return e; }) };
const SorteoScore = { find: (f) => q(() => store.scores.filter((s) => match(s, f)).sort((x, y) => y.points - x.points)), findOne: (f) => q(() => store.scores.find((s) => match(s, f)) || null), countDocuments: async (f) => store.scores.filter((s) => match(s, f)).length,
  updateMany: (f) => q(() => { for (const s of store.scores) if (match(s, f)) { s.joined = true; s.eligible = s.deposits >= 1; } return {}; }),
  aggregate: async (pipe) => { const m = pipe[0].$match; const rows = store.scores.filter((s) => match(s, m)); const g = {}; for (const s of rows) { const k = String(!!s.joined); g[k] = g[k] || { _id: !!s.joined, n: 0, days: 0, deps: 0, total: 0, weeks: 0, tickets: 0 }; const o = g[k]; o.n++; o.days += s.depositDays || 0; o.deps += s.deposits || 0; o.total += s.depositTotal || 0; o.weeks += s.activeWeeks || 0; o.tickets += s.tickets || 0; } return Object.values(g).map((o) => Object.assign(o, { days: o.days / o.n, deps: o.deps / o.n, total: o.total / o.n, weeks: o.weeks / o.n, tickets: o.tickets / o.n })); },
  bulkWrite: async (ops) => { for (const op of ops) { const u = op.updateOne; let s = store.scores.find((x) => match(x, u.filter)); if (!s) { s = Object.assign({}, u.filter); store.scores.push(s); } Object.assign(s, u.update.$set); } } };
const SorteoTicket = { countDocuments: async (f) => store.tickets.filter((t) => match(t, f)).length, find: (f) => q(() => store.tickets.filter((t) => match(t, f)).sort((x, y) => x.n - y.n)), findOne: (f) => q(() => store.tickets.find((t) => match(t, f)) || null),
  insertMany: async (docs) => { for (const d of docs) { if (store.tickets.some((t) => t.key === d.key && t.periodKey === d.periodKey && (t.n === d.n || (t.userId === d.userId && t.seq === d.seq)))) throw Object.assign(new Error('E11000 dup ticket'), { code: 11000 }); store.tickets.push(Object.assign({}, d)); } },
  aggregate: async (pipe) => { const m = pipe[0].$match; const byUser = typeof pipe[1].$group._id === 'object'; const g = {}; for (const t of store.tickets.filter((t) => match(t, m))) { const k = byUser ? t.userId + '|' + t.reason : t.reason; g[k] = (g[k] || 0) + 1; } return Object.keys(g).map((k) => (byUser ? { _id: { u: k.split('|')[0], r: k.split('|')[1] }, n: g[k] } : { _id: k, n: g[k] })); } };
const SorteoCounter = { findOneAndUpdate: (f, u) => q(() => { const k = f.key + ':' + f.periodKey; store.counters[k] = (store.counters[k] || 0) + u.$inc.next; return { key: f.key, periodKey: f.periodKey, next: store.counters[k] }; }) };
const BankMovement = { distinct: async (fld, f) => [...new Set(store.bank.filter((m) => f.matchedUserId.$in.includes(m.matchedUserId)).map((m) => m.fromKey))],
  aggregate: async (pipe) => { const keys = pipe[0].$match.fromKey.$in; const g = {}; for (const m of store.bank) if (keys.includes(m.fromKey)) { g[m.fromKey] = g[m.fromKey] || new Set(); g[m.fromKey].add(m.matchedUserId); } return Object.keys(g).map((k) => ({ _id: k, users: [...g[k]] })); } };
const girox = { creditFail: 0, calls: 0, getPlayersStatsBatch: async (names) => ({ success: true, players: Object.fromEntries(names.map((n) => [n, { wagered: n === 'lalodj' ? 1200000 : 50000, bonusGranted: n === 'lalodj' ? 50000 : 0 }])) }),
  creditGift: async (username, amount, opts) => { girox.calls++; girox.lastOpts = opts; if (girox.creditFail > 0) { girox.creditFail--; return { success: false, error: 'timeout' }; } const dup = store.credits.some((c) => c.ref === opts.reference); if (!dup) store.credits.push({ username, amount, ref: opts.reference, opts }); return { success: true, duplicate: dup, rolloverApplied: opts.ignoreGlobalRollover ? (opts.rolloverX || 0) : 3, data: { transfer_id: 'tr-' + store.credits.length } }; } };
// Config: documentos { key → value } con updates por campo (`value.a.b`), condiciones ($exists / null / igualdad, también dentro de arrays) como Mongo.
const vals = (o, path) => path.split('.').reduce((acc, p) => acc.flatMap((v) => (v == null ? [undefined] : Array.isArray(v) ? v.map((x) => (x == null ? undefined : x[p])) : [v[p]])), [o]);
const setPath = (o, path, val) => { const ps = path.split('.'); let cur = o; for (let i = 0; i < ps.length - 1; i++) { if (cur[ps[i]] == null || typeof cur[ps[i]] !== 'object') cur[ps[i]] = {}; cur = cur[ps[i]]; } cur[ps[ps.length - 1]] = val; };
const unsetPath = (o, path) => { const ps = path.split('.'); const last = ps.pop(); const p = ps.reduce((v, x) => (v == null ? undefined : v[x]), o); if (p) delete p[last]; };
const condOk = (doc, filter) => Object.keys(filter).filter((k) => k !== 'key').every((k) => { const vs = vals({ value: doc }, k).filter((v) => v !== undefined); const c = filter[k]; if (c && typeof c === 'object' && '$exists' in c) return c.$exists ? vs.length > 0 : vs.length === 0; if (c === null) return vs.length === 0 || vs.every((v) => v === null); return vs.includes(c); });
const clone = (v) => JSON.parse(JSON.stringify(v));
const Config = {
  set: async (k, v) => { store.config[k] = clone(v); },
  create: async (d) => { if (d.key in store.config) throw Object.assign(new Error('dup'), { code: 11000 }); store.config[d.key] = clone(d.value); return d; },
  findOne: (f) => q(() => { if (cfgReadFails) throw new Error('db caída'); return f.key in store.config ? { key: f.key, value: clone(store.config[f.key]) } : null; }),
  findOneAndUpdate: (f, u) => q(() => { if (!(f.key in store.config)) return null; const cur = store.config[f.key] || {}; const doneOk = (f.$or || []).some((o) => 'value.done' in o) && cur.done === true; if (!(cur.until == null || cur.until < Date.now() || doneOk)) return null; store.config[f.key] = clone(u.$set.value); return { key: f.key }; }),
  deleteOne: async (f) => { const d = store.config[f.key]; if (d && (!f['value.owner'] || d.owner === f['value.owner'])) delete store.config[f.key]; return {}; },
  updateOne: async (f, u) => { const doc = store.config[f.key]; if (!doc) return { matchedCount: 0 }; if (f['value.owner'] && doc.owner !== f['value.owner']) return { matchedCount: 0 }; for (const [k, v] of Object.entries(u.$set || {})) setPath(store.config, f.key + '.' + k.slice(6), v); return { matchedCount: 1 }; },
  collection: { updateOne: async (filter, update, opts) => {
    const exists = filter.key in store.config; const doc = store.config[filter.key];
    if (exists && !condOk(doc, filter)) { if (opts && opts.upsert) throw Object.assign(new Error('E11000'), { code: 11000 }); return { matchedCount: 0, upsertedCount: 0 }; }
    if (!exists && !(opts && opts.upsert)) return { matchedCount: 0, upsertedCount: 0 };
    if (!exists) store.config[filter.key] = update.$setOnInsert && update.$setOnInsert.value ? clone(update.$setOnInsert.value) : {};
    for (const [k, v] of Object.entries(update.$set || {})) if (k.startsWith('value.')) setPath(store.config[filter.key], k.slice(6), clone(v));
    for (const k of Object.keys(update.$unset || {})) if (k.startsWith('value.')) unsetPath(store.config[filter.key], k.slice(6));
    return { matchedCount: exists ? 1 : 0, upsertedCount: exists ? 0 : 1 };
  } } };
const routes = {}; const reg = (m) => (p, ...h) => { routes[m + ' ' + p] = h.filter((x) => typeof x === 'function'); };
const app = { get: reg('GET'), post: reg('POST'), put: reg('PUT') };
const ctx = { require: (p) => { if (p.endsWith('SorteoEntry')) return SorteoEntry; if (p.endsWith('SorteoScore')) return SorteoScore; if (p.endsWith('SorteoTicket')) return SorteoTicket; if (p.endsWith('SorteoCounter')) return SorteoCounter; if (p.endsWith('SorteoImage')) return { findOne: () => q(null), create: async () => ({}), deleteOne: () => q(null) }; if (p.endsWith('/sorteos')) return R; return require(p); },
  app, authMiddleware: (req, res, next) => next(), adminMiddleware: (req, res, next) => next(), getConfig: async (k, d) => (k in store.config ? clone(store.config[k]) : d), Config,
  featureFlags: { isOn: async (n) => flags[n] === true }, _isGeneralAdminReq: (req) => req.user.role === 'admin' && !req.user.team,
  renderSystemCommand: async (name, fb, vars) => String(fb).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m)),
  Message: { create: async (d) => { store.msgs.push({ to: d.receiverId, content: d.content, o: { metadata: d.metadata } }); return Object.assign({ timestamp: new Date() }, d); } },
  io: { to: () => ({ emit() {} }) }, notifyAdmins() {}, sendPushIfOffline: async (u, title, body, data) => { store.pushes.push({ names: [u.username], title, body, data }); return { sent: 1 }; },
  _giftMeta: (r) => (r && r.mergedOld ? { metadata: { creditedAs: 'bonus', mergedBonus: r.mergedOld } } : {}),
  Story: { exists: async () => false, create: async (d) => { store.stories.push(d); return d; } },
  BankMovement, getHgcashConfig: async () => ({ accountName: 'Nuéstra  sa' }), _hgAccounts: [], _fpAccounts: [{ key: 'f1' }], _fpHolderOf: () => null,
  _normName: (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(),
  getNotifCenterConfig: async () => ({ monthlyCap: 8 }),
  _createNotifBatchFromBody: async (body, by) => { store.batches.push({ body, by }); return { http: 200, body: { success: true, totals: { recipients: body.usernames.length } } }; },
  logger: { info() {}, warn(m) { store.warn = m; }, error(m) { store.err = m; } },
  Transaction, User, girox, uuidv4: () => 'id-' + Math.random().toString(16).slice(2), crypto: require('crypto'), setTimeout: () => 0, setInterval: () => 0, console, Date, Math, Object, Array, JSON, Number, String, Boolean, Promise, Map, Set, RegExp, BigInt, Error, Buffer, isNaN, parseInt, parseFloat, process: { env: {} },
  sendNotificationToUsernames: async (U, names, title, body, data) => { store.pushes.push({ names, title, body, data }); return { success: true, successCount: names.length }; }, _emitAdminOnlyChatNote: async (id, u, t) => { store.notes.push(t); } };
vm.createContext(ctx); vm.runInContext(block, ctx);
const call = async (key, req) => {
  const hs = routes[key]; if (!hs) throw new Error('ruta ' + key); let out = null, status = 200; const res = { json: (j) => { out = j; return res; }, status: (s) => { status = s; return res; }, set: () => res, setHeader() {}, end() {} };
  const rq = Object.assign({ params: {}, body: {}, query: {}, user: { userId: 'u1', username: 'lalodj', role: 'admin' } }, req || {});
  for (const h of hs) { let nxt = false; await h(rq, res, () => { nxt = true; }); if (!nxt) break; }
  return { status, out };
};
const DEP = { userId: 'd', username: 'dep', role: 'depositor' };
(async () => {
  const RealDate = Date; let fixed = new RealDate('2026-12-15T15:00:00Z'); /* martes 12:00 ART: los dos sorteos en curso, día del 1er quincenal */
  ctx.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed.getTime(); } };
  const at = (iso) => { fixed = new RealDate(iso); };
  // --- INTERRUPTOR APAGADO (de fábrica): nada responde, nada corre
  let r = await call('GET /api/sorteos'); assert.ok(r.out.off === true && r.out.enabled === false && !r.out.sorteos.length, 'GET off');
  for (const [k, rq] of [['POST /api/sorteos/:key/join', { params: { key: 'mensual' } }], ['GET /api/admin/sorteos'], ['PUT /api/admin/sorteos'], ['POST /api/admin/sorteos/recalc'], ['POST /api/admin/sorteos/:key/pay', { params: { key: 'mensual' } }], ['POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' } }], ['POST /api/admin/sorteos/explain'], ['GET /api/admin/sorteos/stats'], ['POST /api/admin/sorteos/nudge/run'], ['GET /api/sorteos/img/:id', { params: { id: 'abcdefgh-1234' } }]]) {
    r = await call(k, rq); assert.strictEqual(r.status, 404, k); assert.strictEqual(r.out.code, 'FEATURE_OFF', k);
  }
  assert.strictEqual((await ctx._sorteoTick()).off, true); assert.strictEqual(await ctx._sorteoNudgeTick(false), null);
  assert.ok(!store.tickets.length && !store.scores.length && !store.pushes.length && !store.credits.length, 'apagado: ni tickets, ni puntos, ni pushes, ni plata');
  console.log('✔ función APAGADA: 10 rutas 404 FEATURE_OFF · GET off:true · motor y aviso quietos');
  flags.sorteos = true;
  r = await call('GET /api/sorteos'); assert.ok(r.out.enabled === false && !r.out.off, 'interruptor de adentro apagado de fábrica');
  // item 2: "Recalcular" respeta el interruptor de adentro y es sólo del admin general
  r = await call('POST /api/admin/sorteos/recalc'); assert.strictEqual(r.status, 400); assert.ok(!store.scores.length && !store.tickets.length);
  assert.ok(store.config.srtlock_tick.until === 0 && !store.config.srtlock_tick.done, '#271d-8: pasada sin hacer nada ⇒ el lock no queda descansando'); assert.ok(!(await ctx._sorteoTick()).busy);
  r = await call('POST /api/admin/sorteos/recalc', { user: DEP }); assert.strictEqual(r.status, 403);
  // item 5: config ilegible ⇒ no se guarda nada (ni config ni foto)
  cfgReadFails = true; r = await call('PUT /api/admin/sorteos', { body: { config: { enabled: true } } }); assert.strictEqual(r.status, 503);
  r = await call('POST /api/admin/sorteos/prize-image', { body: { key: 'mensual', pos: 1, dataUrl: 'data:image/png;base64,AAAA' } }); assert.strictEqual(r.status, 503); cfgReadFails = false; assert.ok(!('sorteos' in store.config));
  r = await call('PUT /api/admin/sorteos', { body: { config: { mensual: { publishHour: 25 } } } }); assert.strictEqual(r.status, 400, 'B6: hora 0–23');
  r = await call('PUT /api/admin/sorteos', { body: { config: { enabled: true } } }); assert.ok(r.out.success && r.out.config.enabled && r.out.config.gran.comingSoon === true);
  await ctx._sorteoKickWait(); assert.ok(store.config.sorteoactivated && store.config.sorteoactivated.mensual && store.config.srtlock_tick.done === true, '#271d-8: prender "visibles" dispara una pasada');
  // B4: 1ª pasada con todo prendido = ACTIVACIÓN. El mes anterior (nov, cerró antes) no se toca; el Gran Sorteo en PRÓXIMAMENTE tampoco.
  await call('POST /api/admin/sorteos/recalc');
  assert.ok(/antes de activar/.test(store.config.sorteodiag.runs['mensual:prev'].skipped), JSON.stringify(store.config.sorteodiag.runs));
  assert.ok(/PRÓXIMAMENTE/.test(store.config.sorteodiag.runs.gran.skipped)); assert.ok(!store.tickets.some((t) => t.key === 'gran' || t.periodKey === '2026-11') && !store.scores.some((x) => x.key === 'gran'));
  assert.ok(!Object.keys((store.config.sorteodraws || {})).some((k) => k.includes('2026-11')), 'nada de noviembre');
  assert.ok(store.config.sorteoactivated.mensual && !store.config.sorteoactivated.gran);
  // B3: el lock del motor queda "descansando": la pasada automática de otra instancia no corre; "Recalcular" sí
  assert.strictEqual((await ctx._sorteoTick()).busy, true, 'B3: pasada automática dentro de los 50 min');
  r = await call('PUT /api/admin/sorteos', { body: { config: { gran: { comingSoon: false } } } }); assert.ok(r.out.success && !r.out.config.gran.comingSoon);
  console.log('✔ recalc apagado/403 · config ilegible ⇒ 503 · hora 0–23 · activación: nov y PRÓXIMAMENTE afuera · lock que descansa');
  // --- inscripción (antes del motor): item 4 celular VERIFICADO
  users[0].phone = '+54 9 11 5555-0000'; r = await call('POST /api/sorteos/:key/join', { params: { key: 'mensual' } }); assert.strictEqual(r.status, 400); assert.ok(/celular/.test(r.out.error), r.out.error);
  users[0].phoneVerified = true; r = await call('POST /api/sorteos/:key/join', { params: { key: 'mensual' } }); assert.ok(r.out.success, JSON.stringify(r.out));
  r = await call('POST /api/sorteos/:key/join', { params: { key: 'gran' } }); assert.ok(r.out.success, JSON.stringify(r.out));
  console.log('✔ join: 400 sin celular verificado · ok mensual y gran');
  // --- motor
  await call('POST /api/admin/sorteos/recalc'); const diag = store.config.sorteodiag; if (!diag || diag.lastError) throw new Error('tick: ' + JSON.stringify(diag));
  const sc = (u, k, pk) => store.scores.find((s) => s.userId === u && s.key === k && (!pk || s.periodKey === pk));
  const lalo = sc('u1', 'mensual'); const juan = sc('u2', 'mensual'); const cfg = R.normalize({ enabled: true });
  const exp = R.computePoints(cfg.mensual, { days: { '2026-12-10': { wag: 0, dep: 50000 }, '2026-12-11': { wag: 0, dep: 50000 }, '2026-12-12': { wag: 0, dep: 50000 }, '2026-12-15': { wag: 1200000, dep: 0 } }, depositTotal: 150000, bonusGranted: 50000, deposits: 4 });
  assert.strictEqual(lalo.points, exp.points); assert.strictEqual(lalo.basePts, 225); assert.strictEqual(lalo.weekPts, 50); assert.strictEqual(lalo.tickets, exp.tickets.total); assert.strictEqual(lalo.ticketsPlay, 4); assert.strictEqual(lalo.ticketsDays, 3);
  assert.ok(lalo.joined && !juan.joined, 'anotado');
  const tm = () => store.tickets.filter((t) => t.key === 'mensual' && t.periodKey === '2026-12'); const nTm = tm().length;
  assert.strictEqual(nTm, lalo.tickets + juan.tickets); assert.deepStrictEqual(tm().map((t) => t.n).sort((x, y) => x - y), tm().map((_, i) => i + 1), 'numeración correlativa');
  assert.deepStrictEqual(tm().filter((t) => t.userId === 'u1').map((t) => t.seq).sort((x, y) => x - y), Array.from({ length: lalo.tickets }, (_, i) => i + 1), 'seq del cliente 1..N');
  const gran = sc('u1', 'gran'); assert.ok(gran.missionPts === 0 && gran.ticketsMilestones === 1);
  console.log('✔ tick:', lalo.points, 'pts /', lalo.tickets, 'tickets · juan', juan.points, '/', juan.tickets, '· total mensual', nTm);
  // item 1: emisión idempotente — aunque se pierdan los puntajes (corte antes de guardarlos) no se duplican tickets; repetir la emisión choca
  const nAll = store.tickets.length; store.scores = []; await call('POST /api/admin/sorteos/recalc'); assert.strictEqual(store.tickets.length, nAll, 'sin puntajes guardados no se re-emite'); assert.strictEqual(sc('u1', 'mensual').tickets, lalo.tickets);
  await assert.rejects(ctx._sorteoIssueTickets('mensual', '2026-12', 'u1', 'lalodj', ['juego'], new Date(), 1), /E11000/, 'misma seq ⇒ índice único');
  await call('POST /api/admin/sorteos/recalc'); assert.strictEqual(tm().length, nTm, 'después del choque la próxima pasada no suma de más');
  // lock con dueño: otro no lo suelta
  const own = await ctx._sorteoLock('x', 60000); assert.ok(own); assert.strictEqual(await ctx._sorteoLock('x', 60000), null); await ctx._sorteoUnlock('x', 'otro'); assert.strictEqual(await ctx._sorteoLock('x', 60000), null); await ctx._sorteoUnlock('x', own); assert.ok(await ctx._sorteoLock('x', 60000));
  // M2: el 2°/3° se buscan ENTRE los anotados (antes: top 30 por puntos y después el filtro ⇒ podían quedar vacíos)
  for (let k = 0; k < 40; k++) store.scores.push({ key: 'mensual', periodKey: 'm2test', userId: 'x' + k, username: 'nojoin' + k, points: 10000 - k, wagered: 1, deposits: 3 });
  for (const [id, pts] of [['u1', 50], ['u2', 40], ['u3', 30]]) store.scores.push({ key: 'mensual', periodKey: 'm2test', userId: id, username: id, points: pts, wagered: 1, deposits: 1 });
  store.entries.push({ key: 'mensual', userId: 'u3', joinedAt: new Date('2026-12-01T00:00:00Z') });
  const rt = await ctx._sorteoRankTop('mensual', 'm2test', new Date('2027-01-01T00:00:00Z')); assert.deepStrictEqual(rt.map((x) => x.userId).join(), 'u1,u3', 'M2: ' + JSON.stringify(rt));
  store.scores = store.scores.filter((x) => x.periodKey !== 'm2test'); store.entries = store.entries.filter((e) => !(e.userId === 'u3' && e.key === 'mensual'));
  console.log('✔ tickets idempotentes (puntajes perdidos, seq duplicada) · lock con dueño · M2 ranking entre anotados');
  // --- quincenal del Gran Sorteo (15/12): huella sola al empezar el día; la semilla no antes de 12 h ni antes de las 20 h; panel sin semilla
  const midK = 'gran:2026-12-01_2027-01-31:mid:2026-12-15'; let mid = store.config.sorteodraws[midK]; assert.ok(mid && mid.seedHash && !mid.revealedAt && mid.count === store.tickets.filter((t) => t.key === 'gran' && t.userId === 'u1').length, 'lista congelada = tickets de anotados (sin u2)');
  r = await call('GET /api/admin/sorteos'); assert.ok(r.out.sorteos.gran.midDraws[0].draw.seedHash && !('seed' in r.out.sorteos.gran.midDraws[0].draw), 'M1: el panel no ve la semilla antes de revelar');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'gran', step: 'reveal' }, body: { kind: 'mid', date: '2026-12-15', early: true } }); assert.strictEqual(r.status, 400); assert.ok(/12 h/.test(r.out.error), r.out.error);
  at('2026-12-15T23:30:00Z'); r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'gran', step: 'reveal' }, body: { kind: 'mid', date: '2026-12-15' } }); assert.strictEqual(r.status, 400, 'a las 20:30 todavía no pasaron 12 h');
  // B5: volver a publicar devuelve LO GUARDADO; si el acta no se pudo escribir, tira (nunca un `d` sin guardar)
  const cfgNow = R.normalize(store.config.sorteos); const pGran = R.periodOf(cfgNow.gran, new Date());
  assert.strictEqual((await ctx._sorteoDrawCommit(cfgNow, 'gran', pGran, 'mid', '2026-12-15', 'x')).seedHash, mid.seedHash);
  const realUpd0 = Config.collection.updateOne; Config.collection.updateOne = async (f, u, o) => (f.key === 'sorteodraws' && u.$set && Object.keys(u.$set).some((k) => k.includes('mid:2026-12-31')) ? { matchedCount: 0 } : realUpd0(f, u, o));
  await assert.rejects(ctx._sorteoDrawCommit(cfgNow, 'gran', pGran, 'mid', '2026-12-31', 'x'), /no se pudo guardar/); Config.collection.updateOne = realUpd0;
  // #271d-7: si el doc del registro se borró, se recrea y se reintenta una vez
  const bkDraws = store.config.sorteodraws; delete store.config.sorteodraws; assert.strictEqual(await ctx._sorteoDrawSaveIf('test:x', { a: 1 }, {}), true); assert.ok(store.config.sorteodraws['test:x']); store.config.sorteodraws = bkDraws;
  // B2: el monto del quincenal queda fijo al publicar la huella
  assert.strictEqual(mid.amount, 200000); store.config.sorteos.gran.midDraws.amount = 999;
  at('2026-12-16T04:00:00Z'); r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'gran', step: 'reveal' }, body: { kind: 'mid', date: '2026-12-15' } }); mid = r.out.draw; store.config.sorteos.gran.midDraws.amount = 200000;
  const midList = await ctx._sorteoFrozenGet(mid.frozenKey); assert.ok(store.config[mid.frozenKey].chunks === 1 && Array.isArray(store.config[mid.frozenKey + ':0'].items), 'B8: lista en partes'); assert.strictEqual(R.listHash(midList), mid.eligHash); const mi = R.drawIndex(mid.seed, midK, midList.length); assert.ok(mid.winner && mid.winner.n === midList[mi] && mid.winner.userId === 'u1' && mid.amount === 200000, 'M3 + B2: ganador = lista[índice], monto el de la huella');
  // M3: lista pública (números de ticket) con su huella
  r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'gran' }, query: { kind: 'mid', periodKey: '2026-12-01_2027-01-31', date: '2026-12-15' } }); assert.ok(r.out.items.length === midList.length && R.listHash(r.out.items) === r.out.eligHash && r.out.pages === 1, JSON.stringify(r.out).slice(0, 200));
  assert.ok(!Object.keys(store.config).some((k) => k.startsWith('srtlock_reveal')), 'lock de revelado borrado');
  console.log('✔ quincenal: huella sola · 400 antes de 12 h · revelado → ticket #' + mid.winner.n + ' (posición ' + mi + ' de ' + midList.length + ')');
  // --- 1° premio del mensual: sin "adelantar" (A1)
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { early: true } }); assert.strictEqual(r.status, 400); assert.ok(/no cerró/.test(r.out.error));
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'reveal' }, body: { early: true } }); assert.strictEqual(r.status, 400);
  // M6: fechas del Gran Sorteo con tickets emitidos
  r = await call('PUT /api/admin/sorteos', { body: { config: { gran: { end: '2027-02-28' } } } }); assert.strictEqual(r.status, 400); assert.ok(/tickets emitidos/.test(r.out.error), r.out.error);
  // --- A2: cierra diciembre. u2 se anota TARDE (1/1) y no entra a la lista ni al ranking de diciembre (M2)
  at('2027-01-01T12:00:00Z'); Object.assign(users[1], { phoneVerified: true, fcmToken: 't2', fcmTokenContext: 'standalone' });
  r = await call('POST /api/sorteos/:key/join', { params: { key: 'mensual' }, user: { userId: 'u2', username: 'juanperez22', role: 'user' } }); assert.ok(r.out.success, JSON.stringify(r.out));
  await call('POST /api/admin/sorteos/recalc');
  const dk = 'mensual:2026-12:main'; let dm = store.config.sorteodraws[dk];
  assert.ok(dm && dm.seedHash && !dm.revealedAt, 'A2: huella automática del mes que cerró');
  const decList = await ctx._sorteoFrozenGet(dm.frozenKey); assert.ok(dm.revealAt === R.periodOfKey(cfgNow.mensual, '2026-12').revealAt.toISOString(), 'B6: hora de revelado fija en el acta'); assert.ok(decList.length === store.tickets.filter((t) => t.key === 'mensual' && t.periodKey === '2026-12' && t.userId === 'u1').length && dm.total > decList.length, 'u2 anotado tarde: sus tickets no entran');
  assert.ok(dm.rankTop.length === 1 && dm.rankTop[0].userId === 'u1', 'M5: candidatos al 2°/3° congelados (sin u2): ' + JSON.stringify(dm.rankTop));
  assert.ok(sc('u2', 'mensual', '2026-12').joined === false, 'el puntaje de diciembre no lo marca anotado');
  assert.ok(store.config.sorteodiag.runs['mensual:prev'], 'el motor corrió el mes anterior');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { periodKey: '2026-12' } }); assert.ok(r.out.success && r.out.draw.seedHash === dm.seedHash && !('seed' in r.out.draw), 'A1: el panel opera sobre el mes cerrado, sin semilla');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { periodKey: '2027-01' } }); assert.strictEqual(r.status, 400, 'enero no cerró');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { periodKey: '2026-11' } }); assert.strictEqual(r.status, 400, 'B4: noviembre cerró antes de activar');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { periodKey: '2026-10' } }); assert.strictEqual(r.status, 400, 'B8: antes del mes de inicio');
  // B8: si no se puede leer el registro de sorteos, la pasada se saltea (no re-puntúa)
  const snapA = JSON.stringify(store.scores); cfgReadFails = true; await call('POST /api/admin/sorteos/recalc'); cfgReadFails = false; assert.strictEqual(JSON.stringify(store.scores), snapA); assert.ok(store.config.sorteodiag.lastError);
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'reveal' }, body: { periodKey: '2026-12' } }); assert.strictEqual(r.status, 400); assert.ok(/se revela/.test(r.out.error), r.out.error);
  r = await call('GET /api/admin/sorteos'); assert.ok(r.out.sorteos.mensual.period.prevKey === '2026-12' && r.out.sorteos.mensual.prevMainDraw && !('seed' in r.out.sorteos.mensual.prevMainDraw));
  // semilla automática 48 h después de la publicación
  at('2027-01-03T16:00:00Z'); await call('POST /api/admin/sorteos/recalc'); dm = store.config.sorteodraws[dk];
  assert.ok(dm.revealedAt && dm.winner && dm.winner.n === decList[R.drawIndex(dm.seed, dk, decList.length)] && Array.isArray(dm.rank), 'revelado automático uniforme');
  assert.ok(store.pushes.some((p) => p.names[0] === 'lalodj' && /GANASTE/.test(p.title)) && store.notes.some((t) => /GANÓ/.test(t)));
  r = await call('GET /api/sorteos'); const ms = r.out.sorteos.find((s) => s.key === 'mensual'); assert.ok(ms.draws.prevMain && ms.draws.prevMain.seed && ms.draws.prevMain.winner.me, 'la app ve el sorteo del mes pasado');
  console.log('✔ A2: diciembre puntuado, huella a +6 h, semilla a +48 h, ganador #' + dm.winner.n + ' · anotado tarde afuera · 2°/3° congelados');
  // --- M2: después del cierre del Gran Sorteo no se anota nadie
  at('2027-02-02T12:00:00Z'); r = await call('POST /api/sorteos/:key/join', { params: { key: 'gran' }, user: { userId: 'u2', username: 'juanperez22', role: 'user' } }); assert.strictEqual(r.status, 400); assert.ok(/cerró/.test(r.out.error), r.out.error);
  at('2027-01-03T16:00:00Z');
  // --- M4: SORTEO EXTRA con huella, sin repetir
  Object.assign(store.config.sorteos.mensual.extra, { minDeposits: 1, winners: 1, amount: 50000 });
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2027-01' } }); assert.strictEqual(r.status, 400, 'enero no cerró');
  // #271d-4: huella del EXTRA publicada con un método viejo ⇒ se puede DESCARTAR (sin revelar ni pagar) y volver a publicar
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'discard' } }); assert.strictEqual(r.status, 404);
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'commit' } }); assert.ok(r.out.success);
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'discard' } }); assert.strictEqual(r.status, 400, 'método actual: no se descarta');
  store.config.sorteodraws['mensual:2026-12'].method = 'sha256-shuffle-v2: viejo';
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'discard' } }); assert.ok(r.out.discarded && !store.config.sorteodraws['mensual:2026-12'], JSON.stringify(r.out));
  store.bank.push({ fromKey: 'TITULAR X', matchedUserId: 'u2' }, { fromKey: 'TITULAR X', matchedUserId: 'u3' }); // B7: u2 multicuenta por banco
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'commit' } }); assert.ok(r.out.success && r.out.draw.seedHash && !('seed' in r.out.draw) && r.out.draw.count === 1, JSON.stringify(r.out));
  assert.ok(r.out.draw.excludedCount === 1 && r.out.draw.excluded[0].userId === 'u2' && r.out.draw.excluded[0].why === 'multicuenta por banco', 'B7: excluidos en el acta'); store.bank = [];
  // M3: la app ve la huella, la cantidad y la huella de la lista del EXTRA desde que se publica; "ver lista" sin userId ni usuario
  r = await call('GET /api/sorteos'); const xd = r.out.sorteos.find((x) => x.key === 'mensual').extraDraw; assert.ok(xd && xd.seedHash && xd.count === 1 && xd.eligHash && !xd.seed && !xd.revealedAt, JSON.stringify(xd));
  r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'mensual' }, query: { kind: 'extra', periodKey: '2026-12' }, user: { userId: 'u3', username: 'nuevito', role: 'user' } });
  assert.ok(r.out.items.length === 1 && R.listHash(r.out.items.map((x) => x.id)) === r.out.eligHash && !JSON.stringify(r.out.items).includes('u1') && !JSON.stringify(r.out.items).includes('lalodj') && !('u' in r.out.items[0]), JSON.stringify(r.out.items));
  r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'mensual' }, query: { kind: 'extra', periodKey: '2026-12' } }); assert.ok(r.out.items[0].me === true && r.out.items[0].name === 'lalodj');
  assert.notStrictEqual(r.out.items[0].id, R.idHash('u1'), '#271d-10: id con sal (no sale de un userId conocido)');
  r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'mensual' }, query: { kind: 'extra', periodKey: '2026-12', page: '3' } }); assert.strictEqual(r.status, 404, '#271d-6: página fuera de rango');
  store.config.sorteos.mensual.enabled = false; r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'mensual' }, query: { kind: 'extra', periodKey: '2026-12' } }); assert.strictEqual(r.status, 404, '#271d-6: sorteo apagado'); store.config.sorteos.mensual.enabled = true;
  store.config.sorteos.enabled = false; r = await call('GET /api/sorteos/:key/frozen', { params: { key: 'mensual' }, query: { kind: 'extra', periodKey: '2026-12' } }); assert.strictEqual(r.status, 404, '#271d-6: sorteos no visibles'); store.config.sorteos.enabled = true;
  assert.ok(!store.pushes.some((p) => /Saliste sorteado/.test(p.title)), 'la huella no avisa a nadie');
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'commit', redo: true } }); assert.strictEqual(r.status, 400, 'no se repite');
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'reveal' } }); assert.strictEqual(r.status, 400, 'semilla < 12 h');
  r = await call('POST /api/admin/sorteos/:key/pay', { params: { key: 'mensual' }, body: { kind: 'extra', periodKey: '2026-12', userId: 'u1' } }); assert.strictEqual(r.status, 404, 'sin revelar no se paga');
  at('2027-01-04T05:00:00Z'); const mOk = store.config.sorteodraws['mensual:2026-12'].method; store.config.sorteodraws['mensual:2026-12'].method = 'viejo';
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'reveal' } }); assert.ok(r.status === 409 && r.out.code === 'OLD_METHOD', '#271d-4: 409 claro'); store.config.sorteodraws['mensual:2026-12'].method = mOk;
  r = await call('POST /api/admin/sorteos/:key/draw-extra', { params: { key: 'mensual' }, body: { periodKey: '2026-12', step: 'reveal' } }); assert.ok(r.out.success && r.out.draw.winners.length === 1, JSON.stringify(r.out));
  const w = r.out.draw.winners[0]; const ek = 'mensual:2026-12';
  // M1: los ganadores salen de sha256(semilla|sorteo|shuffle), no de sha256(semilla) (= la huella pública)
  const exList = await ctx._sorteoFrozenGet(r.out.draw.frozenKey); assert.deepStrictEqual(r.out.draw.winners.map((x) => x.userId), R.extraShuffle(exList, r.out.draw.seed, ek).slice(0, r.out.draw.nWinners).map((x) => x[0])); assert.strictEqual(r.out.draw.method, R.EXTRA_METHOD);
  console.log('✔ M4: SORTEO EXTRA huella → (12 h) → ganadores · sin repetir · no se paga sin revelar');
  // --- PAGO con reference fija
  const payReq = { params: { key: 'mensual' }, body: { kind: 'extra', periodKey: '2026-12', userId: w.userId } };
  r = await call('POST /api/admin/sorteos/:key/pay', { params: { key: 'mensual' }, body: { kind: 'extra', periodKey: '2026-12', userId: 'nadie' } }); assert.strictEqual(r.status, 400);
  girox.creditFail = 1; r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.strictEqual(r.status, 502); const ref = r.out.ref; assert.ok(/^vip-srt-mensual-2026-12-x-/.test(ref)); assert.ok(store.config.sorteodraws[ek].payErr[w.userId]); assert.strictEqual(store.credits.length, 0);
  // B1: se acredita pero la Transaction falla ⇒ 502, sin marcar pagado; el reintento (misma reference ⇒ duplicate) la registra y marca
  txFail = 1; r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.strictEqual(r.status, 502); assert.ok(!store.config.sorteodraws[ek].paid && store.txs.length === 0 && store.credits.length === 1, 'B1');
  assert.ok(store.config.sorteodraws[ek].credited[w.userId] && store.config.sorteodraws[ek].credited[w.userId].amount === 50000, '#271d-1: "acreditado" anotado antes de la Transaction');
  assert.ok(girox.lastOpts.ignoreGlobalRollover === true && girox.lastOpts.rolloverX === 0, '#271d-11: rollover propio, el global no lo pisa');
  const callsB = girox.calls; const msgsB = store.msgs.length;
  r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.ok(r.out.success && !r.out.alreadyPaid && r.out.paid.duplicate === true, JSON.stringify(r.out));
  assert.strictEqual(girox.calls, callsB, '#271d-1: el reintento NO vuelve a llamar a creditGift');
  assert.ok(store.msgs.length === msgsB + 1 && /Te acreditamos/.test(store.msgs[store.msgs.length - 1].content) && !/ROLLOVER/.test(store.msgs[store.msgs.length - 1].content), '#271d-2: avisa quien marca pagado (aunque sea duplicate); sin rollover ⇒ sin nota');
  assert.strictEqual(store.txs[0].id, 'srt-' + ref, '#271d-3: id fijo');
  const fo = Transaction.findOne; Transaction.findOne = () => q(null); assert.strictEqual((await ctx._sorteoPrizeTx({ ref, user: { id: 'u1', username: 'lalodj' }, amount: 1, label: 'x', admin: {} })).id, 'srt-' + ref, '#271d-3: E11000 = ya existe'); Transaction.findOne = fo; assert.strictEqual(store.txs.length, 1);
  assert.ok(!Object.keys(store.config).some((k) => k.startsWith('srtlock_pay')), 'lock del pago borrado');
  assert.ok(store.credits.length === 1 && store.credits[0].ref === ref && store.credits[0].amount === 50000 && /^REGALO — Premio del/.test(store.credits[0].opts.description));
  assert.ok(!store.config.sorteodraws[ek].payErr[w.userId], 'falla limpiada'); assert.ok(store.txs.length === 1 && store.txs[0].metadata.source === 'sorteo_prize' && store.txs[0].metadata.sorteoRef === ref);
  r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.ok(r.out.alreadyPaid); assert.strictEqual(store.credits.length, 1);
  delete store.config.sorteodraws[ek].paid; r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.ok(r.out.success && r.out.paid.duplicate === true); assert.strictEqual(store.credits.length, 1); assert.strictEqual(store.txs.length, 1);
  store.txs = []; r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.ok(r.out.alreadyPaid && !r.out.txMissing && store.txs.length === 1, 'B1: ya pagado sin Transaction ⇒ se crea');
  // M4: la marca sólo se escribe si sigue siendo el ganador registrado
  delete store.config.sorteodraws[ek].paid; const saveW = store.config.sorteodraws[ek].winners;
  const realUpd = Config.collection.updateOne; Config.collection.updateOne = async (f, u, o) => { if (u.$set && Object.keys(u.$set).some((k) => k.includes('.paid.'))) store.config.sorteodraws[ek].winners = []; return realUpd(f, u, o); };
  r = await call('POST /api/admin/sorteos/:key/pay', payReq); Config.collection.updateOne = realUpd; assert.strictEqual(r.status, 409, 'cambió el registro ⇒ no marca'); assert.ok(!store.config.sorteodraws[ek].paid);
  store.config.sorteodraws[ek].winners = saveW;
  store.config.sorteos.payout = { rolloverX: 3 }; // #271d-11: con rollover propio el aviso lo dice
  if (mid.winner) { r = await call('POST /api/admin/sorteos/:key/pay', { params: { key: 'gran' }, body: { kind: 'mid', periodKey: '2026-12-01_2027-01-31', date: '2026-12-15', userId: mid.winner.userId } }); assert.ok(r.out.success && store.credits.length === 2 && store.credits[1].amount === 200000 && /-m2026-12-15-/.test(store.credits[1].ref) && r.out.paid.rolloverApplied === 3, JSON.stringify(r.out)); }
  assert.ok(/ROLLOVER x3/.test(store.msgs[store.msgs.length - 1].content), '#271d-11: nota del rollover real'); store.config.sorteos.payout = { rolloverX: 0 };
  r = await call('POST /api/admin/sorteos/:key/pay', { params: { key: 'mensual' }, body: payReq.body, user: DEP }); assert.strictEqual(r.status, 403);
  console.log('✔ pago: falla → reintento con la misma ref → 1 acreditación · doble click · marca perdida · sólo marca al ganador registrado · quincenal');
  // --- multicuenta por banco (item 4): no puede ganar
  store.bank.push({ fromKey: 'JUAN PEREZ', matchedUserId: 'u1' }, { fromKey: 'JUAN PEREZ', matchedUserId: 'u2' }, { fromKey: 'NUESTRA SA', matchedUserId: 'u1' }, { fromKey: 'NUESTRA SA', matchedUserId: 'u3' });
  assert.deepStrictEqual([...(await ctx._sorteoBadUsers(['u1', 'u3']))].sort(), ['u1'], 'mismo titular en dos cuentas ⇒ afuera; nuestro titular no cuenta'); store.bank = [];
  // --- explicación de Soporte + caché de la pantalla (item 6)
  r = await call('POST /api/admin/sorteos/explain', { body: { userId: 'u2' } }); assert.ok(r.out.success); const ex = store.msgs[store.msgs.length - 1]; assert.ok(ex.o.metadata.action === 'sorteos' && !/\{\w+\}|undefined|NaN/.test(ex.content));
  r = await call('GET /api/sorteos'); const top1 = r.out.sorteos.find((s) => s.key === 'mensual').top.length; store.scores.push({ key: 'mensual', periodKey: '2027-01', userId: 'zz', username: 'zzzz99', points: 99999, wagered: 1 });
  r = await call('GET /api/sorteos'); assert.strictEqual(r.out.sorteos.find((s) => s.key === 'mensual').top.length, top1, 'top cacheado'); store.scores.pop(); assert.strictEqual(r.out.brand, 'CARGAS 1GIROX'); assert.strictEqual(r.out.communityUrl, '/go/comunidad');
  // --- aviso semanal (lunes 4/1 12 h ART) como LOTE con tope: sólo a quien cargó y no se anotó (u3)
  at('2027-01-04T15:00:00Z'); const nr = await ctx._sorteoNudgeTick(false);
  assert.ok(nr && nr.candidates === 1 && store.batches.length === 1, JSON.stringify(nr)); const bb = store.batches[0].body;
  assert.ok(bb.usernames.join() === 'nuevito' && bb.giftType === 'none' && bb.dailyCap === 1 && bb.monthlyCap === 8 && bb.link === '/?open=sorteos' && bb.audienceType === 'list', JSON.stringify(bb));
  assert.strictEqual(await ctx._sorteoNudgeTick(false), null, 'misma franja: no repite'); assert.strictEqual(store.stories.length, 0);
  console.log('✔ multicuenta por banco · explicación · caché · aviso semanal como lote con tope');
  // --- batch caído ⇒ puntajes intactos; apagar de nuevo
  const snap = JSON.stringify(store.scores); girox.getPlayersStatsBatch = async () => ({ success: false, error: 'rate limit' }); await call('POST /api/admin/sorteos/recalc'); assert.strictEqual(JSON.stringify(store.scores), snap); assert.ok(store.config.sorteodiag.lastError);
  // #271d-5: reiniciar activación — botón (sólo admin general) y automático si el motor no corrió un período entero
  r = await call('POST /api/admin/sorteos/:key/reactivate', { params: { key: 'gran' }, user: DEP }); assert.strictEqual(r.status, 403);
  r = await call('POST /api/admin/sorteos/:key/reactivate', { params: { key: 'gran' } }); assert.ok(r.out.success && store.config.sorteoactivated.gran === new Date(fixed).toISOString() && /panel/.test(store.config.sorteoactivated.by.gran));
  store.config.sorteoactivated.lastOk.mensual = '2026-11-20T00:00:00.000Z'; delete store.config.srtlock_tick; await call('POST /api/admin/sorteos/recalc');
  assert.ok(store.config.sorteoactivated.mensual === new Date(fixed).toISOString() && /automático/.test(store.config.sorteoactivated.by.mensual), JSON.stringify(store.config.sorteoactivated));
  assert.ok(/antes de activar/.test(store.config.sorteodiag.runs['mensual:prev'].skipped), 'diciembre ya no se toca');
  r = await call('POST /api/admin/sorteos/:key/draw/:step', { params: { key: 'mensual', step: 'commit' }, body: { periodKey: '2026-12' } }); assert.strictEqual(r.status, 400, 'ni desde el panel');
  console.log('✔ #271d: reiniciar activación (botón 403/ok, automático tras un período sin correr)');
  flags.sorteos = false; r = await call('GET /api/sorteos'); assert.ok(r.out.off); r = await call('POST /api/admin/sorteos/:key/pay', payReq); assert.strictEqual(r.status, 404);
  console.log('✔ batch caído: puntajes intactos · apagar de nuevo: off');
  console.log('SERVER OK');
})().catch((e) => { console.error('❌', e.stack || e.message); process.exit(1); });
