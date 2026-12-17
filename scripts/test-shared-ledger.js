// #249 Registro compartido entre apps (réplica del #251 de AUTOREEMBOLSOSjygactivo). Corre el código REAL de server.js (el bloque,
// hgcashAutoCarga, el manejo del fallo, el consumo de la carga manual y la ruta de carga manual) y el servicio REAL, con DOS apps simuladas
// sobre una misma base común de mentira.
// Uso: node scripts/test-shared-ledger.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
let ok = 0, fail = 0;
const t = (n, c, extra) => { if (c) { ok++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } };
const cut = (a, b, inc) => { const i = srv.indexOf(a), j = srv.indexOf(b, i); if (i < 0 || j < 0) throw new Error('no encontré ' + a); return srv.slice(i, j) + (inc ? b : ''); };
const fnSrc = (head) => cut(head, '\n}\n', true);

// ── mini Mongo ──
const V = (x) => (x instanceof Date ? x.getTime() : x);
const get = (d, k) => k.split('.').reduce((o, p) => (o == null ? undefined : o[p]), d);
const hit = (d, q) => Object.keys(q || {}).every((k) => {
  if (k === '$or') return q.$or.some((s) => hit(d, s));
  const c = q[k], v = get(d, k);
  if (c === null) return v == null;
  if (typeof c !== 'object' || c instanceof Date) return V(v) === V(c);
  return Object.keys(c).every((o) => { const x = c[o];
    if (o === '$in') return x.some((y) => (y === null ? v == null : V(y) === V(v)) || (Array.isArray(v) && v.includes(y)));
    if (o === '$nin') return !x.some((y) => (y === null ? v == null : V(y) === V(v)));
    if (o === '$ne') return x === null ? v != null : V(v) !== V(x);
    if (o === '$exists') return (v !== undefined) === x;
    if (v == null) return false;
    if (o === '$gte') return V(v) >= V(x); if (o === '$gt') return V(v) > V(x); if (o === '$lte') return V(v) <= V(x); if (o === '$lt') return V(v) < V(x);
    throw new Error('operador ' + o); });
});
const setp = (d, k, v) => { const p = k.split('.'); let o = d; while (p.length > 1) { const a = p.shift(); o = o[a] = o[a] || {}; } o[p[0]] = v; };
const apply = (d, u, ins) => { for (const k in (u.$set || {})) setp(d, k, u.$set[k]); for (const k in (u.$unset || {})) delete d[k]; for (const k in (u.$inc || {})) d[k] = (d[k] || 0) + u.$inc[k]; if (ins) for (const k in (u.$setOnInsert || {})) setp(d, k, u.$setOnInsert[k]); };
const dupErr = () => Object.assign(new Error('E11000'), { code: 11000 });
const cursor = (get0) => { const s = { sort(o) { s.o = o; return s; }, limit(n) { s.n = n; return s; }, select() { return s; }, lean() { return s; }, toArray: () => Promise.resolve(s.run()),
  run() { let r = get0(); if (Array.isArray(r)) { if (s.o) { const [k, dir] = Object.entries(s.o)[0]; r = r.slice().sort((a, b) => dir * ((V(a[k]) || 0) - (V(b[k]) || 0))); } if (s.n) r = r.slice(0, s.n); return r.map((x) => ({ ...x })); } return r ? { ...r } : null; },
  then(a, b) { return Promise.resolve().then(() => s.run()).then(a, b); } }; return s; };
