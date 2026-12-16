/**
 * #240 Bono general de carga (réplica #267/#268/#270/#270b de BUFFALOGIROX) — test en frío (sin DB ni API).
 * Recorta de server.js la fecha de fin, el cálculo del bono, la lectura de la config y la decisión "va el mayor"
 * (_generalDepositBonusFor) y las corre con la plataforma simulada; además verifica que los candados sigan en el código.
 * Uso: node scripts/test-general-bonus.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
function cut(name) {
  let i = src.indexOf('\nasync function ' + name + '(');
  if (i < 0) i = src.indexOf('\nfunction ' + name + '(');
  if (i < 0) throw new Error('no encontré ' + name);
  i += 1;
  // salta la lista de parámetros (puede traer { … } por defecto) y busca la llave del cuerpo
  let p = 0, j = src.indexOf('(', i);
  for (; j < src.length; j++) { if (src[j] === '(') p++; else if (src[j] === ')') { p--; if (!p) break; } }
  let d = 0; const b = src.indexOf('{', j);
  for (let k = b; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } }
  throw new Error('sin cierre: ' + name);
}
const constLine = (name) => { const m = new RegExp('^const ' + name + ' = .*$', 'm').exec(src); if (!m) throw new Error('no encontré const ' + name); return m[0]; };

let ok = 0, bad = 0;
const t = (name, cond) => { if (cond) ok++; else { bad++; console.log('✗ ' + name); } };

// ── contexto simulado ────────────────────────────────────────────────────────
const sim = { cfg: null, platform: { bonus: { multipliers: [0, 2, 3, 5], fixed_min: 0, fixed_max: 0 } }, balance: { success: true, balance: 0 }, balanceDelayMs: 0, balanceCalls: 0 };
const ctx = {
  console, setTimeout, Promise, Date, Math, Number, String, Object, Array, JSON,
  logger: { info() {}, warn() {}, error() {} },
  getConfig: async () => sim.cfg,
  girox: {
    getPlatformConfig: async () => ({ success: true, config: sim.platform }),
    getUserBalance: async () => { sim.balanceCalls++; if (sim.balanceDelayMs) await new Promise((r) => setTimeout(r, sim.balanceDelayMs)); return sim.balance; }
  }
};
vm.createContext(ctx);
vm.runInContext([constLine('GENERAL_DEPOSIT_BONUS_DEFAULT'), constLine('GENERAL_BONUS_BALANCE_TIMEOUT_MS').replace(/= \d+/, '= 150'),
  cut('_generalBonusUntilMs'), cut('_generalBonusAmount'), cut('_generalBonusRuleText'), cut('getGeneralDepositBonusConfig'), cut('_generalDepositBonusFor'),
  'this._f = { until: _generalBonusUntilMs, amount: _generalBonusAmount, rule: _generalBonusRuleText, cfg: getGeneralDepositBonusConfig, decide: _generalDepositBonusFor };'].join('\n'), ctx);
const { until, amount: bonus, cfg: getCfg, decide } = ctx._f;

(async () => {
  // ── fecha de fin ──
  t('fin del día 30-nov en hora argentina', until('2026-11-30') === Date.UTC(2026, 11, 1, 3, 0, 0) - 1);
  t('el último minuto del día todavía vale', new Date('2026-12-01T02:59:00Z').getTime() < until('2026-11-30'));
  t('pasada la medianoche argentina ya no vale', new Date('2026-12-01T03:00:00Z').getTime() > until('2026-11-30'));
  t('31 de noviembre no existe', until('2026-11-31') === null);
  t('30 de febrero no existe', until('2026-02-30') === null);
  t('mes 13 no existe', until('2026-13-01') === null);
  t('texto roto', until('30/11/2026') === null && until('') === null && until(null) === null);
  t('31 de diciembre vale', until('2026-12-31') === Date.UTC(2027, 0, 1, 3, 0, 0) - 1);
  // ── monto ──
  t('20% sin tope', bonus(10000, { pct: 20, capArs: 0, excessPct: 0 }) === 2000);
  t('20% hasta 50.000 y 5% del resto', bonus(100000, { pct: 20, capArs: 50000, excessPct: 5 }) === 12500);
  t('con tope y resto en 0 el bono se frena en el tope', bonus(100000, { pct: 20, capArs: 50000, excessPct: 0 }) === 10000);
  t('carga menor al tope', bonus(1000, { pct: 20, capArs: 50000, excessPct: 5 }) === 200);
  t('carga 0 o inválida no da bono', bonus(0, { pct: 20, capArs: 0, excessPct: 0 }) === 0 && bonus('x', { pct: 20, capArs: 0, excessPct: 0 }) === 0);
  t('redondeo hacia abajo', bonus(333, { pct: 10, capArs: 0, excessPct: 0 }) === 33);

  // ── config ──
  const tomorrow = new Date(Date.now() + 86400000 - 3 * 3600000).toISOString().slice(0, 10);
  sim.cfg = null;
  let c = await getCfg();
  t('sin config: APAGADO', c.active === false && c.enabled === false);
  sim.cfg = { enabled: true, pct: 20, capArs: 0, excessPct: 0, untilDate: null };
  t('prendido SIN fecha de fin no está activo', (await getCfg()).active === false);
  sim.cfg = { enabled: true, pct: 20, capArs: 0, excessPct: 0, untilDate: '2020-01-31' };
  t('fecha vencida: se apaga solo', (await getCfg()).active === false);
  sim.cfg = { enabled: true, pct: 20, capArs: 0, excessPct: 0, untilDate: tomorrow, rolloverX: 99, maxBalanceArs: -5 };
  c = await getCfg();
  t('fecha futura: activo', c.active === true);
  t('rollover fuera de rango ⇒ el de siempre (null)', c.rolloverX === null);
  t('saldo máximo inválido ⇒ 0 (no se mira)', c.maxBalanceArs === 0);

  // ── decisión "va el mayor" ──
  const user = { username: 'pepe' };
  const base = { enabled: true, pct: 20, capArs: 0, excessPct: 0, untilDate: tomorrow, rolloverX: null, maxBalanceArs: 0 };
  sim.cfg = { ...base };
  let r = await decide(user, 10000, 0, 0);
  t('sin otro bono: va el general ($2.000)', r.win && r.win.bonus === 2000 && r.win.source === 'general_deposit_bonus' && r.win.general === true && r.win.mult === null);
  r = await decide(user, 10000, 1500, 0);
  t('general mayor que el automático reservado: va el general', r.win && r.win.bonus === 2000);
  r = await decide(user, 10000, 2000, 0);
  t('empate: queda el automático', !r.win && !r.agentWins);
  r = await decide(user, 10000, 5000, 0);
  t('automático mayor: queda el automático', !r.win && !r.agentWins);
  r = await decide(user, 10000, 0, 3000);
  t('bono del cajero MAYOR: no se pisa', !r.win && r.agentWins === true);
  r = await decide(user, 10000, 0, 2000);
  t('bono del cajero igual: va el general (mismo monto)', r.win && r.win.bonus === 2000);
  r = await decide(user, 10000, 0, 500);
  t('bono del cajero menor: lo sube el general', r.win && r.win.bonus === 2000);
  sim.cfg = { ...base, enabled: false };
  r = await decide(user, 10000, 0, 0);
  t('apagado: nada', !r.win && !r.agentWins);

  // límites de 1girox
  sim.cfg = { ...base };
  sim.platform = { bonus: { multipliers: [0, 2, 3, 5], fixed_min: 5000, fixed_max: 0 } };
  r = await decide(user, 10000, 0, 0);
  t('debajo del mínimo de la plataforma: sin general y con aviso', !r.win && /menor al mínimo/.test(r.notes.generalRangeNote || ''));
  r = await decide(user, 10000, 3000, 0);
  t('debajo del mínimo y con otro bono mayor: sin aviso', !r.win && !r.notes.generalRangeNote);
  sim.platform = { bonus: { multipliers: [0, 2, 3, 5], fixed_min: 0, fixed_max: 1500 } };
  r = await decide(user, 10000, 0, 0);
  t('arriba del máximo: se recorta al máximo y avisa', r.win && r.win.bonus === 1500 && /como máximo/.test(r.win.generalRangeNote || ''));
  r = await decide(user, 10000, 1500, 0);
  t('recortado empata con el automático: queda el automático, sin aviso de recorte', !r.win && !r.notes.generalRangeNote);
  sim.platform = { bonus: { multipliers: [0, 2, 3, 5], fixed_min: 0, fixed_max: 0 } };

  // rollover propio
  sim.cfg = { ...base, rolloverX: 3 };
  r = await decide(user, 10000, 0, 0);
  t('rollover propio permitido: viaja como mult', r.win && r.win.mult === 3);
  sim.cfg = { ...base, rolloverX: 7 };
  r = await decide(user, 10000, 0, 0);
  t('rollover propio NO permitido hoy: sale con el de siempre', r.win && r.win.mult === null);
  t('#240b rollover no confirmado: deja nota interna para el chat', r.win && /rollover DE SIEMPRE/.test(r.win.generalRolloverNote || ''));
  sim.cfg = { ...base, rolloverX: 3 };
  r = await decide(user, 10000, 0, 0);
  t('#240b rollover confirmado: sin nota', r.win && !r.win.generalRolloverNote);
  sim.cfg = { ...base };
  r = await decide(user, 10000, 0, 0);
  t('#240b sin rollover propio: sin nota', r.win && !r.win.generalRolloverNote);

  // saldo máximo
  sim.cfg = { ...base, maxBalanceArs: 500 };
  sim.balance = { success: true, balance: 800 }; sim.balanceCalls = 0;
  r = await decide(user, 10000, 0, 0);
  t('saldo ≥ tope: sin general y con aviso', !r.win && /tenía \$800/.test(r.notes.generalSkippedNote || ''));
  sim.balance = { success: true, balance: 100 };
  r = await decide(user, 10000, 0, 0);
  t('saldo menor al tope: va el general sin aviso', r.win && r.win.bonus === 2000 && !r.win.generalUncheckedNote);
  sim.balance = { success: false };
  r = await decide(user, 10000, 0, 0);
  t('saldo ilegible: va el general CON aviso', r.win && /SIN revisar el saldo/.test(r.win.generalUncheckedNote || ''));
  sim.balance = { success: true, balance: 100 }; sim.balanceDelayMs = 400;
  const t0 = Date.now();
  r = await decide(user, 10000, 0, 0);
  t('plataforma lenta: no espera más que el tope y va CON aviso', r.win && /SIN revisar/.test(r.win.generalUncheckedNote || '') && Date.now() - t0 < 380);
  sim.balanceDelayMs = 0; sim.balanceCalls = 0;
  r = await decide(user, 10000, 5000, 0);
  t('si el general no iba a ganar, no se lee el saldo', sim.balanceCalls === 0);
  r = await decide(user, 10000, 0, 9000);
  t('si gana el bono del cajero, no se lee el saldo', sim.balanceCalls === 0 && r.agentWins);

  // ── candados en el código ──
  const rab = cut('resolveAutoBonus');
  t('resolveAutoBonus compara contra el general y devuelve el reservado si pierde', /_generalDepositBonusFor\(user, amount, c\.claimed \? bonus : 0/.test(rab) && /if \(c\.claimed\) await c\.revert\(\);/.test(rab));
  t('el settle del reservado corre solo si NO ganó el general', rab.indexOf('if (c.settle) await c.settle(bonus);') > rab.indexOf('_generalDepositBonusFor('));
  const dep = src.slice(src.indexOf("app.post('/api/admin/deposit',"), src.indexOf('\n});\n', src.indexOf("app.post('/api/admin/deposit',")));
  t('carga manual: pasa el bono del cajero', /resolveAutoBonus\(user, parseFloat\(amount\), req\.user\.username \|\| 'agente', \{ agentBonus: _agentBonus \}\)/.test(dep));
  t('carga manual: rollover propio con ignoreGlobalRollover', /_genMult != null \? \{ ignoreGlobalRollover: true \}/.test(dep));
  t('carga manual: el general no gasta la promo ni el fueguito', /_effectiveBonus > 0 && !_auto\.general/.test(dep) && /bonusActuallyApplied && !_auto\.general/.test(dep));
  const hgI = src.indexOf('async function hgcashAutoCarga(');
  const hg = src.slice(hgI, src.indexOf('\nasync function ', hgI + 10));
  t('carga automática: rollover propio con ignoreGlobalRollover', /_genMult != null \? \{ ignoreGlobalRollover: true \}/.test(hg));
  t('carga automática: duplicado con el MISMO bono ⇒ camino normal', /_known != null && !result\.bonusFailed && Math\.abs\(_known - \(Number\(_auto\.bonus\) \|\| 0\)\) < 1/.test(hg));
  t('carga automática: duplicado dudoso ⇒ el informado (o $0), nunca uno fallido', /_hgBonusAmt = \(_known != null && !result\.bonusFailed\) \? _known : 0;/.test(hg));
  t('carga automática: duplicado dudoso devuelve el bono reservado', /_auto\.claimed && \(_hgDupUnsure \|\|/.test(hg));
  t('carga automática: acreditada apenas la plataforma confirma', hg.indexOf('charged = true; // #240') > 0 && hg.indexOf('charged = true; // #240') < hg.indexOf('await BankMovement.updateOne({ movementId: movement.movementId }, {\n      $set: { matchStatus: \'auto_charged\''));
  t('los dos llamadores emiten los avisos del bono general', ['generalSkippedNote', 'generalUncheckedNote', 'generalRangeNote'].every((k) => (src.match(new RegExp('_emitAdminOnlyChatNote\\(user\\.id, user\\.username, _auto\\.' + k + '\\)', 'g')) || []).length === 2));
  t('el bono general requiere fecha de fin para estar activo', /c\.active = c\.enabled === true && c\.pct > 0 && !!c\.untilMs && Date\.now\(\) < c\.untilMs/.test(src));
  t('el POST es solo del admin general', /app\.post\('\/api\/admin\/general-deposit-bonus'[\s\S]{0,200}_isGeneralAdminReq\(req\)/.test(src));
  t('el POST limita tope, saldo y fecha (máx. ~3 meses)', /capArs > 100000000\) return res\.status\(400\)/.test(src) && /maxBalanceArs > 100000000\) return res\.status\(400\)/.test(src) && /92 \* 24 \* 3600 \* 1000/.test(src));
  t('la ruta está en la sección COMANDOS del staff', /\['\/api\/admin\/general-deposit-bonus', 'write'\]/.test(src));
  // ── #240b correcciones de la auditoría ──
  const postI = src.indexOf("app.post('/api/admin/general-deposit-bonus'");
  const post = src.slice(postI, src.indexOf('\n});', postI));
  const offI = post.indexOf('if (b.enabled !== true) {');
  t('#240b apagar se resuelve ANTES de validar % y rollover', offI > 0 && offI < post.indexOf('El % del bono tiene que estar') && offI < post.indexOf('getPlatformConfig'));
  const offBlk = post.slice(offI, post.indexOf('return res.json', offI));
  t('#240b apagar no consulta la plataforma y conserva la config vigente', !/girox\./.test(offBlk) && /enabled: false, pct: cur\.pct/.test(offBlk));
  t('#240b al activar, el rollover se valida con la config FRESCA', /getPlatformConfig\(\{ force: true \}\)/.test(post));
  t('#240b resolveAutoBonus expone agentWins', /Object\.assign\(\{\}, none, gen\.notes, \{ agentWins: true \}\)/.test(rab));
  t('#240b carga manual: con agentWins el ROI no gasta el lote', /_effectiveBonus > 0 && !_auto\.general && !_auto\.agentWins\)/.test(dep));
  t('#240b carga manual: el fueguito sigue igual', /if \(bonusActuallyApplied && !_auto\.general\) \{/.test(dep));
  t('#240b carga automática: sin bono y repetida sin wagering no es dudosa', /if \(!\(_noBonusNow && _known == null\) && !\(_known != null/.test(hg));
  const catchBlk = hg.slice(hg.indexOf('if (charged) {'), hg.indexOf('} else {', hg.indexOf('if (charged) {')));
  t('#240b error local con la carga acreditada ⇒ auto_charged (nunca needs_review) + nota NO la cargues', /matchStatus: 'auto_charged'/.test(catchBlk) && !/matchStatus: 'needs_review'/.test(catchBlk) && /ACREDITADA en la plataforma, pero falló el registro local/.test(catchBlk) && /NO la cargues de nuevo/.test(catchBlk));
  t('#240b los dos llamadores emiten la nota del rollover no confirmado', (src.match(/_emitAdminOnlyChatNote\(user\.id, user\.username, _auto\.generalRolloverNote\)/g) || []).length === 2);
  t('#240b la carga manual avisa al panel si fue el bono general', /general: _auto\.general === true/.test(dep));
  const _toMs = /GENERAL_BONUS_BALANCE_TIMEOUT_MS = (\d+)/.exec(src);
  t('el tope de espera de la revisión de saldo no pasa de 3 s', !!_toMs && Number(_toMs[1]) <= 3000);
  const authAt = src.indexOf('const authMiddleware');
  t('rutas nuevas después de authMiddleware (TDZ)', authAt > 0 && src.indexOf("app.get('/api/admin/general-deposit-bonus'") > authAt);
  const dups = (src.match(/^(async )?function [A-Za-z0-9_$]+/gm) || []).map((s) => s.split(' ').pop());
  t('ninguna función declarada dos veces en server.js', new Set(dups).size === dups.length);
  const adm = fs.readFileSync(path.join(__dirname, '..', 'public', 'adminprivado2026', 'admin.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'adminprivado2026', 'index.html'), 'utf8');
  t('panel: funciones del onclick expuestas en window', /window\.saveGeneralDepositBonusCfg = /.test(adm) && /window\._gbPreview = /.test(adm) && /onclick="saveGeneralDepositBonusCfg\(\)"/.test(html));
  t('#240b panel: el toast distingue el bono general', /if \(ab\.general\) \{[\s\S]{0,800}bono GENERAL de carga/.test(adm));
  t('panel: todos los campos de la tarjeta existen', ['gbEnabled', 'gbPct', 'gbUntil', 'gbCap', 'gbExcess', 'gbRollover', 'gbMaxBal', 'gbPreview', 'gbSaveBtn'].every((id) => html.includes('id="' + id + '"')));

  console.log(`\n${bad ? '❌' : '✅'} bono general: ${ok} OK, ${bad} con error`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
