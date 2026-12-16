# CLAUDE.md — Contexto del proyecto VIPCARGASANTINO

> ⚠️ **LEER PRIMERO (continuidad entre sesiones).** El owner trabaja en **Tails sin
> almacenamiento persistente**: al reiniciar la PC se borra TODO lo local y vuelve a
> clonar este repo desde GitHub. Por eso el contexto vive ACÁ (en el repo), no en la
> memoria local del asistente.
>
> **REGLA PERMANENTE (los 3 docs vivos):** tras cada cambio significativo (feature,
> fix importante, decisión de diseño) mantené actualizados:
>   1. `WORKLOG.md` — QUÉ se hizo y por qué (diario de sesiones, entrada numerada).
>   2. `docs/ARCHITECTURE.md` — CÓMO funciona (si el cambio altera un flujo, modelo,
>      endpoint o agrega una trampa nueva, reflejalo ahí; corregí lo que quede stale).
>   3. `CLAUDE.md` (este archivo) — solo si cambió algo del CONTEXTO de arranque
>      (estructura, gotchas de primer nivel, reglas de trabajo).
> Commiteá y pusheá a GitHub para que la próxima sesión pueda seguir donde se dejó.
> Esta regla aplica siempre, sin que el owner tenga que pedirlo cada vez. El objetivo:
> que una sesión nueva en Tails sepa TODO leyendo estos docs, sin re-analizar el repo.
>
> Al iniciar una sesión nueva: leé `WORKLOG.md` (estado actual) y `docs/ARCHITECTURE.md`
> (mapa completo de modelos, flujos, front y trampas — actualizado 2026-07-09 tras una
> lectura de punta a punta del repo). Antes de modificar un flujo central, leé además
> el código puntual del área. El código es la verdad; los docs son el mapa.

---

## Qué es

Backend de una **sala de juegos** (mercado argentino) que opera como wrapper sobre la
plataforma externa **1girox** (Partner API REST/JSON; panel en `admin.1girox.com`).
Capta usuarios, los crea en la plataforma por API, gestiona cargas/retiros vía CBU,
reembolsos, ruleta, fueguito, referidos y campañas/publicistas. UX en PWA con
notificaciones push (FCM).

> **Migración 2026-07-31:** antes el wrapper era sobre **JUGAYGANA**
> (`admin.agentesadmin.bet`). Los 4 clientes viejos (`jugaygana.js`,
> `jugaygana-movements.js`, `src/services/jugayganaService.js`,
> `jugayganaPublisherSessions.js`) + `referralRevenueService.js` y
> `jugayganaUserLinkService.js` **siguen en el repo pero YA NADIE los importa**: se
> conservan sólo para poder revertir. No agregarles features ni tomarlos de referencia.

**Stack:** Node 20 · Express · MongoDB (Atlas) · Mongoose · Socket.IO (+ Redis adapter
para multi-instancia en AWS EB) · Firebase Admin (FCM) · AWS SNS (SMS OTP).
Deploy: AWS Elastic Beanstalk. Dominio público: vipcargas.com. Git user: jupedro2112-pixel.

## Estructura

- `server.js` (~15.7k líneas) — entry point. ~180 rutas, authMiddleware inline (~L2477),
  Socket.IO (~L7325), motores cron por setInterval (~L14100+), bootstrap async con SSM
  (final del archivo). Comentario dice "en migración" pero en la práctica sigue
  creciendo acá. (Los números de línea derivan con cada cambio — usar grep.)
- `config/database.js` — el `connectDB` que server.js realmente usa (TTL de mensajes,
  proxy a /src/models). **OJO: hay DOS connectDB** (este y `src/models/index.js`); el
  segundo NO se usa desde server.js. No tocar schemas en config/database.js (sólo
  define ExternalUser y UserActivity; el resto es proxy a /src/models).
- `src/services/giroxService.js` — **cliente ÚNICO de la Partner API** (altas, saldo,
  cargas, retiros, bonos, cambio de clave y login único/SSO).