function coll(uniq, rows) {
  rows = rows || [];
  const upd = (q, u, o) => { const d = rows.find((r) => hit(r, q)); if (d) { apply(d, u); return { d, modifiedCount: 1, matchedCount: 1 }; }
    if (o && o.upsert) { if (q[uniq] != null && rows.some((r) => r[uniq] === q[uniq])) throw dupErr(); const n = {}; for (const k in q) if (typeof q[k] !== 'object') n[k] = q[k]; apply(n, u, true); rows.push(n); return { d: n, modifiedCount: 0, matchedCount: 0 }; } return { d: null, modifiedCount: 0, matchedCount: 0 }; };
  const c = { rows, find: (q) => cursor(() => rows.filter((r) => hit(r, q))), findOne: (q) => cursor(() => rows.find((r) => hit(r, q)) || null),
    insertOne: async (d) => { if (uniq && d[uniq] != null && rows.some((r) => r[uniq] === d[uniq])) throw dupErr(); rows.push({ ...d }); return {}; }, create: async (d) => { await c.insertOne(d); return d; },
    updateOne: async (q, u, o) => upd(q, u, o), findOneAndUpdate: (q, u, o) => { const b = rows.find((r) => hit(r, q)), prev = b && { ...b }; const r = upd(q, u, o); const out = o && o.new === false ? prev : (r.d && { ...r.d }); const p = Promise.resolve(out || null); p.lean = () => p; return p; },
    deleteOne: async (q) => { const i = rows.findIndex((r) => hit(r, q)); if (i >= 0) rows.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    deleteMany: async (q) => { let n = 0; for (let i = rows.length - 1; i >= 0; i--) if (hit(rows[i], q)) { rows.splice(i, 1); n++; } return { deletedCount: n }; },
    countDocuments: async (q) => rows.filter((r) => hit(r, q)).length, bulkWrite: async (ops) => { for (const o of ops) upd(o.updateOne.filter, o.updateOne.update, { upsert: o.updateOne.upsert }); }, createIndex: async () => {} };
  return c;
}
let shared, sharedDown = false;
const freshShared = () => { const cs = {}; shared = { cs, collection: (n) => { if (sharedDown) throw new Error('mongodb+srv://u:CLAVE@x/y caída'); return cs[n] || (cs[n] = coll('_id')); } }; };

// ── una app: server.js de verdad con todo lo demás de mentira ──
const CODE = [
  fnSrc('function _normName(s) {'), fnSrc('function _amountsEqual(a, b) {'), cut('function _digits(s) {', '\n', true), cut('const BANK_IDENTITY_MIN_NAME', '\n', true), fnSrc('function _bankFromKey(fromName) {'),
  cut('// ===== #251 REGISTRO COMPARTIDO =====', '// ===== fin #251'), cut('const HGCASH_MAX_CHARGE_ATTEMPTS', '\n', true), fnSrc('async function hgcashHandleChargeFailure('),
  fnSrc('async function hgcashAutoCarga({'), fnSrc('async function _hgManualCandidate('), fnSrc('async function hgcashConsumeOnManualDeposit('),
].join('\n');
const DEP = cut("app.post('/api/admin/deposit'", "\n});\n", true);
const COELSA = 'XJ8G7V957G41YMXDNEMPYR';
const mk = (id, o) => Object.assign({ movementId: id, provider: 'hgcash', direction: 'Inbound', matchStatus: 'pending', status: 'done', amount: 5000, fromName: 'JUAN PEREZ', coelsaCode: COELSA, createdAt: new Date(Date.now() - 2 * 60000) }, o);
const COMP = { id: 'c1', userId: 'u1', username: 'juan1', amount: 5000, originHolder: 'Juan Perez', isComprobante: true, createdAt: new Date(), bankMatchStatus: 'none' };
const OK = { success: true, data: {} }, RECHAZO = { success: false, error: 'fuera de rango', code: 'bonus_out_of_range', httpStatus: 422 }, CORTE = { success: false, error: 'La plataforma está demorada', code: 'ECONNABORTED', httpStatus: null };
function mkApp(name, over) {
  delete require.cache[require.resolve('../src/services/sharedLedger')];
  const ledger = require('../src/services/sharedLedger'); ledger._reset(async () => { if (sharedDown) throw new Error('mongodb+srv://u:CLAVE@x/y caída'); return shared; });
  const W = { name, cfg: {}, flags: { sharedLedger: true }, notes: [], paid: [], refs: [], tg: [], routes: {}, ledger, bonus: { claimed: 0, reverted: 0 }, hg: { enabled: true, mode: 'auto' }, plat: async () => OK,
    mov: coll('movementId'), comp: coll('id'), tx: coll('id'), charge: coll('chargeKey'), user: coll('id', [{ id: 'u1', username: 'juan1', role: 'user' }, { id: 'u2', username: 'otro2', role: 'user' }]) };
  Object.assign(W, over);
  const stub = () => function () { return Promise.resolve(null); };
  const conf = { findOne: ({ key }) => { const run = () => { if (W.cfgDown) throw new Error('base caída'); const v = key === 'features' ? W.flags : (key === 'sharedledger' ? W.cfg.sharedLedger : undefined); if (v === undefined) return null; return { value: v }; }; const q = { select: () => q, lean: () => q, then: (a, b) => Promise.resolve().then(run).then(a, b) }; return q; } };
  const env = { process: { env: { BANK_SHARED_APP: name } }, console: { log() {}, error() {}, warn() {} }, Date, Math, Number, String, Object, Array, Set, Map, Promise, JSON, Error, isNaN, parseInt, parseFloat, RegExp, Boolean, undefined,
    sharedLedger: ledger, BankMovement: W.mov, Comprobante: W.comp, Transaction: W.tx, HgcashCharge: W.charge, User: W.user, Command: coll('name'), Message: coll('id'), Config: conf,
    featureFlags: { KEY: 'features', isOn: async (k) => !!W.flags[k] }, getConfig: async (k, d) => (k in W.cfg ? W.cfg[k] : d), onFeaturesChanged: (f) => { W.onFlags = f; }, setConfig: async (k, v) => { W.cfg[k] = v; return true; },
    _emitAdminOnlyChatNote: async (id, u, c) => { W.notes.push(c); }, logger: { info() {}, warn(m) { W.warn = (W.warn || []).concat(m); }, error(m) { W.warn = (W.warn || []).concat(m); } }, telegramAlert: { isEnabled: () => true, esc: (x) => x, send: async (m) => { W.tg.push(m); } },
    _projectLabel: () => 'proyecto', _emitHgcashUpdate() {}, _bankLabel: () => 'hgcash', getHgcashConfig: async () => W.hg, getFinproConfig: async () => ({ enabled: false }), getBankShown: async () => 'manual',
    girox: { depositToUser: async (u, a, d, ref, w) => { W.calls = (W.calls || 0) + 1; const r = await W.plat(u, a, ref, w); if (r && r.success) { if (W.refs.includes(ref)) return Object.assign({ duplicate: true }, r); W.refs.push(ref); W.paid.push([u, a]); } return r; }, getUserBalanceWithRetry: async () => ({ success: false }), claimPendingBonus: async () => ({ success: true }) },
    resolveAutoBonus: async () => { if (W.bonusThrow) throw new Error('base'); if (!W.withBonus) return { pct: 0, bonus: 0, claimed: false, revert: async () => {} }; W.bonus.claimed++; return { pct: 20, bonus: 1000, source: 'x', label: 'x', claimed: true, rule: '', revert: async () => { W.bonus.reverted++; } }; },
    getGiroxBonusMultiplier: async () => 0, _autoBonusNoteText: () => 'bono',
    uuidv4: () => 'tx' + Math.random(), setInterval() {}, io: { to: () => ({ emit() {} }) }, metaCapi: { track() {}, valueCategory: () => null }, fbAdsWebhook: { notify() {} }, resolveSysContent: () => null,
    _isGeneralAdminReq: (r) => r.user.role === 'admin', adminMiddleware: 0, authMiddleware: 0, depositorMiddleware: 0, _capMw: () => 0, _dniCbuLearnFromMovement: async () => {}, _dniCbuDepositAcct: async () => null,
    FireStreak: coll('id'), PromoBonus: coll('id'),
    app: { get: (p, ...h) => { W.routes['GET ' + p] = h[h.length - 1]; }, post: (p, ...h) => { W.routes['POST ' + p] = h[h.length - 1]; } } };
  const scope = new Proxy(env, { has: (o, k) => k !== 'arguments' && typeof k === 'string', get: (o, k) => (k === Symbol.unscopables ? undefined : (k in o ? o[k] : (o[k] = stub()))) });
  W.F = new Function('S', 'with (S) { ' + CODE + '\n' + DEP + '\nreturn { _sharedClaim, _sharedSyncTick, _sharedReceiptCheck, _sharedMode, _sharedSureNotIn, _sharedPeople, _sharedNameHash, _hgManualCandidate, hgcashAutoCarga }; }')(scope); W.env = env; // eslint-disable-line no-new-func
  W.call = async (route, body, role) => { const out = { code: 200 }; const res = { headersSent: false, status(c) { out.code = c; return res; }, json(j) { out.j = j; res.headersSent = true; return res; } }; await W.routes[route]({ body: body || {}, query: {}, params: {}, user: { role: role || 'admin', username: 'cajero', userId: 'a' } }, res); await wait(); return out; };
  // La carga automática de este repo necesita SIEMPRE el comprobante del cliente (no hay asignación a mano desde una bandeja).
  W.load = async (m, comp) => { if (!W.mov.rows.some((x) => x.movementId === m.movementId)) W.mov.rows.push({ ...m }); const c = comp || { ...COMP, id: 'c-' + m.movementId }; if (!W.comp.rows.some((x) => x.id === c.id)) W.comp.rows.push({ ...c }); await W.F.hgcashAutoCarga({ movement: { ...W.m(m.movementId) }, comprobante: { ...c }, mode: 'auto' }); return W.m(m.movementId); };
  W.m = (id) => W.mov.rows.find((x) => x.movementId === id);
  return W;
}
const pair = (mode) => { sharedDown = false; freshShared(); const a = mkApp('a.com'), b = mkApp('b.com'); if (mode) { a.cfg.sharedLedger = { mode }; b.cfg.sharedLedger = { mode }; } return [a, b]; };
const wait = () => new Promise((r) => setTimeout(r, 10));
const trs = () => ((shared.cs.transfers || {}).rows || []);

(async () => {
  process.env.BANK_SHARED_URI = 'mongodb+srv://u:CLAVE@x/y';
  let a, b, r;

  // ── compatibilidad con la FUENTE: las mismas transferencias dan las MISMAS claves y hashes que en AUTOREEMBOLSOSjygactivo ──
  // (GOLD = lo que dio el código de la fuente, HEAD 18dc8af; si esto cambia, las apps dejan de reconocerse entre sí)
  [a] = pair();
  const VEC = [
    { movementId: '0b8e1c52-aaaa-4bbb-8ccc-123456789abc', coelsaCode: ' xj8g7v957g41ymxdnempyr ', fromName: '  José  Pérez-Núñez ', fromCBU: '0170099-2200000067797-0', fromCUIT: '20-30111222-3' },
    { movementId: 'fp:987654', provider: 'finpro', coelsaCode: 'ABCDE1234567890FGHIJ12', fromName: 'MARÍA ÁÑEZ S.A.', fromCBU: '0000003100012345678901', fromCUIT: '30711122233' },
    { movementId: 'fp:coelsa:ABCDE1234567890FGHIJ12', provider: 'finpro', coelsaCode: null, fromName: 'ana li', fromCBU: '123', fromCUIT: '1' },
    { movementId: 'fp:auth:55', provider: 'finpro', coelsaCode: '123456789012345678901234', fromName: null }];
  const GOLD = [{"k":["c:XJ8G7V957G41YMXDNEMPYR","m:hgcash:0b8e1c52-aaaa-4bbb-8ccc-123456789abc"],"p":["1c55c7cc0862fc88ed1b3f4a4be88f8e655aeff046ad23d678684f6ad44f67ee","ab4f5ef89e11d880c26fbd597267d0ca0b81cf6e0a99256a9d110dd56e1d0ee0"],"n":"1c55c7cc0862fc88ed1b3f4a4be88f8e655aeff046ad23d678684f6ad44f67ee"},{"k":["c:ABCDE1234567890FGHIJ12","m:finpro:fp:987654"],"p":["8e08a918925c3c6da4eb45c07ff8ab04d47b913af78693caa5b3f1ddf0e6ff72","9fd66ab97a51196fca2cc948f35e3345c393a9f627185c5db97106259ce88a8b","c070ed306bf019d38837a2ea4cd0f9e6df0116829e9f3c2e23de323f58d7ad9d"],"n":"8e08a918925c3c6da4eb45c07ff8ab04d47b913af78693caa5b3f1ddf0e6ff72"},{"k":["m:finpro:fp:coelsa:ABCDE1234567890FGHIJ12"],"p":[],"n":null},{"k":["m:finpro:fp:auth:55"],"p":[],"n":null}];
  t('PROTOCOLO: claves y hashes de titular / CBU / CUIT iguales a los de la fuente', JSON.stringify(VEC.map((m) => ({ k: a.ledger.transferKeys(m), p: a.F._sharedPeople(m), n: a.F._sharedNameHash(m.fromName) }))) === JSON.stringify(GOLD), VEC.map((m) => [a.ledger.transferKeys(m), a.F._sharedPeople(m)]));
  t('PROTOCOLO: el id de hgcash y el de Finpro se guardan como en la fuente', /movementId: String\(p\.id\),/.test(srv) && /movementId: 'fp:' \+ key,/.test(srv) && /'coelsa:' \+ coelsa : \(n\.authorizationCode \? 'auth:'/.test(srv));

  // ── servicio ──
  [a, b] = pair('block'); const L = a.ledger;
  t('un "COELSA" numérico o corto no sirve de clave', L.normCoelsa('123456789012345678901234') === null && L.normCoelsa('ABC123') === null);
  r = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).ledger.claim(i % 2 ? 'a.com' : 'b.com', ['c:K'], {})));
  t('20 reclamos a la vez ⇒ una sola app', r.filter((x) => x.ok).length === 10 && r.filter((x) => x.taken).length === 10);
  await L.claim('a.com', ['c:Z'], {}); r = await b.ledger.claim('b.com', ['m:nuevo', 'c:Z'], {});
  t('si una clave es de otra app no queda ninguna tomada', r.taken && r.taken.app === 'a.com' && !trs().some((x) => x._id === 'm:nuevo'));
  await L.markCharged('a.com', ['c:Z'], {}); await L.release('a.com', ['c:Z'], 'x'); r = await L.forceRelease('c:Z');
  t('lo cargado no se suelta nunca', r.released === 0 && trs().some((x) => x._id === 'c:Z' && x.state === 'charged'));

  // ── carga automática en dos apps ──
  [a, b] = pair('block'); await Promise.all([a.load(mk('m1')), b.load(mk('m1'))]);
  t('FRENAR: la misma transferencia en dos apps a la vez ⇒ se paga UNA', a.paid.length + b.paid.length === 1, [a.paid, b.paid]);
  [a, b] = pair('block'); await a.load(mk('m1')); await a.F._sharedSyncTick(); b.withBonus = true; r = await b.load(mk('otro-id'));
  t('FRENAR: mismo COELSA con otro id ⇒ tampoco: duplicada, con la app', b.paid.length === 0 && r.matchStatus === 'duplicate' && r.sharedTakenBy === 'a.com' && b.comp.rows[0].bankMatchStatus === 'duplicate', r);
  t('FRENAR: ni se llama a la plataforma, deja nota, suelta su candado local y DEVUELVE el bono reservado', !b.calls && /YA SE CARGÓ.*a\.com \(@juan1\)/.test(b.notes.join()) && b.charge.rows.length === 0 && b.bonus.claimed === 1 && b.bonus.reverted === 1);
  [a, b] = pair(); await a.load(mk('m1')); await a.F._sharedSyncTick(); r = await b.load(mk('m1'));
  t('MODO AVISO (de fábrica): carga igual y avisa', r.matchStatus === 'auto_charged' && b.paid.length === 1 && /MODO AVISO/.test(b.notes.join()));
  await b.F._sharedSyncTick(); await b.F._sharedSyncTick();
  t('…y la carga doble se alerta UNA vez (chat + Telegram)', b.notes.filter((n) => /POSIBLE CARGA DOBLE/.test(n)).length === 1 && b.tg.length === 1 && b.m('m1').sharedSync === 'conflict');
  [a, b] = pair('block'); a.flags.sharedLedger = false; await a.load(mk('m1')); await a.F._sharedSyncTick(); await a.F._sharedReceiptCheck({ imageHash: 'h', userId: 'u1' }); await a.call('POST /api/admin/deposit', { userId: 'u1', amount: 700 });
  t('APAGADO (aunque el modo diga frenar): carga como siempre y no toca la base común', a.paid.length === 2 && !Object.keys(shared.cs).length && !('sharedSync' in a.m('m1')));
  [a] = pair('block'); a.flags = {}; t('sin la llave guardada = apagado', (await a.F._sharedMode()) === 'off');

  // ── modo leído en forma estricta ──
  [a] = pair('block'); await a.F._sharedMode(); a.cfgDown = true; t('si la base propia falla vale el último modo conocido', (await a.F._sharedMode()) === 'block');
  [a] = pair('block'); a.cfgDown = true; t('…y sin ninguna lectura previa, apagado', (await a.F._sharedMode()) === 'off');

  // ── sin base común ──
  [a] = pair('block'); sharedDown = true; r = await a.load(mk('m1'));
  t('FRENAR + base común caída: la automática va a revisión, con nota', a.paid.length === 0 && r.matchStatus === 'needs_review' && /no se pudo consultar/.test(r.chargeError) && /NO se cargó sola/.test(a.notes.join()) && a.charge.rows.length === 0, r);
  r = await a.call('POST /api/admin/deposit', { userId: 'u1', amount: 5000 });
  t('…y el cajero la carga a mano: sale con advertencia y consume la transferencia', a.paid.length === 1 && a.m('m1').matchStatus === 'manual_charged' && /SIN poder consultar/.test(a.notes.join()), [r, a.m('m1')]);
  t('la dirección de la base (con la clave) nunca sale en un log ni en el estado', !/CLAVE/.test(JSON.stringify(a.warn) + JSON.stringify(a.ledger.status()) + a.notes.join()), a.warn);
  [a] = pair(); sharedDown = true; r = await a.load(mk('m1')); t('MODO AVISO + base común caída: carga normal', a.paid.length === 1 && r.matchStatus === 'auto_charged');

  // ── resultado de la plataforma ──
  [a] = pair(); const N = a.F._sharedSureNotIn;
  t('rechazo claro = código de la API 4xx / validación; corte, 5xx, 429, saturación y 4xx sin código = duda', N(RECHAZO) && N({ code: 'player_not_found', httpStatus: 404 }) && N({ code: 'http_422', httpStatus: 422 }) && N({ code: 'invalid_amount' }) && N({ code: 'not_configured', httpStatus: null })
    && ![CORTE, { code: 'http_500', httpStatus: 500 }, { code: 'wallet_not_configured', httpStatus: 503 }, { code: 'rate_limited', httpStatus: 429 }, { code: 'rate_limited_local', httpStatus: null }, { code: 'http_403', httpStatus: 403 }, { code: 'unknown' }, OK, null].some(N));
  [a, b] = pair('block'); a.plat = async () => RECHAZO; r = await a.load(mk('m1'));
  t('la plataforma rechazó ⇒ se suelta y queda para reintentar como hoy', r.matchStatus === 'pending' && trs().length === 0 && a.charge.rows.length === 0);
  await b.load(mk('m1')); t('…y la otra app puede', b.paid.length === 1);
  [a, b] = pair('block'); a.plat = async () => CORTE; r = await a.load(mk('m1')); const b1 = await b.load(mk('m1'));
  t('sin respuesta clara ⇒ queda tomada: la otra NO carga (a revisión, no "duplicada")', r.matchStatus === 'pending' && b.paid.length === 0 && b1.matchStatus === 'needs_review' && /^tomada \(sin terminar\) en a\.com/.test(b1.chargeError), [r, b1]);
  a.plat = async () => OK; a.comp.rows.push({ ...COMP, id: 'c2' }); r = await a.load(mk('m1'), { ...COMP, id: 'c2' });
  t('…y el reintento de ESTA app sigue andando (misma reference)', a.paid.length === 1 && r.matchStatus === 'auto_charged' && a.refs[0] === 'vip-hg-' + COELSA);
  [a, b] = pair('block'); a.plat = async () => { throw new Error('corte'); }; await a.load(mk('m1')); await b.load(mk('m1')); t('excepción DESPUÉS de llamar a la plataforma ⇒ queda tomada', b.paid.length === 0 && b.m('m1').matchStatus === 'needs_review');
  [a, b] = pair('block'); a.bonusThrow = true; await a.load(mk('m1')); t('excepción ANTES de la plataforma ⇒ no queda nada tomado', !a.calls && trs().length === 0 && a.m('m1').matchStatus === 'pending');
  [a, b] = pair('block'); a.plat = async () => CORTE; await a.load(mk('m1')); trs().forEach((x) => { x.app = 'b.com'; x.state = 'charged'; }); a.comp.rows.push({ ...COMP, id: 'c2' }); r = await a.load(mk('m1'), { ...COMP, id: 'c2' });
  t('la cargó otra app pero acá hubo un intento en duda ⇒ revisión, no se cierra como duplicada', a.paid.length === 0 && r.matchStatus === 'needs_review' && r.sharedTakenBy === 'b.com' && /intento anterior/.test(r.chargeError), r);
  [a, b] = pair('block'); await a.ledger.claim('a.com', ['c:VIEJA', 'c:NUEVA'], {}); trs().find((x) => x._id === 'c:VIEJA').at = new Date(Date.now() - 3600000);
  t('salida de emergencia: solo un reclamo viejo sin cargar', (await b.ledger.forceRelease('c:VIEJA')).released === 1 && (await b.ledger.forceRelease('c:NUEVA')).released === 0);

  // ── sincronización ──
  [a, b] = pair('block'); await a.load(mk('m1')); await a.F._sharedSyncTick(); b.mov.rows.push(mk('m1'), mk('m9', { coelsaCode: 'AAAAAAAAAAAAAAAAAAAAA9', matchStatus: 'error', chargeAttempts: 3 }));
  await a.ledger.markCharged('a.com', ['m:hgcash:m9'], {}); await b.F._sharedSyncTick();
  t('lo pendiente que ya cargó otra app sale solo de pendientes', b.m('m1').matchStatus === 'duplicate' && /ya cargada en a\.com/.test(b.m('m1').chargeError));
  t('una transferencia con un intento fallido acá NO se cierra sola', b.m('m9').matchStatus === 'error' && b.m('m9').sharedTakenBy === 'a.com');
  t('la base común no guarda nombres en claro', !/JUAN PEREZ/i.test(JSON.stringify(trs().concat(shared.cs.people.rows))));
  [a, b] = pair('block'); a.mov.rows.push(mk('viejo', { matchStatus: 'manual_charged', matchedUsername: 'juan1', chargedAt: new Date() })); await a.F._sharedSyncTick(); await b.load(mk('viejo'));
  t('lo cargado A MANO acá (marcado por el consumo) también frena a la otra', b.paid.length === 0 && b.m('viejo').sharedTakenBy === 'a.com');
  [a, b] = pair('block'); await a.F._sharedReceiptCheck({ imageHash: 'h1', userId: 'u1', username: 'juan1' }); await b.F._sharedReceiptCheck({ imageHash: 'h1', userId: 'u2', username: 'otro2' });
  t('el mismo comprobante en otra app ⇒ aviso', /MISMO comprobante.*a\.com/.test(b.notes.join()));
  [a] = pair(); a.cfg.sharedledgerpeople = { done: true }; await a.onFlags({ changed: ['sharedLedger'], after: { sharedLedger: true } }); t('al prender se relee el historial', !a.cfg.sharedledgerpeople.done);

  // ── carga manual ──
  const D = 'POST /api/admin/deposit', mine = (o) => mk('m1', Object.assign({ matchStatus: 'error', matchedUserId: 'u1', matchedUsername: 'juan1' }, o));
  [a, b] = pair('block'); await a.load(mk('m1')); await a.F._sharedSyncTick(); b.comp.rows.push({ ...COMP, coelsaCode: COELSA }); b.withBonus = true;
  r = await b.call(D, { userId: 'u1', amount: 5000 }); t('manual sin transferencia: el COELSA del comprobante ya está en otra app ⇒ 409, se puede forzar, bono devuelto', r.code === 409 && r.j.code === 'SHARED_TAKEN' && r.j.canForce === true && b.paid.length === 0 && !b.calls && b.bonus.reverted === 1, r);
  r = await b.call(D, { userId: 'u1', amount: 5000, sharedForce: true }); t('…forzada ⇒ carga', b.paid.length === 1 && r.code === 200, r);
  [a, b] = pair('block'); await a.load(mk('m1')); await a.F._sharedSyncTick(); b.mov.rows.push(mine());
  r = await b.call(D, { userId: 'u1', amount: 5000 }); t('manual con la transferencia de ese cliente ya cargada en otra app ⇒ 409 y queda como duplicada', r.code === 409 && b.paid.length === 0 && b.m('m1').matchStatus === 'duplicate' && b.m('m1').sharedTakenBy === 'a.com', r);
  r = await b.call(D, { userId: 'u1', amount: 5000, sharedForce: true }); t('…forzada ⇒ carga y NO consume la transferencia ajena', b.paid.length === 1 && b.m('m1').matchStatus === 'duplicate', [r, b.m('m1')]);
  [a, b] = pair('block'); await a.ledger.claim('a.com', ['c:' + COELSA], {}); b.mov.rows.push(mine()); r = await b.call(D, { userId: 'u1', amount: 5000 });
  t('…solo TOMADA por otra app ⇒ 409, sigue en su estado con el aviso (botón Soltar)', r.code === 409 && b.m('m1').matchStatus === 'error' && /^tomada \(sin terminar\)/.test(b.m('m1').chargeError));
  r = await b.call(D, { userId: 'u1', amount: 5000, sharedForce: true }); t('…forzada ⇒ carga y tampoco la consume', b.paid.length === 1 && b.m('m1').matchStatus === 'error', b.m('m1'));
  trs()[0].at = new Date(Date.now() - 3600000); r = await b.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' }); const r2 = await b.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' }, 'depositor');
  t('botón Soltar: solo admin general; la libera y limpia el aviso', r.j.released === 1 && r2.code === 403 && b.m('m1').chargeError === null);
  [a, b] = pair('block'); a.mov.rows.push(mine()); r = await a.call(D, { userId: 'u1', amount: 5000 }); const st0 = trs().map((x) => x.state).join(); await a.F._sharedSyncTick(); await b.load(mk('m1'));
  t('manual con transferencia ⇒ la reclama, la consume, y la otra app no la carga', a.m('m1').matchStatus === 'manual_charged' && st0 === 'claimed,claimed' && trs().every((x) => x.state === 'charged') && b.paid.length === 0, [r, st0]);
  [a] = pair('block'); sharedDown = true; a.mov.rows.push(mine()); r = await a.call(D, { userId: 'u1', amount: 5000 }); t('manual con la base caída ⇒ carga con advertencia', a.paid.length === 1 && /SIN poder consultar/.test(a.notes.join()), r);
  [a] = pair('block'); a.plat = async () => RECHAZO; a.mov.rows.push(mine()); r = await a.call(D, { userId: 'u1', amount: 5000 }); t('manual rechazada ⇒ se suelta', r.code === 400 && trs().length === 0 && a.m('m1').matchStatus === 'error');
  [a] = pair('block'); a.plat = async () => CORTE; a.mov.rows.push(mine()); r = await a.call(D, { userId: 'u1', amount: 5000 }); t('manual sin respuesta clara ⇒ queda tomada', r.code === 400 && trs().length === 2);
  [a] = pair('block'); a.plat = async () => { throw new Error('corte'); }; a.mov.rows.push(mine()); r = await a.call(D, { userId: 'u1', amount: 5000 }); t('manual con excepción en la plataforma ⇒ queda tomada', r.code === 500 && trs().length === 2);
  [a, b] = pair(); await a.load(mk('m1')); await a.F._sharedSyncTick(); b.mov.rows.push(mine()); r = await b.call(D, { userId: 'u1', amount: 5000 }); t('manual en MODO AVISO ⇒ carga y avisa', b.paid.length === 1 && /MODO AVISO/.test(b.notes.join()) && b.m('m1').matchStatus === 'manual_charged');
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP }); await a.call(D, { userId: 'u1', amount: 5000 }); await wait(); await b.load(mk('m1')); await wait();
  t('carga a mano SIN transferencia acá ⇒ la otra app recibe el aviso (no frena)', b.paid.length === 1 && /carga A MANO sin transferencia/.test(b.notes.join()), b.notes);

  // ── #249b (auditoría de la réplica): C1…C8 ──
  const two = () => [mine({ coelsaCode: 'A'.repeat(20) + '1', createdAt: new Date() }), mk('m2', { matchStatus: 'error', matchedUserId: 'u1', coelsaCode: 'A'.repeat(20) + '2', createdAt: new Date(Date.now() - 60000) })];
  const FORCE = { userId: 'u1', amount: 5000, sharedForce: true }, MAN = { userId: 'u1', amount: 5000 };
  [a, b] = pair('block'); await a.ledger.claim('a.com', a.ledger.transferKeys(two()[0]), {}); b.mov.rows.push(...two()); await b.call(D, FORCE);
  t('C1 forzada con otra igual LIBRE ⇒ usa la segunda y la reclama', b.paid.length === 1 && b.m('m1').matchStatus === 'error' && b.m('m2').matchStatus === 'manual_charged' && trs().filter((x) => x.app === 'b.com').length === 2, [b.mov.rows, trs()]);
  [a, b] = pair('block'); for (const m of two()) await a.ledger.markCharged('a.com', a.ledger.transferKeys(m), {}); b.mov.rows.push(...two()); await b.call(D, FORCE);
  t('C1 forzada con las DOS en otra app ⇒ no consume ninguna y deja nota de las dos', b.paid.length === 1 && ['m1', 'm2'].every((x) => b.m(x).matchStatus === 'duplicate') && b.notes.filter((n) => /YA SE CARGÓ/.test(n)).length === 2, b.mov.rows);
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP, coelsaCode: COELSA }); await a.call(D, MAN); await wait(); r = await b.load(mk('m1'));
  t('C2 a mano ANTES del aviso del banco ⇒ la otra app ya no la carga', a.paid.length === 1 && b.paid.length === 0 && r.matchStatus === 'duplicate', [a.notes, r]);
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP, coelsaCode: COELSA }); await a.call(D, FORCE); await wait(); t('C2 forzada ("es otra") ⇒ no anota la del comprobante', a.paid.length === 1 && !trs().length);
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP, coelsaCode: COELSA }, { ...COMP, id: 'c2', coelsaCode: COELSA }); await a.call(D, MAN); await wait(); t('C2 el MISMO comprobante dos veces cuenta como uno y se anota', a.paid.length === 1 && trs().length === 1 && trs()[0].state === 'charged', trs());
  [a, b] = pair('block'); await a.ledger.claim('a.com', ['c:' + COELSA], {}); trs()[0].at = new Date(0); a.mov.rows.push(mine({})); r = await a.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' }); t('"Soltar" no borra un reclamo de esta misma app', r.j.released === 0 && trs().length === 1, r);
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP, coelsaCode: COELSA }, { ...COMP, id: 'c2', coelsaCode: 'B' + COELSA.slice(1) }); await a.call(D, MAN); await wait(); t('C2 con dos comprobantes iguales no adivina', a.paid.length === 1 && !trs().length);
  [a, b] = pair('block'); a.comp.rows.push({ ...COMP, amount: null, coelsaCode: COELSA }); await a.call(D, MAN); await wait(); t('C2 comprobante sin monto leído ⇒ no anota', a.paid.length === 1 && !trs().length);
  [a, b] = pair('warn'); await b.ledger.markCharged('b.com', ['c:' + COELSA], { username: 'otro2' }); a.comp.rows.push({ ...COMP, coelsaCode: COELSA }); await a.call(D, MAN); await wait(); t('C2 si otra app ya la tenía ⇒ alerta de carga doble', a.paid.length === 1 && /POSIBLE CARGA DOBLE/.test(a.notes.join()) && a.tg.length === 1, a.notes);
  const shadow = (o) => mine(Object.assign({ matchStatus: 'shadow_matched', createdAt: new Date() }, o));
  [a, b] = pair('block'); a.mov.rows.push(shadow()); await a.call(D, MAN); r = await b.load(mk('m1')); t('C3 banco en sombra: la carga a mano la consume y la registra', a.m('m1').matchStatus === 'manual_charged' && b.paid.length === 0, a.mov.rows);
  [a, b] = pair('block'); a.mov.rows.push(shadow({ createdAt: new Date(Date.now() - 25 * 3600000) })); await a.call(D, MAN); t('C3 …de hace más de 24 h no', a.paid.length === 1 && a.m('m1').matchStatus === 'shadow_matched');
  [a, b] = pair('block'); a.flags.sharedLedger = false; a.mov.rows.push(shadow()); await a.call(D, MAN); t('C3 …con el registro apagado, como siempre (no la toca)', a.paid.length === 1 && a.m('m1').matchStatus === 'shadow_matched' && !Object.keys(shared.cs).length);
  [a, b] = pair('block'); for (let z = 0; z < 250; z++) a.mov.rows.push(mk('v' + z, { coelsaCode: null, matchStatus: 'auto_charged', chargedAt: new Date(Date.now() - 7200000) })); a.mov.rows.push(mk('nueva', { coelsaCode: null, matchStatus: 'auto_charged', chargedAt: new Date() })); await a.F._sharedSyncTick();
  t('C4 con atraso se anota primero lo más nuevo', a.m('nueva').sharedSync === 'ok');
  for (const [txt, ch] of [['la está pagando la automática', { matchStatus: 'claiming' }], ['la automática la intentó y quedó en duda', { chargeAttempts: 1 }]]) {
    [a, b] = pair('block'); a.mov.rows.push(mine()); a.plat = async () => { Object.assign(a.m('m1'), ch); return RECHAZO; }; await a.call(D, MAN); await b.load(mk('m1'));
    t('C5 a mano rechazada, pero ' + txt + ' ⇒ NO suelta el reclamo', trs().length === 2 && b.paid.length === 0, trs());
  }
  [a, b] = pair('block'); await a.ledger.markCharged('a.com', ['c:' + COELSA], { username: 'juan1' }); b.mov.rows.push(mine({ chargeAttempts: 2, chargeError: 'corte' })); await b.F._sharedSyncTick(); await b.F._sharedSyncTick();
  t('C6 el ciclo no cierra una con intento propio y avisa UNA vez', b.m('m1').matchStatus === 'error' && b.m('m1').sharedTakenBy === 'a.com' && b.notes.filter((n) => /POSIBLE CARGA DOBLE/.test(n)).length === 1, b.notes);
  r = await b.call(D, MAN); t('C6 carga a mano ⇒ 409, sigue abierta con la duda escrita', r.code === 409 && b.m('m1').matchStatus === 'error' && /ya cargada en a\.com.*verificar en la plataforma/.test(b.m('m1').chargeError), b.m('m1'));
  r = await b.call(D, FORCE); const c6 = await b.call(D, MAN);
  t('C6 forzada ⇒ se cierra conservando la duda, y la carga siguiente ya no choca', r.code === 200 && b.m('m1').matchStatus === 'duplicate' && /verificar en la plataforma/.test(b.m('m1').chargeError) && c6.code === 200 && b.paid.length === 2, [r, c6, b.m('m1')]);
  [a, b] = pair('block'); await a.ledger.markCharged('a.com', ['c:' + COELSA], {}); await b.load(mk('m1', { chargeAttempts: 1 })); t('C6 la automática sobre una así ⇒ revisión + nota de posible carga doble', b.paid.length === 0 && b.m('m1').matchStatus === 'needs_review' && /POSIBLE CARGA DOBLE/.test(b.notes.join()), b.notes);
  for (const p of [async () => CORTE, async () => { throw new Error('corte'); }]) {
    [a, b] = pair('block'); sharedDown = true; a.mov.rows.push(mine()); a.plat = p; await a.call(D, MAN); const c7 = a.m('m1').chargeError; sharedDown = false; b.ledger._reset(async () => shared); a.ledger._reset(async () => shared);
    await b.ledger.markCharged('b.com', ['c:' + COELSA], {}); await a.F._sharedSyncTick();
    t('C7 a mano dudosa con la base común caída ⇒ queda "SIN CONFIRMAR" y el ciclo la respeta', /^SIN CONFIRMAR: verificar en la plataforma/.test(c7) && a.m('m1').matchStatus === 'error' && a.m('m1').sharedTakenBy === 'b.com', a.m('m1'));
  }
  [a] = pair('block'); a.flags.sharedLedger = false; a.mov.rows.push(mine()); a.plat = async () => CORTE; await a.call(D, MAN); t('C7 …con el registro apagado no escribe nada', !('chargeError' in a.m('m1')));
  [a, b] = pair('block'); await a.ledger.claim('a.com', ['c:' + COELSA], {}); b.mov.rows.push(mine()); await b.call(D, MAN); trs().length = 0;
  r = await b.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' }); t('C8 Soltar sin reclamo ⇒ limpia el texto y lo dice', r.j.released === 0 && r.j.gone === true && b.m('m1').chargeError === null, r);
  await a.ledger.claim('a.com', ['c:' + COELSA], {}); await b.call(D, MAN); r = await b.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' }); t('C8 Soltar con un reclamo reciente ⇒ no toca nada', r.j.released === 0 && r.j.gone === false && /^tomada/.test(b.m('m1').chargeError), r);
  trs().length = 0; await b.call(D, MAN); t('C8 una carga a mano correcta limpia "tomada (sin terminar)…"', b.m('m1').matchStatus === 'manual_charged' && b.m('m1').chargeError === null, b.m('m1'));
  [a, b] = pair('block'); await a.ledger.claim('a.com', ['c:' + COELSA], {}); b.mov.rows.push(mine({ chargeError: 'SIN CONFIRMAR: verificar en la plataforma' })); await b.call(D, MAN); const c8 = b.m('m1').chargeError; trs().length = 0; await b.call('POST /api/admin/shared-ledger/release', { movementId: 'm1' });
  t('C8 …pero la duda propia no se borra', /^tomada.*verificar en la plataforma/.test(c8) && /^SIN CONFIRMAR/.test(b.m('m1').chargeError), [c8, b.m('m1')]);

  // ── candidato de la carga manual (mismo criterio de siempre) ──
  [a] = pair(); a.mov.rows.push(mk('x1', { matchedUserId: 'u1', createdAt: new Date(1) }), mk('x2', { matchedUserId: 'u1', createdAt: new Date(2) }), mk('x3', { matchedUserId: 'u1', amount: 10, createdAt: new Date(3) }), mk('x4', { matchedUserId: 'u2', createdAt: new Date(4) }), mk('x5', { matchedUserId: 'u1', matchStatus: 'auto_charged', createdAt: new Date(5) }));
  const C = async (...z) => ((await a.F._hgManualCandidate(...z)) || {}).movementId;
  t('candidato: el último de ese cliente con ese monto y sin cargar; excluir / preferir', await C('u1', 5000) === 'x2' && await C('u1', 5000, ['x2']) === 'x1' && await C('u1', 5000, null, 'x1') === 'x1' && await C('u1', 5000, null, 'x4') === undefined && await C('u1', 1) === undefined);
  a.hg = { enabled: false }; t('candidato: con los dos bancos apagados, ninguno', await C('u1', 5000) === undefined);

  // ── rutas y llave ──
  [a] = pair(); r = await a.call('POST /api/admin/shared-ledger', { mode: 'block' }, 'depositor'); const r3 = await a.call('GET /api/admin/shared-ledger', {}, 'cajero');
  t('rutas: solo el admin general', r.code === 403 && r3.code === 403 && (await a.call('POST /api/admin/shared-ledger/remove-app', { app: 'x' }, 'comunidad')).code === 403);
  r = await a.call('POST /api/admin/shared-ledger', { mode: 'block' }); const g = await a.call('GET /api/admin/shared-ledger'); t('prender "frenar" con conexión', r.code === 200 && a.cfg.sharedLedger.mode === 'block' && g.j.app === 'a.com' && g.j.connected === true && !/CLAVE/.test(JSON.stringify(g.j)));
  [a] = pair(); sharedDown = true; r = await a.call('POST /api/admin/shared-ledger', { mode: 'block' }); t('…sin conexión con la base común no se puede', r.code === 400 && !a.cfg.sharedLedger && !/CLAVE/.test(JSON.stringify(r.j)));
  a.flags.sharedLedger = false; t('tarjeta con la llave apagada ⇒ 404', (await a.call('GET /api/admin/shared-ledger')).code === 404);
  const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8'), ff = rd('src/services/featureFlags.js'), adm = rd('public/adminprivado2026/admin.js'), html = rd('public/adminprivado2026/index.html');
  t('llave apagada de fábrica, con texto y en la lista de BANCOS', /\n  sharedLedger: false/.test(ff) && /\n  sharedLedger: '/.test(ff) && /BANK_KEYS = Object\.freeze\(\['dniCbu', 'sharedLedger'\]\)/.test(ff) && /_BANK_FEATURE_KEYS = \['dniCbu', 'sharedLedger'\]/.test(adm));
  const ci = html.indexOf('id="sharedLedgerForm"'); t('la tarjeta vive en 🏛️ Bancos — Configuración y sus rutas cuelgan de esa sección', html.slice(html.lastIndexOf('<section id="', ci)).startsWith('<section id="banksConfigSection"') && /banksConfig: \[[\s\S]*?\['\/api\/admin\/shared-ledger', 'write'\]\],/.test(srv));
  t('la dirección de la base no está escrita en el código', !/mongodb(\+srv)?:\/\/[^\\(]/.test(cut('// ===== #251 REGISTRO COMPARTIDO =====', '// ===== fin #251') + rd('src/services/sharedLedger.js')));

  { // 👥 lista de quiénes repiten comprobante (solo lectura)
    const [x, y] = pair('block'), hoy = (u, i, c) => ({ imageHash: i, userId: u, username: u, amount: c }), rep = async (z) => { const q = await z.call('GET /api/admin/shared-ledger/repeats'); return q.j || q.body || q.json; };
    let l = await rep(x); t('lista de repetidos: vacía si no hay', l && l.total === 0, l);
    await x.F._sharedReceiptCheck(hoy('ana', 'r1', 1000)); await x.F._sharedReceiptCheck(hoy('leo', 'r3', 50)); await y.F._sharedReceiptCheck(hoy('anab', 'r1', 1000)); await x.F._sharedReceiptCheck(hoy('ana', 'r2', 500)); await y.F._sharedReceiptCheck(hoy('anab', 'r2', 500)); await y.F._sharedReceiptCheck(hoy('otro', 'r9', 9));
    await new Promise((r) => setTimeout(r, 20)); l = await rep(y); const g = l.people[0];
    t('lista de repetidos: una persona, 2 cuentas, 2 veces, $1.500; quien no repitió no aparece', l.total === 1 && g.accounts.length === 2 && g.times === 2 && g.amount === 1500 && g.cases.every((c) => c.first.username === 'ana' && c.then.username === 'anab'), l);
    const [m, n] = pair('block'), cz8 = 'JMQKYZ9QGRLPG61VNV50P3', cc = (u) => ({ ...hoy(u, 'q' + u, 1000), coelsaCode: cz8, coelsaId: cz8 }), w20 = () => new Promise((r) => setTimeout(r, 20));
    await m.ledger.receipt('c.com', ['c:' + cz8], { username: 'ana' }); await Promise.all([m.F._sharedReceiptCheck(cc('anam')), m.F._sharedReceiptCheck(cc('anam'))]); await n.F._sharedReceiptCheck(cc('anan')); await w20(); l = await rep(m);
    t('lista de repetidos: el mismo comprobante en 3 apps y leído dos veces cuenta UNO, $1.000, 2 casos', l.total === 1 && l.people[0].accounts.length === 3 && l.people[0].times === 1 && l.people[0].amount === 1000 && l.people[0].cases.length === 2 && l.people[0].cases.every((c) => c.sent), l);
    for (const [via, total] of [['manual', 1], ['devolución', 0]]) { const [k, q] = pair('block'); await k.ledger.markCharged('a.com', ['c:' + cz8], { username: 'ana', via }); await q.F._sharedReceiptCheck(cc('otro')); await w20(); l = await rep(q);
      t(`lista de repetidos: allá solo está la transferencia (${via}) ⇒ ${total ? 'no dice que lo mandaron dos veces' : 'no aparece'}`, l.total === total && (!total || l.people[0].cases[0].sent === false), l); }
    x.flags ? (x.flags.sharedLedger = false) : (x.cfg.features.sharedLedger = false); t('lista de repetidos: apagado ⇒ 404', (await x.call('GET /api/admin/shared-ledger/repeats')).code === 404);
  }
  for (const [st, re] of [['charged', /YA SE CARGÓ en a\.com \(@ana\)/], ['claimed', /está tomada \(sin terminar\) en a\.com/]]) { // el comprobante llegó a la otra app ANTES de prender el registro: allá no quedó anotado, la transferencia sí
    const [x, y] = pair('block'), cz9 = 'D4RO172VPXOW8MKD2KJ3QE'; if (st === 'charged') await x.ledger.markCharged('a.com', ['c:' + cz9], { username: 'ana' }); else await x.ledger.claim('a.com', ['c:' + cz9], { username: 'ana' });
    await y.F._sharedReceiptCheck({ imageHash: 'zz', coelsaCode: cz9, userId: 'u2', username: 'otro2', amount: 7700 }); t(`comprobante de una transferencia que otra app tiene (${st}) ⇒ avisa al llegar`, y.notes.filter((n) => re.test(n)).length === 1 && y.notes.length === 1, y.notes); }
  console.log(`\n${ok} OK · ${fail} fallas`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