- `src/services/finproService.js` — cliente de Finpro, el SEGUNDO banco con API (#235; hgcash es el primero). Detalle en `docs/ARCHITECTURE.md` §11.
- `src/services/dniCbu.js` + bloque `#242 CBU POR DNI` de `server.js` — 🪪 CBU por DNI (#242, llave `dniCbu`, APAGADA de fábrica). Detalle en `docs/ARCHITECTURE.md` §12.
- `src/services/sharedLedger.js` + bloque `#251 REGISTRO COMPARTIDO` de `server.js` — 🔗 registro compartido entre apps (#249, llave `sharedLedger`, APAGADA de fábrica). Detalle en `docs/ARCHITECTURE.md` §13.
- `src/services/giroxUserLinkService.js` — resuelve y cachea `User.giroxUserId`.
- `src/services/giroxPublisherKeys.js` — alta de jugadores con la API key del publicista.
- `src/utils/periodRanges.js` — rangos de fecha (ayer / semana / mes) en hora argentina.
- `jugaygana*.js` + `referralRevenueService.js` + `jugayganaUserLinkService.js` —
  **muertos**, sin consumidores. Ver la nota de migración arriba.
- `src/models/` — schemas Mongoose canónicos (fuente de verdad).
- `src/services/` — lógica (referidos, notificaciones, otp, metaCapi, fbAds, hgcash,
  comprobantes IA, analítica publicistas…).
- `public/` — PWA del cliente (namespace global `window.VIP`, SW único
  `firebase-messaging-sw.js`). `public/adminprivado2026/` — panel admin (~12k líneas
  de admin.js, cookie httpOnly, SW propio `admin-sw.js` con scope /adminprivado2026/).

## Cosas que NO hay que romper (gotchas)

- **Página del casino (#228):** se cambia en COMANDOS → `/sys_casino_url` (vacío = 1girox.com). El SSO sigue: `createSession`
  re-apunta el dominio del `redirect_url` (`applyPlayDomain`) y el CSP suma ese dominio (`_setCasinoFrameOrigin`). Usar
  `girox.getPlayUrl()`, nunca "https://1girox.com" fijo en código nuevo. Test: `node scripts/test-casino-url.js`.

- **Alta pública = nunca vincular (#248, réplica #279c de BUFFALOGIROX):** una ruta de registro SIN staff (`/api/auth/register`,
  `/api/landing/signup`, `register-quick` aunque esté en 410, o una nueva) rechaza el `alreadyExists` de 1girox ANTES de crear nada
  local: no prueba la clave del jugador y vincular = robarle la cuenta y el saldo. Solo el login (valida la clave) y el panel vinculan.
  Test: `node scripts/test-signup-no-link.js`.
- **JWT_SECRET y otros secrets** se cargan desde AWS SSM en el bootstrap async, NO al
  `require()`. Por eso hay lazy getters en `src/middlewares/auth.js` y rutas.
- **IDEMPOTENCIA POR `reference` (lo más importante de la plataforma nueva).** Cargas,
  retiros y bonos llevan una `reference` única por operación. Reintentar con la MISMA
  no duplica (la API devuelve `duplicate:true`). Se rompe plata en las dos direcciones:
  si dos operaciones DISTINTAS comparten reference, la segunda **no se acredita** (el
  cliente transfiere y no recibe fichas); si la reference **cambia** entre reintentos
  del mismo pago, se paga **dos veces**. Por eso cada flujo la deriva de una llave que
  ya es única y estable (id de Transaction, periodKey del reembolso, movimiento
  bancario, id del giro/payout). Ver la tabla de prefijos `vip-*` en ARCHITECTURE §.
- **Rate limit: 60 req/min** en la Partner API. Hay un limitador local (`GIROX_MAX_RPM`,
  default 55) pero es **por proceso** → con N instancias en EB el techo real es N×55 y
  el 429 sigue siendo posible (se reintenta respetando `Retry-After`).
- **Rollover ACTIVO en la plataforma:** el jugador puede tener saldo que NO puede
  retirar. Validar retiros contra `wagering.available`, **nunca** contra `balance`.
- **El netwin sale de la Partner API** (`GET /players/{username}/stats`, v1.8), por
  username y con la misma API key. ⚠️ `netwin` POSITIVO = el jugador PERDIÓ (es la base
  del reembolso); negativo = ganó. Máximo 92 días por consulta, y el rango se evalúa
  en hora argentina del lado de la plataforma. Para varios jugadores está el batch
  (`POST /players/stats/batch`, hasta 100) — es lo que hace viable el cálculo de
  comisiones de referidos sin comerse el límite de 60 req/min.
- **Reembolsos por RANGO** (Bronce 3% / Plata 6% / Oro 10%), según lo perdido EN EL
  PERÍODO que se reclama — no un acumulado. Ver `src/utils/refundTiers.js`.
  **Desde 2026-09-11 la base es la pérdida sobre plata REAL** (`netwin −
  bonus.granted` del período) y además existe el **reembolso ACUMULATIVO de por
  vida** (`_cashbackStateToday`, `src/utils/cashbackFormula.js`, modelo
  `CashbackClaim`) que sigue `docs/ESPEC-REEMBOLSO-1GIROX.md` de la gemela: pct% de
  (neto de por vida − TODO lo regalado, reembolsos cobrados incluidos) − cobrado.
  Un tipo nuevo de regalo ⇒ sumarlo a `CASHBACK_GIFT_TX_TYPES`. Validar cambios con
  `node scripts/test-cashback-spec.js`. Detalle: ARCHITECTURE §5.
- **Regalos = BONO 0 "regalo directo" (2026-09-07, v1.10+):** reembolsos, ruleta,
  rakeback, nivel VIP, referidos e instalación se acreditan con `creditUserBalance`
  → `/bonus` con `multiplier: 0` (figura como Bono en 1girox, retirable al instante,
  no pisa el bono en curso), con precheck contra GET /config y fallback automático a
  depósito libre (misma reference) si el bono rebota por negocio. Kill switch:
  `GIROX_GIFT_AS_BONUS=0`. El **fueguito** con rollover >0 va por `/bonus` con ese
  multiplier (si el jugador ya tiene bono activo se UNIFICA — ver el punto #238 de abajo). La **devolución de retiro rechazado** sigue como depósito (no es
  regalo). La ruleta ahora escribe Transaction type 'roulette'. Detalle: ARCHITECTURE §4.5.
- **Rollover GLOBAL de bonos (2026-10-19, #220):** `Config['bonusRolloverGlobal']`
  `{enabled, x}` (card "🎯 Rollover GLOBAL" en COMANDOS, default APAGADO). Encendido,
  `giroxService` lo aplica solo a TODO bono/regalo (incl. reembolsos, rakeback y nivel
  VIP, que salen como bono 0) vía `setRolloverResolver`; los rollovers de cada card se
  ignoran. Plata que NO es bono (comisiones de referidos, devolución de retiro) lleva
  `ignoreGlobalRollover:true`. Para mostrar/guardar el valor: `applyGlobalRollover(x)`
  o `r.rolloverApplied`. Detalle: ARCHITECTURE §4.5 y §9.
- **Regalo a un jugador con bono activo = se UNIFICA (#238, réplica #236–#239 de CARGASGIROXactivo):** todo regalo con rollover va por
  `girox.creditGift` / `creditUserBalance` (nunca armar a mano un `/bonus` + caída a `depositToUser`: el depósito figura como "Carga" en
  1girox y descuadra el cierre). Con bono activo (> $50, nada a reclamar) sale UN bono por `bonus_locked + regalo` con la MISMA reference;
  el resultado trae `mergedOld` / `mergedTotal` / `giftAmount` y **lo que se guarda y se le dice a la contabilidad es SIEMPRE el monto del
  regalo, nunca `mergedTotal`**. Modo en `Config['bonusRolloverGlobal'].fallback` (`'merge'` default | `'deposit'` | `'bonus0'`, radios en
  la card del Rollover GLOBAL); una anomalía de saldo lo vuelve sola a `'deposit'` (`[gift-merge]` + Telegram). Toda Transaction de regalo
  nueva suma `..._giftMeta(r)` (o `_giftMetaFields`) para que salga en las tarjetas "Regalos que 1girox muestra como Carga" / "Bonos
  anteriores unificados". Toda acreditación manda a 1girox una `description` que empieza con el TIPO en mayúsculas (REEMBOLSO / REGALO —
  … / BONO … / COMISIÓN … / DEVOLUCIÓN …) sin tocar la descripción local. Test: `node scripts/test-gift-fallback.js`.
- **Bonos AUTOMÁTICOS en la carga con TOPE (2026-09-18):** todo bono en % pendiente
  (app, código de bienvenida, ruleta diaria, lote) lo aplica `resolveAutoBonus` en la
  carga manual y en hgcash — X% hasta `Config['bonusCap'].capArs` ($20.000) y `restPct`
  (20%) sobre el resto (`src/utils/bonusCap.js`, test `scripts/test-bonus-cap.js`). Pisa
  el bonus del agente y deja nota interna. Registro manual (`createdByAgent` /
  `acquisitionSource:'manual'`) = sin bonos de bienvenida. Ruleta diaria: premios en
  `Config['dailyRoulette']` (panel), % pendiente en `User.dailyRoulettePendingPct`.
- **Sorteos (#241, réplica #271–#271d de BUFFALOGIROX):** interruptor `featureFlags.sorteos` (apagado de fábrica) + `Config['sorteos'].enabled`
  (también apagado). Todo el server vive en UN bloque (`// ===== #271 SORTEOS` … `// ===== fin #271 SORTEOS =====`; los `#271x` son números
  de la fuente) que el test corta por esas marcas: ruta/cron nuevo de sorteos va adentro y respeta `_sorteoGate` / `_sorteosOn()`. Premios
  en plata SOLO por `POST /api/admin/sorteos/:key/pay` → `girox.creditGift` con `sorteosRules.prizeRef` (reference fija `vip-srt-…`), rollover
  PROPIO (`payout.rolloverX` + `ignoreGlobalRollover`), y en pasos: `credited` → Transaction con id fijo `srt-<ref>` → `paid` (un reintento
  con `credited` no vuelve a llamar a 1girox; un premio no se marca pagado sin su Transaction). `Config['sorteodraws']` se escribe POR
  CAMPO, nunca el objeto entero; todo sorteo es huella → semilla con tiempos fijos (sin "adelantar") y la semilla nunca sale antes de
  revelar. La multicuenta por banco usa `BankMovement.fromKey` (no quitarlo del webhook de hgcash ni de Finpro). Detalle en
  `docs/ARCHITECTURE.md` §10.4. Tests: `node scripts/test-sorteos-{rules,server,front}.js`.
- **CBU por DNI (#242, réplica del #242 de AUTOREEMBOLSOSjygactivo; APAGADO de fábrica, llave `dniCbu` + `Config['dniCbu']`):** todo lugar
  NUEVO que le muestre o le valide el CBU a un cliente pasa por la función central `_cbuForUser(userId)` (nunca `getConfig('cbu')` directo).
  El especial vive solo en `Config['dniCbu']`: no sumarlo a `Config['cbu']`, a la rotación ni a las cuentas de un banco (es una cuenta SIN
  carga automática). `User.dni` guarda SIEMPRE el DNI (nunca CUIT/CUIL), sale solo de `dniCbu.dniFromIdDoc` sobre un campo de ORIGEN,
  jerarquía manual > banco > comprobante, sin pisar. **Defensas que no se aflojan sin el owner:** el banco enseña solo con la carga
  AUTOMÁTICA de una entrante (`LINK_SOURCES` / `LINK_STATES`; nunca lo cargado a mano ni un saliente); el comprobante solo si el DESTINO
  leído es una cuenta nuestra y el origen / ordenante no somos nosotros; Finpro solo con clave de origen inequívoca o la marca
  `fromCUITSource`. ⚠️ En este repo el movimiento NO guarda `chargeSource`: `_dniCbuLinkOf` toma por carga automática un movimiento
  `auto_charged` con comprobante vinculado (hoy solo lo escribe `hgcashAutoCarga`); **si se agrega una asignación a mano que deje
  `auto_charged`, tiene que escribir `chargeSource` ≠ `'auto'` en el movimiento.** Aprender el DNI va SIN `await` en los flujos de carga.
  Sin la lista automática de documentos NUESTROS (`own.autoOk === false`) ninguna fuente automática aprende (`own_unknown`, #242c/d).
  Los campos `dni*` / `cbuMode*` son `select:false`: no mandarlos a la app, a publicistas ni a un log en claro (`maskDni`; en el registro
  del staff lo tapa `^dni$` de `_AUDIT_SECRET_RX`); las notas internas del chat no llevan el DNI (las ve `comunidad`). Roles por lista de
  permitidos: config / DNI a mano / recorrida = admin (`canAdmin` + `_isGeneralAdminReq`, que acá equivale a `role==='admin'`: no hay
  equipos); ver = admin, depositor, withdrawer, cajero; modo = admin, depositor, cajero. La ficha y el modo (`/api/admin/dni-cbu/user/*`)
  son de la sección Chats en `STAFF_SECTION_API`: una ruta nueva que muestre el DNI tiene que colgar de una sección. Con documentos
  pedidos a la IA, `rawText` va por lista blanca (`safeRawText`): no volver a guardar el texto crudo. No renombrar `// ===== #242 CBU POR DNI` / `// ===== fin #242 CBU POR DNI =====`. **#245 (réplica #244):**
  hasta 3 cuentas especiales con tope diario / mensual que rotan (`dniCbu.pickAccount`, sin estado); lo cargado sale de las cargas
  MANUALES marcadas con `_dniCbuDepositAcct` (`metadata.dniCbuAcct`): un flujo nuevo de carga manual tiene que marcarlas. Detalle en
  `docs/ARCHITECTURE.md` §12. Test: `node scripts/test-dni-cbu.js`.
- **Registro compartido entre apps (#249, réplica del #251 de AUTOREEMBOLSOSjygactivo; APAGADO de fábrica, llave `sharedLedger` +
  `Config['sharedLedger'].mode` `warn`|`block`):** todo camino NUEVO que acredite una transferencia del banco llama a `_sharedClaim` justo antes de
  `girox.depositToUser` y suelta (`_sharedRelease`, con `await`) SOLO si la carga seguro no entró (`_sharedSureNotIn`; la carga a mano, con `_sharedReleaseManual`). Una transferencia con un
  intento propio en duda (`_sharedPrevTry`) nunca se cierra sola, y un `chargeError` nuevo no borra esa duda (`_sharedKeepDoubt`). Decide solo ENTRE apps: no
  reemplaza a `claiming` ni a `HgcashCharge`. `src/services/sharedLedger.js`, `_sharedNameHash` y `_sharedPeople` son el protocolo común: no
  cambiarlos en un solo repo. `BANK_SHARED_URI` va en los secrets, nunca en el repo, el panel ni un log. No renombrar
  `// ===== #251 REGISTRO COMPARTIDO` / su `fin`. Detalle en `docs/ARCHITECTURE.md` §13. Test: `node scripts/test-shared-ledger.js`.
- **Bono GENERAL de carga (#240, réplica #267/#268/#270 de BUFFALOGIROX):** `Config['generalDepositBonus']` (COMANDOS → "🎉 Bono general
  de carga", APAGADO por defecto, fecha de fin obligatoria, se apaga solo). Compite DENTRO de `resolveAutoBonus` (`_generalDepositBonusFor`):
  va EL MAYOR contra el bono automático reservado (si gana, el reservado se devuelve con `revert()`), nunca pisa un bono MAYOR tipeado por el
  cajero, se ajusta a `bonus.fixed_min/fixed_max` de 1girox (fuera de rango rechaza la carga ENTERA) y trae su rollover (`_auto.mult` +
  `ignoreGlobalRollover`). Un flujo de carga nuevo que llame a `resolveAutoBonus` tiene que respetar `_auto.general` / `_auto.mult` y emitir
  los avisos `general*Note` con la carga ya acreditada. Test: `node scripts/test-general-bonus.js`.
- **Roles:** `user`, `admin` (todo), `depositor` (solo cargas), `withdrawer` (solo
  retiros), `cajero` (cargas + retiros a la vez = unión de depositor y withdrawer, #234 réplica PICAROJA #1126: toda lista de roles
  nueva con depositor/withdrawer lleva también `'cajero'`), `publisher_admin` (solo crea usuarios de su publicista — lockdown via
  `PUBLISHER_ADMIN_ALLOWED_PATHS`). **Dueño (2026-10-20, #221)** = admin general con
  `User.isOwner:true`: lo ÚNICO que ve solo él es PUBLICIDAD (campañas, publicistas,
  dashboard, influencers y el 📣 publicista al lado de cada cliente). Endpoint nuevo de
  publicidad ⇒ `ownerMiddleware`; respuesta con datos de publicista ⇒ `stripPublicity`.
  Se marca desde COMANDOS → "👑 Dueños" (sin dueños marcados, todo admin general ve
  Publicidad y puede marcar al primero). Detalle: ARCHITECTURE §3 y §9.
- **SEGURIDAD INTERNA (#231, réplica BUFFALOGIROX #245–#248):** solo el admin general (`_isGeneralAdminReq`) cambia claves; el staff no
  entra ni recupera la clave por SMS. Todo lo que hace el staff queda en `StaffAudit` con IP y huella del dispositivo (middleware global +
  ingresos + cambios de clave) → panel 🛡️ Seguridad, que ve SOLO el dueño de Seguridad (`_isPanelOwnerUser` / `isPanelOwner`: username en
  `PANEL_OWNER` de SSM, varios por coma). ⚠️ `isOwner` sigue siendo el dueño de PUBLICIDAD (#221): son cosas distintas. Vía nueva que cambie
  una clave ⇒ `_pwdChangeDenied` + `_auditPasswordChange`.
- **QUÉ VE / QUÉ PUEDE HACER cada tipo de admin (#233, réplica BUFFALOGIROX #249/#250; reemplazó al #232):** lo edita el dueño de
  Seguridad en 🛡️ Seguridad. Secciones ocultas = menú + 403 del server (`_staffSectionGuard`): sección nueva del panel ⇒ sumar sus rutas
  a `STAFF_SECTION_API`. Acciones (claves, crear, bloquear, link, inicio sin clave, export, plata) ⇒ `_canDo` / `_capMw` /
  `_pwdChangeDenied`, nunca `req.user.role` a mano. Detalle: ARCHITECTURE §3.
- **Auth:** JWT por header Authorization O por cookie httpOnly `admin_api_session`
  (el panel admin usa cookie).
- **Mensajes automáticos al usuario** son editables desde la sección COMANDOS
  (comandos `/sys_*`). Usar el helper `renderSystemCommand(name, fallback, vars)` para
  cualquier mensaje automático nuevo. **Ningún % de bono hardcodeado en textos**
  (owner 2026-09-17, varían por mes/día): va a Config + variable (ej. `{pct}` del bono
  por instalar la app, `Config['installBonusPct']`, editable en COMANDOS).
- **hgcash desde el panel (2026-10-07):** token de API y secreto del webhook se cargan
  en Comandos → Banco automático (cifrados con `JWT_SECRET` en `Config['hgcashCredentials']`,
  **panel > SSM**; el webhook acepta la firma con cualquiera de los dos secretos). El
  reenvío de avisos a otras páginas sale de `Config['hgcashFanout']` (si existe) o de
  `HGCASH_FANOUT_URL`. Rotar `JWT_SECRET` ⇒ recargar las credenciales en el panel.
- **Cuentas hgcash (hasta 3, #229 — réplica #223/#223b de CARGASGIROXactivo):** hasta 3 cuentas cargadas desde el
  panel (cifradas en `Config['hgcashAccounts']` con clave derivada de JWT_SECRET; panel > SSM; lo de una sola cuenta de antes se
  migra solo a `a1`) y UNA activa que se rota con el botón "USAR ESTA" (card "🏦 Cuentas hgcash" de la sección **🏛️ Bancos — Configuración** del panel, #230, debajo de Comandos, solo admin general;
  la pueden tocar admin/depositor/withdrawer). La activa paga y es lo que ve el cliente (al activar se reescribe `Config['cbu']`);
  **las cargas entran por TODAS** (el webhook acepta cualquiera de los secretos y etiqueta `BankMovement.accountKey`) salvo que el
  panel diga "solo la en uso" o pause una cuenta (`incomingMode` / `incomingEnabled` → `_hgAccountReceives`; lo pausado queda pendiente en Movimientos del banco,
  no se carga solo — todo matcheo automático nuevo tiene que respetar `_hgMovementAutoOff(m)`). Un pago recuerda su cuenta
  (`hgAccountKey`): toda consulta nueva a hgcash sobre un pago existente tiene que pasar `_hgTokenFor(x.hgAccountKey)`, y todo
  flujo nuevo que pague tiene que guardar `hgAccountKey: _hgActiveKey`. No volver a leer `process.env.HGCASH_API_TOKEN` directo:
  usar `hgcashPay.getToken()` / `_hgcashWebhookSecretEntries()`.
- **Dos bancos con API: hgcash y Finpro (#235, réplica #202–#216 de AUTOREEMBOLSOSjygactivo; hasta 3 cuentas Finpro):** tres llaves en
  **🏛️ Bancos — Configuración → 🏦 Bancos automáticos**: por dónde ENTRAN las cargas (`hgcash.enabled` / `Config['finpro'].enabled`), por dónde
  SALEN los retiros (`getBankProvider()`) y qué cuenta VE el cliente (`getBankShown()`: solo ese banco reescribe `Config['cbu']`, y nunca
  hereda datos de la cuenta anterior). Las cuentas Finpro (`Config['finproAccounts']`, cifradas, panel > SSM) funcionan como las de hgcash:
  una EN USO, las otras de respaldo. Reglas: un pago existente se consulta con **`_fpCtxFor(p.fpAccountKey)`**, nunca con la cuenta en uso;
  todo flujo nuevo que pague por Finpro guarda `fpAccountKey`; `_hgMovementAutoOff(m)` ya cubre los dos bancos (seguir usándolo); un
  `BankMovement` sin `provider` es de hgcash; **nunca se reenvía un lote de Finpro sin respuesta** (se consulta con `_finproSyncPayout`); un
  texto nuevo sobre una carga usa `_bankLabel(m.provider)`; una cuenta de banco no se guarda sin CBU/CVU + alias. La plata de la carga sigue
  yendo por `girox.depositToUser` dentro de `hgcashAutoCarga` (un movimiento de Finpro entra al MISMO pipeline). Las credenciales NO van en
  el repo. ⚠️ Los comentarios `#202`/`#207`…`#216` en el código de bancos son números del WORKLOG de la fuente. Tests:
  `node scripts/test-finpro-accounts.js` y `node scripts/test-finpro-webhook.js`.
- **Pagos de retiros: candado anti pago doble (#237, réplica #219 de AUTOREEMBOLSOSjygactivo; incidente de $2,4M del 20/11 en aquel repo):**
  la idempotencia del banco solo vale dentro de UNA cuenta. Todo camino que mande un retiro llama a `_payoutResendGuard(...)` antes de
  reclamarlo, `_payoutNoteSend(...)` justo antes del POST al banco y `_payoutNoteResult(...)` con la respuesta. En hgcash el token va
  EXPLÍCITO (`createCashOut({ token })`, cuenta fijada al empezar el pedido), nunca el global de "la cuenta en uso". No aflojar la espera
  de 2 minutos ni dar por "rechazado" un envío sin respuesta clara. Test: `node scripts/test-payout-guard.js`.
- **De qué cuenta sale un retiro (#239, réplica #223 de AUTOREEMBOLSOSjygactivo):** lo decide `_payoutPickSource` (elegida para ese
  retiro > `Config['payoutSource']`: en uso / fija / la de más saldo) y queda en `req._paySrc`; los dos caminos de pago usan ESA cuenta,
  no "la que está en uso", y nunca se salta sola a otra cuenta tras un fallo. Un token de hgcash puede ver varias cuentas: la de un perfil
  la resuelve `_hgPickApiAccount` (fijada a mano `payAccountId` > CBU > titular); nunca volver a tomar "la primera de la lista".
  Todo envío pasa la cuenta REAL del banco a `_payoutNoteSend` / `_payoutResendGuard` (`lastSendAccountId`, #239c); un pago nunca
  resuelve la cuenta por "el último movimiento". Antes de cerrar un cambio en `server.js`: chequeo de funciones duplicadas (abajo).
  Detalle en `docs/ARCHITECTURE.md` §11.12. Test: `node scripts/test-payout-source.js`.
- **Retiro "VERIFICANDO" (#237, réplica #221):** un envío a hgcash sin respuesta clara deja el retiro `failed` + `hgSendUnknown` +
  `verifyUntil` (3 min): el pago pudo haber salido. Toda ruta que pague, marque pagado, rechace o descarte un `PendingPayout` llama a
  `_payoutVerifyBlock(payout)` primero. El cartel del chat (`?status=chat`) muestra también EN PROCESO y FALLADO: no volver a esconderlos.
- **Salientes del banco SIEMPRE vinculados (#237, réplica #220):** una salida que el banco informa sin vínculo a un retiro
  (`outKind:'unknown'`; en hgcash = sin `externalID`) dispara `_alertUnknownOutbound` (Telegram + "POSIBLE PAGO DOBLE" en el chat). Todo
  flujo nuevo que saque plata del banco tiene que mandar su `externalID` / dejar `payoutId`, o va a alertar en falso (si algún día se
  agregan bajadas: clasificarlas como en la fuente, `sweep-…`). Un pago confirmado por Finpro manda `maybeSendFinproReceipt` (comprobante en
  texto con COELSA, `/sys_payout_receipt_finpro`). Detalle: ARCHITECTURE §11.8–§11.11.
- **Rotación automática de cuentas (#235, réplica #207/#210/#213/#216):** `_bankRotationTick` puede cambiar SOLA la cuenta en uso (y, entre
  bancos, `bankShown` / `bankProvider`) por caída o tope día/mes; todo apagado por defecto (`Config['bankRotation']`), candado
  `Config['bankRotationLock']` (5 min), vueltas por día en `Config['bankRotationLap']` (el tope del mes no da vueltas). No asumir que la cuenta
  en uso es la misma entre dos requests. La barra única (`/api/admin/bank-in-use`) y las rutas de ver/rotar usan `_bankCanView` (incluye
  `cajero`); toda ruta nueva de bancos se suma a `STAFF_SECTION_API.banksConfig`. Test: `node scripts/test-bank-rotation.js`.
- **Transaction** (cargas/retiros) es permanente (sin TTL). **Message** tiene TTL de 3
  días. La analítica de clientes se basa en Transaction.
- **Montos en PESOS.** ⚠️ Ojo si mirás código o docs viejos: JUGAYGANA trabajaba en
  centavos y todo se multiplicaba ×100. **1girox NO** — se manda el monto tal cual, con
  decimales si hace falta. Multiplicar por 100 sería cargar 100 veces de más.
- **No hay NINGUNA sesión que renovar.** Auth por `X-Api-Key` fija en todo, incluido
  el netwin. Se fueron `ensureSession`, el mutex de login, `isHtmlBlocked` y el Bearer
  del panel (con `giroxReportsService`, eliminado el 2026-07-31).
- **Bonos automáticos APAGADOS por flags** (owner 2026-06-24): `INACTIVIDAD_DISABLED`
  y `BONUS_STRATEGY_DISABLED` (server.js) + `CHARGE_BONUSES_DISABLED`
  (notificationRulesService) + bonos de encuesta con `bDays=[]`. Tope 30% en TODO lo
  automático (cap de lectura en `_getActivePromoBonus` incluido).
- **Ruleta diaria NO activa → ninguna push la menciona** (owner 2026-08-30): guard
  `isRouletteText` en `notificationService.js` bloquea toda push con texto de ruleta.
  No agregar mensajes automáticos que la nombren; si se reactiva, quitar el guard.
- **Multi-instancia (AWS EB):** los crons son `setInterval` en CADA instancia; su
  idempotencia depende de índices únicos (EncuestaFire.slotKey, InactividadFire.fireKey,
  HgcashCharge.chargeKey, DailyRouletteSpin userId+dateKey). No quitar esos índices.
- **Front frágil:** cientos de `onclick` inline dependen de funciones en `window.*`
  (no renombrar exports sin actualizar el HTML/strings). Tabla de usuarios del panel
  acoplada a `USERS_LIST_FIELDS` del backend (columna nueva ⇒ sumar campo al select).
  Detalle completo de trampas en `docs/ARCHITECTURE.md` §7.

- **Funciones replicadas de PICA ROJA (#222, 2026-10-26):** TODAS arrancan APAGADAS y se prenden desde COMANDOS →
  "🧩 Funciones" (`src/services/featureFlags.js`, `Config['features']`). Toda ruta/cron de Datos IA, Alertas de
  estafa, Centro de avisos, piloto automático e historias tiene que consultar `featureFlags.isOn(...)`; un ítem nuevo
  del menú del panel lleva `data-feature="x"`. El sistema de notificaciones automáticas ANTERIOR (reglas, encuesta,
  `ScheduledNotif`) corre sólo con `legacyNotifs` ON. El registro es `Config['registrationMode']` `'open'|'invite'`
  (`_inviteOnlyBlocks`; también en el envío del OTP). `GET /api/config/access` es público y la PWA lo pide al arrancar.
  **Historias (#224):** `Story` + `storyAutopilot`/`storyImage`; el bono "+X%" de una historia se aplica en la carga por
  el MISMO pipeline de los bonos automáticos (`resolveAutoBonus` → `claimStoryBonusPercent`, source `story_bonus`,
  después de la ruleta y antes del lote). En el panel `deleteStory`/`loadStories` son de las historias de INFLUENCERS:
  las de la app se llaman `*AppStory`. **Centro de avisos / piloto (#225):** toda push automática nueva lleva
  `data.kind` (`'promo'` masivo · `'personal'` lo suyo; sin kind = del sistema) para respetar `User.notifPrefs`; un lote
  "sólo aviso" es `giftType:'none'`; `_resolveNotifBatchAudience` aplica `appOnly/monthlyCap/dailyCap/rotGroup` sobre
  el resolver base. Los crons nuevos usan `_cronClaim(nombre, ttl)` (lock en Config) además de sus llaves únicas.

- **Lotes y Cronograma (#218):** el POST `/api/admin/notif-batches` es un wrapper de
  `_createNotifBatchFromBody(body, user)`; cualquier validación/efecto nuevo del lote va en esa
  función (así lo heredan las campañas programadas). Las rutas del cronograma son
  `/api/admin/cronograma*` porque `/api/admin/campaigns` YA es de publicistas: no reusar ese path.
  El compositor push (`/api/notifications/send-batch`) es un wrapper de `sendBatchPush` en
  `notificationRoutes.js` (misma regla: lo nuevo del envío va en la función).

## Flujo de trabajo del asistente

1. Leer `WORKLOG.md` al iniciar.
2. Hacer el cambio. Validar sintaxis (`node --check` en archivos tocados) **y, si se
   tocó `server.js`, correr `node scripts/check-tdz.js`** (detecta usos de nivel
   superior antes de su `require` y rutas antes de `const authMiddleware`: `node
   --check` NO los ve y tumban el server al arrancar). No hay node_modules local, así
   que no se puede correr el server; sólo syntax check.
3. Actualizar `WORKLOG.md`.
4. Commitear y pushear a `main` cuando el owner lo pida (o si pidió "todo seguido").

## Reglas permanentes del owner (valen en TODOS sus repos)

- **Todo lo de BANCO / CBU se activa desde 🏛️ Bancos — Configuración (owner, 2026-12-15):** "quiero que todo lo que sea BANCO, CBU,
  etc. se active desde BANCOS CONFIGURACION así está todo separado correctamente". Una llave o tarjeta nueva de banco / CBU va en esa
  sección, nunca en COMANDOS (llaves: sumar a `featureFlags.BANK_KEYS`, bloque "🔌 Funciones de banco"; sus rutas de escritura van en
  `STAFF_SECTION_API.banksConfig`). Hoy: CBU por DNI (#243, réplica #245 de AUTOREEMBOLSOSjygactivo) y el registro compartido (#249).

- **CBU por DNI (owner, 2026-12-06):** el DNI del cliente se guarda SIEMPRE como DNI (nunca CUIT/CUIL) y solo del documento de QUIEN
  ENVÍA (nunca del titular / banco que recibe); ante la duda no se guarda nada. El comprobante es fuente válida y activa el CBU especial
  por sí solo ("no va a pasar nunca q fingan un dni falso"). Sin DNI conocido ⇒ el CBU de todos. No cambiarlo sin que el owner lo pida. Y nunca
  se le anota a un cliente el documento de una cuenta NUESTRA ni el de un tercero por un vínculo hecho a mano ("que no sea un descontrol").
- **Sorteos — quién ve y quién toca (owner, 2026-12-05):** la sección Sorteos del panel la pueden VER todos los roles del panel; configurar y acreditar premios, solo el admin general (sea o no el owner). No restringir la lectura ni abrir la escritura sin que lo pida.
- **Reenvío de webhooks de hgcash (owner, 2026-12-05):** el destino por defecto del reenvío (a otra app) es INTENCIONAL: sirve para usar la misma cuenta hgcash en dos apps. No quitarlo ni cambiarlo sin que el owner lo pida.

- **Bono general de carga: el % lo elige el owner (owner, 2026-12-04):** el bono general NO lleva el tope de 30% de los bonos
  automáticos ni ningún otro tope de % fuera del rango del panel (1–200%): se configura el bono que el owner quiera. Y va en TODA carga
  manual (también correcciones/devoluciones hechas desde el modal de carga): NO agregar un tilde "sin bono general". No cambiar ninguna
  de las dos cosas sin que el owner lo pida.
- **AUDITAR ANTES DE REPLICAR (owner, 2026-11-25):** cuando un cambio se va a replicar a los demás repos con subagentes,
  ANTES se lanza un subagente auditor independiente que revise errores al detalle y en profundidad sobre lo implementado en el
  repo de origen (se le da el diff y el código, no la conclusión). Recién con sus hallazgos corregidos se replica — y conviene
  hacerlo también antes de decirle al owner que despliegue. Motivo: un subagente que replicaba encontró un error ya desplegado
  (una `function` nueva con el mismo nombre que otra existente, que la pisaba por hoisting). Chequeo mínimo propio antes de cerrar
  un cambio en `server.js`: buscar declaraciones `function` duplicadas
  (`grep -oE '^(async )?function [A-Za-z0-9_$]+' server.js | awk '{print $NF}' | sort | uniq -d` tiene que salir vacío);
  ni `node --check` ni los tests lo avisan.
- **El "reembolso en vivo" (cashback acumulativo) NO se usa (owner, 2026-11-25):** está apagado en todas las apps y no se va a
  usar. No plantear riesgos, pendientes ni trabajo sobre ese flujo salvo que el owner lo pida.
- **NADA SOLO EN LA MEMORIA LOCAL (owner, 2026-11-25):** el owner trabaja en Tails y al reiniciar se borra todo lo local,
  incluida la memoria del asistente (`~/.claude/...`). Toda regla, preferencia o dato que el owner pida recordar se escribe
  en ESTE archivo (sección "Reglas permanentes del owner"), se commitea y se pushea en el momento — y si vale para todas sus
  apps, en el `CLAUDE.md` de TODOS sus repos. La memoria local sirve, a lo sumo, de copia dentro de la misma sesión.
