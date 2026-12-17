# ARCHITECTURE — Cómo funciona VIPCARGASANTINO

> Mapa arquitectónico para entender el repo y modificarlo sin romper nada.
> **No reemplaza leer el código** del área puntual que vayas a tocar — el código es la
> verdad y este doc puede quedar viejo. Si encontrás algo desactualizado acá, corregilo
> (regla permanente en CLAUDE.md: este doc se actualiza junto con WORKLOG.md).
>
> Última actualización: **2026-11-25** — **De qué CUENTA salen los retiros: en uso / fija / la de más saldo, "🏦 Elegir cuenta" por retiro y la cuenta real de hgcash por titular/CBU (#239, réplica #223 de AUTOREEMBOLSOSjygactivo)**: ver **§11.12**. Antes: **2026-11-22** — **Candado anti pago doble entre cuentas/bancos, retiro VERIFICANDO, alerta de salientes hechos por fuera de la app, comprobante Finpro y COELSA leído por la IA (#237, réplica #219–#221 de AUTOREEMBOLSOSjygactivo)**: ver **§11.8–§11.11**. Antes: **2026-11-20** — **FINPRO segundo banco con API + Bancos automáticos + rotación automática de cuentas + barra única + pagar con el otro banco (#235, réplica #202–#216 de AUTOREEMBOLSOSjygactivo)**: ver **§11**. Antes: **2026-11-12** — **Rol CAJERO = cargas + retiros (#234, réplica PICAROJA #1126)**: unión exacta de depositor + withdrawer en todas las listas de roles; chats sin Comunidad (§3). Antes: **2026-11-11** — **QUÉ VE / QUÉ PUEDE HACER cada tipo de admin (#233, réplica BUFFALOGIROX #249/#250, reemplaza al #232)**: `_staffSectionGuard` + `STAFF_SECTION_API` bloquean en el server las secciones ocultas, `STAFF_ACTIONS`/`_canDo`/`_capMw`/`_pwdChangeDenied` (§3, §9). Antes, mismo día: **SEGURIDAD INTERNA del staff (#231, réplica BUFFALOGIROX #245–#248)**: `StaffAudit` con IP + huella del dispositivo, solo el admin general cambia claves, staff sin SMS, sección 🛡️ Seguridad solo para `PANEL_OWNER` (`isPanelOwner`) (§3, §4.8, §9). Antes: **2026-11-04** — **sección propia "🏛️ Bancos — Configuración" en el panel (#230, réplica #224 de CARGASGIROXactivo: todo lo de bancos salió de COMANDOS; mismos ids/endpoints)** y **hasta 3 CUENTAS hgcash con cuenta ACTIVA rotable (#229, réplica #223/#223b de
> CARGASGIROXactivo; ver "Cuentas hgcash múltiples" en la auto-carga del banco)**. Antes: **2026-10-29** — **PÁGINA DEL CASINO desde COMANDOS (#228)**: `/sys_casino_url` re-apunta el
> dominio del link de SSO y suma ese dominio al `frame-src` del CSP (§4.9, §9).
> Antes: **2026-10-26** — réplica de PICA ROJA tandas 1-4: interruptores de funciones
> (`featureFlags`, `Config['features']`), registro abierto / sólo con invitación, sistema de notificaciones
> anterior apagado por flag, Alertas de estafa, Datos IA, Historias, Centro de avisos y piloto automático
> (§7, §9, §10-§10.3; WORKLOG #222-#225).
> Antes: 2026-10-20 — PUBLICIDAD solo para DUEÑOS (`User.isOwner`,
> `ownerMiddleware`, `stripPublicity`, card 👑 en COMANDOS; §3, §9; WORKLOG #221).
> Antes: 2026-10-19 — rollover GLOBAL de bonos editable desde COMANDOS
> (`Config['bonusRolloverGlobal']`, resolver en giroxService, §4.5, §8, §9; WORKLOG #220).
> Antes: 2026-10-07 — hgcash desde el panel: credenciales cifradas
> (panel > SSM, firma del webhook: solo el secreto del panel si hay uno (#216)) y reenvío de avisos
> configurable (§5 AUTO-CARGA, §9). Antes: 2026-09-30 — lotes: tope del % en textos, `useHours` (bono
> canjeado vence a las 24 h), resumen por lote (§2 NotifBatch). Antes: 2026-09-18 — bonos AUTOMÁTICOS en la carga con tope
> (`resolveAutoBonus`, `src/utils/bonusCap.js`), registro manual sin bienvenida, ruleta
> diaria con premios configurables (§2, §5, §8, §9). Antes: 2026-09-11 — reembolso ACUMULATIVO de por vida sobre plata
> real (ESPEC-REEMBOLSO-1GIROX, réplica de la gemela): §2 (CashbackClaim + campos
> cashback* de User), §4.4 (reference vip-cbk), §4.5 (creditGift con rollover), §4.6
> (`bonus.granted` del /stats), §5 (flujo nuevo + el período descuenta el bono
> otorgado), §9 (trampas). Antes: 2026-09-07 (regalos como bono 0), 2026-08-03 — niveles VIP por apostado acumulado (réplica de
> Stake): §2 (VipWagerMonth + campos User), §4.4 (references vip-lvl/vip-rake), §4.6
> reescrita (el scraping del panel se ELIMINÓ en la v1.9 — ahora stats por username con
> la Partner API), §4.8 (envs VIP_*, se fueron las GIROX_ADMIN_*), §5 (flujo VIP +
> reembolsos corregido), §7 (crons VIP).
> Antes: 2026-07-31 — migración JUGAYGANA → 1girox (§4, flujos de plata de §5, trampas).
> Lectura integral previa: 2026-07-09 (server.js completo, 28 modelos, servicios, PWA y
> panel). Los números de línea derivan con cada cambio — usalos como referencia
> aproximada y confirmá con grep.

Índice:
1. Visión general del negocio
2. Modelos de datos y relaciones
3. Ciclo de request / autenticación / roles
4. Integración 1girox (Partner API + panel de reportes)
5. Flujos principales (paso a paso)
6. Front-end: PWA cliente y panel admin
7. Motores automáticos / crons
8. Convenciones importantes
9. Trampas / "no rompas esto"

---

## 1. Visión general del negocio

Sala de juegos para Argentina que es un **wrapper sobre 1girox** (plataforma de juego
externa; Partner API REST/JSON, panel de administración `admin.1girox.com`, web del
jugador `1girox.com`). Hasta el 2026-07-31 la plataforma era **JUGAYGANA**
(`admin.agentesadmin.bet` / `jugaygana44.bet`) — ver §4 para la migración.
El sistema VIPCARGAS:
- Capta jugadores (pauta/publicistas/referidos/orgánico) y los crea en 1girox por API.
- Gestiona **cargas** (manuales por agente, o AUTOMÁTICAS vía banco hgcash + IA de
  comprobantes) y **retiros** (self-service con confirmación de agente y pago
  automático por hgcash).
- Da **reembolsos** sobre la pérdida real/NETWIN (semanal/mensual — el diario se
  eliminó el 2026-08-07), **ruleta
  diaria**, **fueguito** (racha), **bono instalación $5.000**, **referidos** (8% de
  netwin → owner-revenue, y 7% de eso al referidor) y **campañas/publicistas** con
  sub-atribución por influencer.
- El "saldo real" del jugador vive en 1girox; VIPCARGAS guarda atribución, bonos,
  reclamos y el registro permanente de transacciones.
- Al casino se entra por **login único (SSO)**: el botón CASINO pide un link de acceso
  de un solo uso — el cliente ya no tipea usuario ni contraseña de la plataforma.

UX del cliente: PWA (`public/`) con chat en vivo (Socket.IO) + push (FCM). Los
agentes operan desde `public/adminprivado2026/`. Deploy: AWS Elastic Beanstalk
(posible multi-instancia → Redis para socket.io adapter, rate-limits y locks).
Secrets desde AWS SSM cargados async en el bootstrap (final de server.js).

## 2. Modelos de datos y relaciones (`src/models/`)

Todos los modelos canónicos viven en `src/models/`. `config/database.js` los
re-exporta (NO los redefine, salvo **ExternalUser** y **UserActivity** que son
exclusivos suyos) y es el `connectDB` REAL que usa server.js (TTL de mensajes con
autorreparación de índice). `src/models/index.js` tiene OTRO connectDB con las
migraciones de índices de referidos — **NO se usa desde server.js** (solo exporta
modelos); sus migraciones corren únicamente si algo llamara a ese connectDB.

### Núcleo
- **User** — jugadores y staff. Claves: `id` (uuid string — casi todo el código usa
  `id`, NO `_id`), `username` + **`usernameLower`** (copia indexada para búsquedas
  case-insensitive; la mantiene un pre-save + backfill en cada arranque — ver
  `findUserByUsernameCI`), `password` (bcrypt vía pre-save), `role`, `phone` +
  **`phoneKey`** (clave normalizada para unicidad — quita país/0/9 AR), `phoneVerified`,
  `phoneVerificationPending` (bloquea SOLO retiros), `mustChangePassword` (bloquea casi
  todo vía authMiddleware), `tokenVersion` (revocación de sesiones), `isBlocked`/
  `blockReason`. **1girox:** `giroxUserId` (ID numérico del jugador — desde la v1.9 lo
  devuelve el propio `stats` y se persiste "gratis"; ya no bloquea nada, todo va por
  username), `giroxSyncStatus`
  (`pending|synced|linked|error|invalid_username|not_applicable`), `giroxSyncError`,
  `giroxPasswordSynced` (la clave local es bcrypt irrecuperable: los migrados se crearon
  con clave random y la real se replica en el próximo login). Campos `jugaygana*`
  (`jugayganaUserId/Username/SyncStatus/SyncError`) y `source:'jugaygana'` **se conservan
  intactos para poder revertir** — ya no se usan para operar. FCM: `fcmToken` legacy + `fcmTokens[]`
  (multi-dispositivo, `context:'standalone'` = PWA instalada). Atribución:
  `acquisitionCampaign/Source/Influencer/Utm`, `createdByEmployeeId`. Referidos:
  `referralCode`, `referredByUserId`. Meta: `metaFbc/metaFbp/landingUrl`.
  Anti-multicuenta: `registrationIp/UserAgent`. Panel: `tags[]`, `adminNotes`,
  `tagHistory`. **VIP:** `lifetimeWagered` (cache de la suma de VipWagerMonth, sólo se
  actualiza con `$max`), `vipLevel` (0 = sin nivel; NUNCA baja; se avanza recién
  DESPUÉS de acreditar el bono del nivel), `vipLevelUpdatedAt`. Otros:
  `installBonusClaimed`, `notificationPlan`, `notifMonthlyCounts`,
  `loginWithoutPassword`, `withdrawalAccount`, `pendingAccessCode`.
- **Transaction** — registro PERMANENTE (sin TTL). `type`: deposit|withdrawal|bonus|
  refund|transfer|referral_commission|fire_reward|rakeback|vip_levelup|roulette
  ('roulette' desde 2026-09-07: antes el premio de la ruleta no escribía
  Transaction). `metadata.creditedAs` ('bonus'|'deposit') guarda cómo salió el
  regalo de verdad en 1girox.
  `metadata.source` distingue regalos ('install_bonus','welcome_gift') y devoluciones
  ('payout_refund') que se EXCLUYEN de los reportes de carga real. **Fuente de toda la
  analítica.**
- **VipWagerMonth** — apostado de casino de un usuario en un mes calendario (ART).
  Base del acumulado VIP (`User.lifetimeWagered` = suma de estos buckets). Único por
  `userId+monthKey`; el motor SIEMPRE escribe con `$set` (nunca `$inc`) → recalcular
  es idempotente y multi-instancia-safe. `closed:true` = mes terminado y recalculado
  completo (no se vuelve a consultar a la plataforma).
- **Message** — chat. **TTL 3 días** (índice sobre `timestamp`, autorreparado en
  connectDB). `senderRole` define el lado; `adminOnly:true` = solo lo ven admins;
  `metadata.kind:'welcome'` = throttle de bienvenida.
- **ChatStatus** — estado de conversación (open/closed/payments/comunidad + category
  cargas/pagos). Se crea recién con ACTIVIDAD del usuario (welcome o primer mensaje),
  no al crear la cuenta. Lleva el reloj SLA (`pendingSince/Preview/Type`).
- **ChatDelay** — snapshot permanente de demoras de atención que superaron el umbral
  (sobrevive al TTL de Message). Umbrales: cargas 2min / pagos 30min (configurables).

### Plata / banco automático (hgcash + Finpro)
- **BankMovement** — cada movimiento que hgcash notifica por webhook (y, desde el #235, los
  de Finpro: `provider:'finpro'`, `movementId 'fp:…'`, `processedEvents`; sin `provider` =
  hgcash). `matchStatus`:
  pending→claiming→shadow_matched|auto_charged|manual_charged|needs_review|duplicate|
  error|ignored. Dedupe por `movementId` único. `accountKey` = perfil de cuenta (`a1`… hgcash,
  `f1`… Finpro). Campos nuevos #235: `fromKey`, `resolutionNote`, `outKind`, `payoutId`.
- **Comprobante** — cada imagen que la IA (Claude vision) clasificó como comprobante.
  `dedupeKey` (N° operación normalizado, descartando CBU/CUIT) + `imageHash` (SHA-256)
  para detectar reutilización. `bankMatchStatus` para la auto-carga.
- **HgcashCharge** — candado de idempotencia de la carga automática: índice único por
  `chargeKey` (coelsaCode) — la MISMA transferencia se acredita UNA sola vez entre
  instancias. Si la carga falla en 1girox, el registro se BORRA para permitir retry
  (el retry manda la misma `reference`, así que no puede duplicar del otro lado).
- **PendingPayout** — retiro self-service pendiente de que un agente confirme.
  `deductAtPay:true` (flujo actual) = las fichas se descuentan AL CONFIRMAR, no al
  solicitar. `debitConfirmed` = verificación anti-retiro-fantasma (el saldo tiene que
  haber bajado de verdad). `status`: pending_review→paying→paid|failed|cancelled.
  Banco que pagó: `paidVia` (`hgcash` | `finpro` | `other_bank` | `dismissed`) + la cuenta
  (`hgAccountKey` / `fpAccountKey`). Finpro (#235): `fpProcessId`, `fpTransactionId`,
  `fpCoelsaId`, `fpAccepted` (true/false/null = sin respuesta) y `hgSendUnknown` (§11).
- **Comprobante** suma `finproVerifyStatus` / `finproVerify` (verificación contra Finpro, §11.3).

### Captación / marketing
- **Campaign** — publicista/pauta. `code` inmutable (va en la URL). **`giroxApiKey`**
  (`select:false`, texto plano, formato `pk_...`) = la cuenta del publicista en 1girox:
  una key sola reemplaza al par usuario+contraseña de sub-agente que había en JUGAYGANA
  (la jerarquía la define la key). **`hasGiroxKey`** es el espejo booleano SIN
  select:false para que el listado del panel muestre el badge sin traer el secreto —
  mantenerlo en sincronía en TODOS los caminos que escriben o limpian la key. Los campos
  `jugayganaUsername/jugayganaPassword` quedan para revertir. También `influencers[]`
  (lista fija para sub-atribución analítica).
  **⚠️ RUTEO POR DUEÑO (2026-08-05):** la key MASTER NO ve por Partner API a los
  jugadores creados bajo un sub-agente. `User.giroxOwnerCampaign` marca la campaña
  dueña (se setea en el alta del publisher_admin con key OK) y `giroxService` firma
  TODAS las operaciones de ese jugador con la key de esa campaña (keyResolver
  inyectado desde server.js, cache 60s; el batch de stats se agrupa por key).
  Consecuencia: las cargas a esos jugadores salen del SALDO del sub-agente en
  1girox — mantenerlos fondeados.
- **CampaignClick** (TTL 90 días), **InfluencerStory** (placement con costo; la
  atribución de registros es por VENTANA HORARIA calculada a demanda en
  publisherAnalyticsService).
- **Referral**: ReferralEvent (atribución, 1 por referido), ReferralCommission
  (cálculo por período `YYYY-MM`, con liquidación INCREMENTAL/delta —
  `settledOwnerRevenue`), ReferralPayout (pagos, soporta múltiples por período).

### Notificaciones / retención
- **NotificationRule** (+ Suggestion con approval-gate 48h, + NotificationHistory con
  tracking de ROI), **NotifTemplate** (tipos: invitacion|regalo|reembolso — bono_50/100
  ELIMINADOS), **ScheduledNotif** (once/daily/weekly, worker cada 60s), **PromoBonus**
  (bono de carga vigente ≤30%, 1 sola carga, cap de LECTURA a 30% en
  `_getActivePromoBonus` — los bonos de LOTE `sourceRuleCode:'lote'` están EXENTOS
  del cap y pueden ser de $ FIJO vía `montoFijoARS`), **BonusStrategyConfig** +
  **StrategyEnrollment** (estrategia por voto de encuesta — APAGADA),
  **EncuestaVote/EncuestaFire** (motor encuesta — bonos apagados),
  **InactividadFire** (motor inactivos — APAGADO).
- **NotifBatch** (2026-08-10) — LOTE de notificaciones con regalo enviado por un
  agente (roles admin|depositor; withdrawer solo lee el historial): audiencia
  (`audienceType`: 'list' usernames pegados / 'inactive' sin login ≥ N días con
  cupo opcional, los más recientes primero / 'all' lote completo — tope de
  sanidad 20k) + regalo (`percent` próxima carga o `fixed` $) + `validHours`
  (1-168). **El envío lo hace un MOTOR reanudable** (`_processNotifBatchQueue`,
  cron 45s + kick al crear): cada destinatario arranca `delivery:null` y se
  procesa con CLAIM ATÓMICO ($elemMatch delivery:null → 'sending' via
  findOneAndUpdate con proyección posicional) → deploy/reinicio a mitad de lote
  se retoma solo ('sending' colgado >10 min se recupera) y dos instancias EB
  nunca duplican a nadie. El PromoBonus del modo window también lo crea el
  motor (idempotente por promoBonusId). `sendDone:true` cuando no quedan
  pendientes.
  Modo **'code'**: el código (uppercase, exclusivo del lote, sin colisión con el
  código de bienvenida ni con otro lote activo) se canjea en la PWA por el MISMO
  endpoint `/api/community-code/claim` (los lotes se chequean PRIMERO vía
  `_tryClaimNotifBatchCode`; quien no está en el lote recibe "código no válido").
  Modo **'window'**: el bono se activa a todos al enviar. El bono es un
  **PromoBonus** con `expiresAt` del lote → cartel verde del chat + "Marcar usado"
  existentes — **EXCEPTO fichas (`fixed`)**, que SIEMPRE se acreditan
  automáticas como bono girox (por código: al canjear; por tiempo: al enviar,
  las acredita el motor) vía `_creditNotifBatchGift` (`creditUserBalance` con
  `multiplier=rolloverX` del lote validado contra `bonus.multipliers`;
  reference idempotente `vip-nbatch-{batchId}-{userId}`; auto-claim v1.7;
  Transaction `source:'notif_batch'`). **Candados anti-abuso** en toda
  acreditación: topes por usuario cruzando lotes (3 créditos/24h,
  $300k/7d — constantes `NOTIF_BATCH_USER_MAX_*`) → bloqueo + ALERTA URGENTE
  (log ERROR, nota admin-only, socket `security_alert` → toast rojo en el
  panel); guard bono-sobre-bono; fallos transitorios reintentan solos (el
  recipient queda 'sending' y vence a los 10 min); lo no acreditado queda en
  `recipients[].creditError`. **Código PÚBLICO** (`isPublic:true`,
  `audienceType:'public'`): sin destinatarios ni envío (se sube a Telegram/
  redes a mano) — CUALQUIER role:user canjea una vez (append atómico a
  recipients con cupo opcional `maxClaims` vía `$expr $size`), misma mecánica
  de regalo y topes. Envío: Message de chat + `sendPushIfOffline` por destinatario, EN
  SEGUNDO PLANO (la respuesta HTTP no espera); la entrega queda en
  `recipients[].delivery` ('socket'|'push'|'none'|'error') y el canal en
  `recipients[].channel` ('app'|'browser'|'none', misma clasificación que el badge
  del chat). Endpoints: `POST /api/admin/notif-batches` (+ `/preview`),
  `GET /api/admin/notif-batches` (+ `/:id` con estado del bono por usuario, leído
  del PromoBonus). Panel: cards "🎁 Lote con regalo" y "📤 Lotes enviados" en
  Notificaciones. El depósito con bonus marca el PromoBonus activo como usado
  automáticamente (ya existía), aplica también a los de lote.
- **Lotes con regalo — réplica #172/#173 del gemelo (2026-09-30, #212):** `NotifBatch.useHours`
  (default 24): en modo 'code' con %, el PromoBonus vence a `canje + useHours` (en 'window'
  sigue el `expiresAt` del lote). El % de lote lo aplica `resolveAutoBonus` con el tope de
  `bonusCap` vía `_loteBonusAmount`; `_loteCapTxt` arma " (X% hasta $20.000, el resto al
  20%)" para la nota interna, el texto al cliente (`_giftLabelOf`) y el cartel verde del
  chat (`capTxt` de `GET /api/admin/promo-bonus`). `PromoBonus.usesCount/usesTotalBonus`
  registran la carga que lo usó (los setea `settle()` al aplicar, `revert()` los limpia) y
  alimentan el resumen por lote: `GET /api/admin/notif-batches` (usados/activos/vencidos/
  bonoTotal) y `GET /:id` (vencimiento lazy + `outcome` used|active|expired|cancelled +
  `summary`). Código ajeno a la lista → "Este código no es para tu cuenta". ⚠️ Acá NO hay
  `applyMode`/franja horaria (`_inDailyWindow`) como en el gemelo: el % de lote es siempre
  automático desde #210.
- **DailyRouletteSpin** — 1 giro/día (índices únicos userId+dateKey y
  username+dateKey). Auto-crédito en 1girox; `credit_failed` → retry desde panel.
  v2 (2026-09-18): `prizeType` cash|percent|none, `prizePct`, `rolloverX`, status
  `percent_pending`. Los premios viven en `Config['dailyRoulette']` (panel). El % ganado
  queda en `User.dailyRoulettePendingPct/Label/WonAt` hasta que lo consume una carga.
- **CashbackClaim** (2026-09-11) — reclamo del **reembolso ACUMULATIVO de por vida**
  (ESPEC-REEMBOLSO-1GIROX §3/§4, ver §5). Índice ÚNICO `userId+dateKey+seq` (**no
  quitar**): el reintento tras un fallo reusa el `seq` → misma reference
  `vip-cbk-<userId>-<día>-<seq>` → la plataforma dedupe. `status` pending|credited
  (los pending cuentan como cobrado), `creditedAs` bonus|deposit. En **User** viven
  `cashbackAnchorAt` / `cashbackCarryNet` / `cashbackCarryGranted`: acumulador
  PLEGADO del neto de por vida (la API admite 92 días por consulta: tramo vivo > 85
  días → se consolidan 60 en el carry con update atómico condicionado al ancla).
- **Datos 2.0** (2026-08-10, sin modelo nuevo): `GET /api/admin/datos2?days=7..90`
  — análisis por COHORTES: cada día ART es la camada de Users registrados ese
  día; por camada: % con 1+/2+/3+ cargas reales (type deposit sin
  payout_refund), $ depositado, $/nuevo y retención D1/3/7/14/30 (última carga
  ≥ x días post-registro; cohortes sin esa edad → null, el panel muestra "—")
  + breakdown por `acquisitionCampaign` (pauta) vs creados-por-agente vs
  orgánico. Sección "📊 Datos 2.0" del panel (`loadDatos2`, admin.js). Distinta
  de "Datos" (métricas del período) y de publisherAnalytics (por publicista).
- **Review** (1 por user, moderada), **OtpCode** (TTL 5 min, hash bcrypt, 3 intentos),
  **FbAdsWebhookQueue** (cola de reintentos al sistema externo fb-ads),
  **RefundClaim** (índice único userId+type+periodKey contra doble cobro),
  **FireStreak** (racha fueguito + premios pendientes), **Config** (key/value: cbu,
  hgcash, refundPercents, fireMilestones, flags de migración one-shot, etc.),
  **Command** (comandos `/...` y mensajes automáticos `/sys_*`, `isSystem:true`).

## 3. Ciclo de request / autenticación / roles

- `authMiddleware` (server.js ~L2497): JWT del header `Authorization: Bearer` o de la
  cookie httpOnly `admin_api_session` (el panel usa cookie). Valida firma HS256, busca
  el User por `id` con select mínimo (`AUTH_USER_FIELDS` — ⚠️ si un chequeo nuevo
  necesita otro campo, sumarlo ahí), chequea isActive/isBlocked/`tokenVersion`.
  publisher_admin: lockdown contra `PUBLISHER_ADMIN_ALLOWED_PATHS`. mustChangePassword:
  solo deja pasar `MUST_CHANGE_PASSWORD_ALLOWED_PATHS` (admins se auto-limpian).
- Middlewares de rol: `adminMiddleware` (admin/depositor/withdrawer/comunidad),
  `depositorMiddleware` (admin/depositor/comunidad), `withdrawerMiddleware`
  (admin/withdrawer), `publisherAdminMiddleware`. Acciones sensibles re-chequean
  `req.user.role === 'admin'` explícito (patrón obligatorio — ver #80).
- **DUEÑO (#221, 2026-10-20):** no es un rol, es la marca `User.isOwner:true` sobre un
  admin general (`req.user.isOwner` se lee fresco en authMiddleware). TODO lo de
  PUBLICIDAD (campañas/publicistas, cuentas publicistas, dashboard de publicistas,
  influencers, `change-influencer`) lleva `ownerMiddleware` (403 `OWNER_ONLY`) y el
  nombre del publicista se vacía con `stripPublicity` en conversaciones y ficha para el
  staff sin permiso; Datos 2.0 omite las filas por campaña. `canSeePublicity(reqUser)` =
  dueño, o admin general **mientras no haya ningún dueño marcado** (arranque sin SSM:
  cualquier admin general marca al primero desde COMANDOS → card "👑 Dueños"; después
  solo un dueño gestiona dueños y nunca se quita al último). Endpoints
  `GET/POST/DELETE /api/admin/owners[/:userId]`. `/api/admin/me` y el login mandan
  `isOwner / canSeePublicity / ownersConfigured`; el panel oculta los 3 ítems del sidebar
  y `switchSection` los rechaza.
- **Seguridad interna (#231, réplica BUFFALOGIROX #245/#245b/#245c/#246/#247/#248):** cambiar claves (`/api/admin/change-password`,
  `reset-password`, `PUT /api/users/:id`) = SOLO admin general (`_isGeneralAdminReq`: rol admin); `verify-phone` sobre staff también. El
  staff NO entra por SMS, código temporal ni recupera la clave por SMS, y `/api/auth/change-password(/pending)` lo rechaza (usa
  `change-own-password`, pide la actual). Crear usuarios = admin/depositor. **`StaffAudit`** (permanente): `_staffAuditMiddleware` (global,
  justo después de `isAdminRole`) registra toda escritura en `/api/*` de staff (body saneado con `_auditSafeBody`), `_auditStaffLogin` los
  ingresos (IP nueva / compartida / mismo dispositivo → Telegram vía `telegramAlertService`, si está `TELEGRAM_ALERT_*`), `_auditPasswordChange`
  quién→quién. IP = `_reqIp`/`_reqIpInfo` (x-forwarded-for de DERECHA a izquierda salteando internas; `cf-connecting-ip` solo si el salto es
  de Cloudflare — nunca tomar la 1ª de XFF: la inventa el cliente). **Huella:** el panel manda `X-Device-Id`/`X-Device-Fp` en todo fetch a
  `/api/` (wrapper de `window.fetch` al principio de admin.js) → `StaffAudit.deviceId/fp` (`_reqDevice`); `/security/staff` devuelve
  `sharedIps` y `sharedDevices`. Panel 🛡️ Seguridad + `/api/admin/security/*` (`_secOnly`) = **solo el dueño de Seguridad**:
  `_isPanelOwnerUser` = rol admin con `username` en `PANEL_OWNER` de SSM (varios por coma; sin valor nadie). Login y `/api/admin/me` mandan
  **`isPanelOwner`** — ⚠️ distinto de `isOwner` (= dueño de PUBLICIDAD, #221): no mezclarlos.
- **Rol `cajero` (#234, réplica PICAROJA #1126):** cargas + retiros en una sola cuenta = la UNIÓN de depositor y withdrawer (pasa
  `depositorMiddleware` y `withdrawerMiddleware`, está en `ADMIN_ROLES`). Chats: abiertos/cerrados/pagos, no comunidad. Columna propia en
  las tablas de 🛡️ Seguridad. ⚠️ Lista de roles NUEVA que incluya depositor o withdrawer ⇒ sumar `'cajero'` (si no, el cajero queda afuera).
- **Qué ve / qué puede hacer cada tipo de admin (#233, réplica BUFFALOGIROX #249/#250):** lo edita solo el dueño de Seguridad en
  🛡️ Seguridad (`GET/PUT /api/admin/security/permissions`). **Secciones:** `Config['staffSectionAccess']` { admin|depositor|withdrawer|
  comunidad: [ocultas] } (solo resta respecto de `_staffBaseSections`) → `_staffSectionGuard` global (antes de todas las rutas) le da 403
  `SECTION_HIDDEN` a las rutas de la sección según `STAFF_SECTION_API` ([prefijo, `all` | `write` = solo escrituras | `exact` = ese path]).
  **Acciones:** `STAFF_ACTIONS` + `Config['staffActionPerms']` → `_canDo(u, acción)`; claves vía `_pwdChangeDenied` (cliente→`pwd_client`,
  admin→`pwd_admin`, resto→`pwd_staff`; la del dueño de Seguridad solo otro dueño); plata con `_capMw` (solo se puede quitar). Login y
  `/api/admin/me` mandan `hiddenSections` y `perms`; el panel usa `can()` y `_applyHiddenSections`. Caches de 15 s.
- **`src/middlewares/auth.js` es OTRO sistema de auth** (access 15m + refresh 7d,
  blacklist EN MEMORIA no compartida entre instancias) usado SOLO por las rutas de
  referidos. Lazy getters de JWT_SECRET (SSM carga después del require).
- Secrets: `loadSecretsFromSSM()` en el bootstrap async → NUNCA leer secrets al
  require; leerlos en runtime.
- Cookies admin: `admin_session` (Path=/adminprivado2026) + `admin_api_session`
  (Path=/api), 8h, SameSite=Strict. `GET /api/admin/me` revalida la cookie contra DB
  y devuelve un token fresco para Socket.IO.
- Rate limiting: `generalLimiter` 300/min (keyed por cookie de sesión admin o IP; en
  memoria), `authLimiter` 10/min y `sensitiveLimiter` 10/15min (Redis compartido con
  fallback a memoria — `RedisBackedRateStore`), `smsIpLimiter`/`bulkSmsIpLimiter`/
  `registerIpLimiter` (Redis INCR+EXPIRE con fallback), `platformSessionLimiter`
  (SSO al casino: 20 cada 5 min **por userId, no por IP** — con el CGNAT de las
  telefónicas argentinas limitar por IP dejaría barrios enteros compartiendo cupo;
  además protege el presupuesto de 60 req/min de la Partner API).
- Socket.IO (~L7488): `authenticate` revalida contra DB (isActive/isBlocked/
  tokenVersion). Rooms: `admins`, `user_<id>`, `chat_<id>`. Maps `connectedUsers`/
  `connectedAdmins`. Entrega con ack-timeout 3s → fallback push FCM (socket fantasma).

## 4. Integración 1girox (Partner API + panel de reportes)

Migración hecha el **2026-07-31**. Los archivos de JUGAYGANA (`jugaygana.js`,
`jugaygana-movements.js`, `src/services/jugayganaService.js`,
`jugayganaPublisherSessions.js`, `referralRevenueService.js`,
`jugayganaUserLinkService.js`) **siguen en el repo pero NINGÚN código los importa** —
server.js los sacó de sus requires (~L428 hay una lápida explicando dónde vivían).
Quedan sólo para poder revertir; se borran más adelante. **No los uses para nada nuevo.**

### 4.1 Los módulos vivos

| Módulo | Usa | Para qué |
|---|---|---|
| `src/services/giroxService.js` | server.js (`girox.*`), migración | **Cliente ÚNICO de la Partner API.** Altas (`createPlatformUser`, `syncUserToPlatform`), consulta (`getUserInfoByName`, `getUserBalance(WithRetry)`), credenciales (`validateCredentials`, `changeUserPassword`), SSO (`createSession`) y plata (`depositToUser`, `withdrawFromUser`, `creditUserBalance`). Auth por header `X-Api-Key`. Rate limit + reintentos propios. |
| `src/services/giroxUserLinkService.js` | reembolsos, referidos | `resolveGiroxUserId(userId, username)` — lee `User.giroxUserId` y, si falta, lo backfillea al vuelo (match EXACTO del nombre, doble verificación). (🪦 `giroxReportsService.js` — el que scrapeaba netwin del PANEL — se ELIMINÓ el 2026-07-31 con la v1.9: el netwin sale de `getPlayerStats` de la Partner API, ver §4.6.) |
| `src/services/giroxPublisherKeys.js` | publisher_admin create-user, panel | Alta de jugadores con la **API key de la campaña** (`Campaign.giroxApiKey`). `createUserAsPublisher`, `testKey`. `invalidateSession()` quedó como **no-op** (no hay sesiones que tirar). |
| `src/utils/periodRanges.js` | reembolsos, fueguito | Rangos hoy/semana pasada/mes pasado en hora Argentina. Eran funciones de `jugaygana.js`; son PURAS y se movieron acá para que el cliente viejo se pueda borrar. (La de "ayer" se eliminó junto con el reembolso diario, 2026-08-07.) **No tocar los strings de fecha: alimentan los `periodKey` de RefundClaim.** |
| `scripts/migrate-users-to-girox.js` | one-shot manual | Migración de la base de usuarios (ver §4.7). |

### 4.2 Qué DESAPARECIÓ (el doc viejo insistía con estas cosas)

- ❌ **Los ×100 de centavos.** 1girox trabaja en **PESOS** (admite 2 decimales).
  Multiplicar por 100 en cualquier lado sería cargar 100 veces de más.
- ❌ **Las 4 sesiones independientes / `ensureSession` / mutex de login / pool por
  publicista.** No hay login: la auth es un header `X-Api-Key` fijo. No hay token que
  venza ni sesión que invalidar → un cambio de key desde el panel tiene efecto
  inmediato en TODAS las instancias (con JUGAYGANA cada instancia de EB cacheaba su
  propio pool y sólo se invalidaba la que atendía el PUT: era un bug real).
- ❌ **El HTML de Cloudflare.** La Partner API responde JSON siempre (se pide con
  `Accept: application/json`). Ya no hace falta `isHtmlBlocked()` ni el tri-estado
  found/not_found/error de `lookupUserOrError`. **Ojo:** el PANEL de reportes SÍ está
  detrás de Cloudflare y su cliente conserva la detección de HTML.
- ❌ **`jugayganaUserId` como llave de las operaciones de plata.** Todo va por
  `username`. El ID numérico ahora sólo existe para los REPORTES (ver §4.6).

### 4.3 Rate limit — 60 req/min POR KEY ⚠️ y POR INSTANCIA

La Partner API permite **60 requests por minuto POR API KEY** (confirmado por
soporte de 1girox, 2026-08-15; prometieron subirlo a 180) y devuelve 429 al
pasarse. `giroxService` tiene un limitador local de ventana deslizante **por
key**: `GIROX_MAX_RPM` (default **55**) por cada key usada (master, consultas,
publicistas). Si hay que esperar más de 30s por un lugar en la ventana, falla
rápido con `rate_limited_local` en vez de colgar la request.

**Pool de keys de consultas (`GIROX_API_KEY_CONSULTAS`, opcional, 2026-08-15):**
una o VARIAS keys del MISMO agente que la master, separadas por coma. Si están,
las lecturas de stats (`getPlayerStats` / `getPlayersStatsBatch` → reembolsos,
VIP, referidos, datos) que irían por la master firman con la key del pool con
más lugar libre en el minuto (`_pickReadsKey`), y el tráfico de fondo no
compite con cargas/retiros/SSO. Sin la env, todo va por la master como
siempre. Las keys de PUBLICISTA no se reemplazan nunca (cada una es la única
que ve a sus jugadores).

Como la plataforma puede tener límites DISTINTOS por key (2026-08-15: subió a
180 solo algunas), cada entrada acepta sufijo **`:rpm`** con su techo local
POR INSTANCIA — ej. `pk_aaa:90,pk_bbb:30` (regla: límite de esa key ÷ N
instancias). Sin sufijo, usa `GIROX_MAX_RPM` (el techo de la master). Las keys
de PUBLICISTA tienen techo propio `GIROX_PUBLISHER_MAX_RPM` (default 30 =
60÷2 instancias) — no heredan el de la master, que desde 2026-08-15 corre en
180/min (GIROX_MAX_RPM=90). Un publicista puntual con más volumen puede tener
su override con `GIROX_PUBLISHER_KEY_RPM` (`pk_x:90,...`, 2026-08-16). La
radiografía del boot muestra todo:
`[girox] config: … keys consultas cargadas: 2 (techos 30, 30/min) ·
GIROX_MAX_RPM=90 · publicistas=30 (default)/min · cache jugador=8000ms`.

**Cache corto de saldo (2026-08-16):** `getUserInfoByName` (por donde pasan
TODAS las lecturas de saldo — `getUserBalance` la usa) tiene un cache por
username (`GIROX_PLAYER_CACHE_MS`, default 8s) + coalescing de llamadas en
vuelo. Sin esto, el poll de saldo de la PWA (cada 90s por usuario) + los guards
de bono + el status saturaban la key del publicista (30/min) — era la causa
raíz del lag. Solo cachea lecturas exitosas; se invalida en cada operación de
plata del usuario (deposit/withdraw/bonus/claim), así toda lectura post-cambio
es fresca. El DÉBITO real lo valida girox server-side; el cache es solo lectura.

⚠️ **El limitador local es POR PROCESO.** En AWS EB con N instancias el techo
real es N×GIROX_MAX_RPM por key, así que el 429 sigue siendo posible. Por eso
además se reintenta respetando el header `Retry-After`. Con 2 instancias,
`GIROX_MAX_RPM` = (límite por key)/2: **30** con el límite actual de 60, **90**
si lo suben a 180.

La misma cuota la comparte el script de migración: mientras corre, producción
sigue pidiendo saldos, cargas y retiros contra el mismo cupo de la master.

### 4.4 Idempotencia por `reference` — LA REGLA DE ORO

Cada operación de plata (deposit / withdraw / bonus) lleva una `reference` de hasta
**100 caracteres** que es su llave de idempotencia. Si se repite, 1girox NO vuelve a
mover plata: responde `duplicate:true` con los datos de la operación original.

**Regla de oro: ante timeout o error de red, reintentar SIEMPRE con la MISMA
reference.** Nunca generar una nueva para el mismo pago.

Una reference mal elegida rompe plata **en las dos direcciones**:
- Si **se repite entre operaciones distintas** → la segunda vuelve `duplicate:true` y
  el cliente **NO cobra** (parece exitosa: hay que mirar el flag).
- Si **cambia entre reintentos del mismo pago** → se paga **dos veces**.

Corolario: la reference tiene que salir de algo **estable y persistido** (un id de
Transaction generado ANTES de llamar, el periodKey del reembolso, el id del movimiento
bancario). `giroxService` genera una al vuelo si no se le pasa ninguna, pero **loguea
un warning**: eso cubre sólo los reintentos internos de esa llamada, no un reintento
del usuario o del agente.

Prefijos en uso hoy:

| Prefijo | Flujo | De dónde sale |
|---|---|---|
| `vip-dep-<txId>` | Carga manual del agente | uuid generado antes de llamar y reusado como `Transaction.id` |
| `vip-depbonus-<txId>` | Bonificación de esa misma carga | ídem (Transaction del bonus) |
| `vip-wd-<txId>` | Retiro manual del agente | ídem |
| `vip-sdep-<uuid>` | `POST /api/movements/deposit` (self-service) | uuid al vuelo |
| `vip-swd-<uuid>` | `POST /api/movements/withdraw` (self-service) | uuid al vuelo ⚠️ sin persistir: no protege contra un reintento del cliente |
| `vip-bonus-<txId>` | Bono manual desde el panel | uuid reusado como Transaction.id |
| `vip-rf-<periodKey>-<userId>` | Reembolsos | **derivada del PERÍODO, no del RefundClaim.id** (ver abajo) |
| `vip-hg-<coelsa\|movementId>` | Auto-carga hgcash | identificador del MOVIMIENTO bancario (el mismo `chargeKey` del candado) |
| `vip-roulette-<spinId>` | Premio de ruleta | id del DailyRouletteSpin |
| `vip-fire-<userId>-d<día>-<fecha>` | Premio de fueguito | userId + hito + día ART |
| `vip-install-<userId>` | Bono instalación $5.000 | userId (una sola vez en la vida) |
| `vip-payout-<payoutId>` | Débito al confirmar un retiro | PendingPayout.id |
| `vip-payoutref-<payoutId>` (+ `-chips-` / `-bonus-`) | Devolución de retiro rechazado | PendingPayout.id |
| `vip-refcom-<payoutId>` | Comisión de referidos | ReferralPayout.id (uuid persistido en Mongo ANTES de llamar; si un intento anterior quedó pending/failed se REUSA el documento ⇒ misma reference) |
| `vip-lvl-<userId>-<idx>` | Bono por alcanzar un nivel VIP | userId + índice del nivel (cada nivel se paga UNA vez en la vida; por eso NO se pueden reordenar los idx de vipLevels.js) |
| `vip-rake-<fromDateStr>-<userId>` | Rakeback semanal VIP | lunes de la semana reclamada + userId (derivada del PERÍODO, igual que los reembolsos y por el mismo motivo) |
| `vip-welcome-<userId>` | Bono sorpresa del código de bienvenida (tipo cash) | userId (uno por cuenta para siempre, como el de instalación) |
| `vip-cbk-<userId>-<día>-<seq>` | Reembolso ACUMULATIVO de por vida | userId + día ART + `seq` del índice único de CashbackClaim (un fallo borra el doc y el reintento recalcula el MISMO seq ⇒ misma reference) |

⚠️ **Por qué la del reembolso sale del período y no del id del claim** (`_refundReference`,
server.js ~L6086): si la acreditación falla, el handler BORRA el RefundClaim para que el
usuario pueda reintentar, y el reintento genera un id nuevo. Con una reference derivada
de ese id, un fallo FALSO (se acreditó pero se perdió la respuesta por timeout) pagaría
DOS VECES. Derivándola del `periodKey` (que ya es único por usuario+tipo+período), el
reintento manda la misma reference y la plataforma responde `duplicate:true`.

### 4.5 Rollover y bonos ACTIVOS en la plataforma

1girox tiene el feature "Rollover y Bonos" **activo**. Consecuencias:

- **Los retiros se validan contra `wagering.available`, NO contra `balance`.** El
  jugador puede tener saldo que todavía no puede retirar (objetivo de apuestas
  pendiente). `getUserBalance` devuelve `balance`, `available`, `locked`, `bonusLocked`.
  Validar contra `balance` ⇒ la plataforma rechaza con `rollover_locked` y queda un
  retiro colgado en el panel. El confirm de payouts (~L12898) ya usa `available`.
- **REGALOS = BONO 0 "regalo directo" (2026-09-07, Partner API v1.10+ — manual
  v1.15 §2.9/§2.12 en `docs/PARTNER-APIv1.15.pdf`).** `creditUserBalance` SIN
  `opts.multiplier` (reembolsos, ruleta, rakeback, bono de nivel VIP, comisiones
  de referidos, bono de instalación, parte "bonus" de una devolución) va por
  `POST /players/{u}/bonus` con `multiplier: 0`: disponible/RETIRABLE al
  instante, sin reclamo, NO pisa el bono en curso, y en el panel de 1girox
  figura como **Bono** (antes iba por `/deposit` y todo aparecía como "Carga").
  **Precheck** contra GET /config (bonos/standalone habilitados, 0 ∈
  bonus.multipliers, monto dentro de fixed_min/fixed_max) + **fallback
  automático a depósito libre con la MISMA reference** en rechazos de negocio
  (422 / feature_disabled / bonus_out_of_range / player_not_found — la
  plataforma no movió plata); errores transitorios se devuelven al caller
  (reintenta con la misma reference). Cinturón `_claimOwnGiftIfLocked`: si el
  regalo quedara "a reclamar", se reclama SOLO ese requirement_id (nunca
  claim-all). El resultado trae `creditedAs: 'bonus'|'deposit'`. **Kill switch:**
  `GIROX_GIFT_AS_BONUS=0` → todo vuelve a depósito libre.
  🪦 La regla vieja "NO usar /bonus, queda a reclamar" valió solo entre la v1.7
  y la v1.10 (2026-07-31 → 2026-08-03).
  **FUEGUITO:** rollover 0 → regalo directo; rollover >0 → **`/bonus` con ese
  multiplier** (`_creditFireReward`, server.js): bloqueado hasta apostar
  multiplier × premio y, con claim_required, el jugador lo libera tocando el
  regalito del casino al completar el objetivo. Condiciones: mult ∈
  bonus.multipliers (el POST de fire-milestones lo valida), monto en
  fixed_min/max y jugador SIN bono activo (leído `fresh`; otorgar otro lo
  PISARÍA) — si algo falla, cae al DEPÓSITO CON multiplier de antes (mismo
  candado, figura como Carga, warn `[FIRE_REWARD]`). El viejo requisito de
  cargas (milestone.requireDeposits) sigue sin chequearse.
  **La devolución de retiro rechazado (vip-payoutref-*) SIGUE por depósito**:
  no es un regalo, es plata real que vuelve.
  **`creditGift(username, amount, {description, reference, rolloverX})`**
  (2026-09-11, giroxService): regalo CON rollover genérico. rolloverX 0 →
  `creditUserBalance` (bono 0). rolloverX > 0 → `/bonus` con ese multiplier
  tras precheck (config) + lectura FRESCA del jugador: con bono activo (> $50
  bloqueado o a reclamar) cae a DEPÓSITO con `wagering.multiplier` (misma
  reference — no le pisa el bono); rechazo de negocio → depósito; transitorio
  → se devuelve al caller. Lo usa el reembolso acumulativo. (El fueguito sigue
  con `_creditFireReward`, misma lógica.)
  ⚠️ **Lo de "con bono activo cae a DEPÓSITO" de los dos párrafos de arriba quedó
  viejo desde el #238 — ver el punto siguiente.**
- **REGALO A UN JUGADOR CON BONO ACTIVO → se UNIFICA (#238, 2026-11-25, réplica
  #236–#239 de CARGASGIROXactivo).** El depósito con rollover figura como "Carga"
  en 1girox y descuadraba el cierre. Ahora `creditGift` (rollover > 0), tras el
  precheck de GET /config y la lectura FRESCA del jugador:
  - sin bono activo (o resto ≤ $50) → `/bonus` normal por el monto del regalo;
  - **bono activo (`bonus_locked` > $50) y nada "a reclamar" → UN bono nuevo por
    `bonus_locked + regalo`** con el rollover vigente y la MISMA reference (1girox
    debita el resto del viejo: "Cancelación de bono"). El resultado trae
    `mergedOld`, `mergedTotal`, `giftAmount`; **la contabilidad local usa siempre
    el monto del regalo**, nunca `mergedTotal`;
  - no se puede unificar (`claimable_total > 0`, total > `fixed_max`, monto fuera
    de rango, bono suelto apagado, config o jugador ilegibles, rechazo de negocio)
    → DEPÓSITO con rollover, con la descripción `BONO (contar como BONO, NO como
    carga): … — sale como depósito por una limitación de la API de 1girox`
    (`_giftAsDepositDesc`; también en el depósito libre del regalo directo);
  - error transitorio → se devuelve tal cual (nunca se cambia de vía).
  **Modo** en `Config['bonusRolloverGlobal'].fallback` = `'merge'` (default) |
  `'deposit'` (lo de antes) | `'bonus0'` (bono sin rollover), radios en la card
  "🎯 Rollover GLOBAL de bonos"; server.js lo inyecta con
  `girox.setGiftFallbackResolver` y vale aunque el rollover global esté apagado.
  **Control:** si el saldo de la respuesta subió más que regalo + máx($100, 50%
  del bono viejo) ⇒ `girox.setGiftMergeAnomalyHook` → la Config vuelve sola a
  `'deposit'` (`mergeOffAt/mergeOffWhy`), log `[gift-merge]` y Telegram.
  **`_creditFireReward` delega en `creditGift`** (ya no hay copia de la lógica en
  server.js; el piso del guard del fueguito pasó de $0 a $50).
  **Marca local:** `_giftMeta(r)` / `_giftMetaFields(r)` (server.js) →
  `Transaction.metadata.creditedAs:'deposit'` + `giftFallback`, o
  `creditedAs:'bonus'` + `mergedBonus`. `GET /api/admin/transactions` suma
  `summary.giftsAsDeposit(+Count)` y `summary.mergedBonus(+Count)` (tarjetas
  "Regalos que 1girox muestra como Carga" y "Bonos anteriores unificados").
  **Descripción hacia 1girox:** toda acreditación manda un texto que empieza con
  el TIPO en mayúsculas (REEMBOLSO / REEMBOLSO EN VIVO / REGALO — … / BONO … /
  COMISIÓN de referidos / DEVOLUCIÓN …); la descripción de la Transaction local y
  lo que lee el cliente no cambian. Test: `node scripts/test-gift-fallback.js`.
  NO probado contra 1girox real (ver WORKLOG #238: qué mirar en el primer caso).
  Con `opts.multiplier` explícito (Bonificación del panel, welcome code cash,
  lotes): `/bonus` ESTRICTO sin fallback (un rechazo se ve como error). ⚠️ Ojo
  con "bono sobre bono": un bono con rollover a quien ya tiene uno activo PISA
  el anterior y le debita lo que le quedaba.
- **ROLLOVER GLOBAL de bonos (#220, 2026-10-19, réplica #278 de PAUTANUEVAsantino):**
  `Config['bonusRolloverGlobal'] = {enabled, x, fallback}` (default **APAGADO**, x3; `fallback` = #238, ver arriba; opciones
  0/2/3/5/10; `GET/POST /api/admin/bonus-rollover`; card "🎯 Rollover GLOBAL de bonos"
  en COMANDOS). `getGlobalBonusRollover()` (server.js) valida `x` contra
  `bonus.multipliers` de la plataforma: no permitido ⇒ el siguiente permitido hacia
  arriba (`effective`/`snapped`). server.js inyecta `girox.setRolloverResolver` (como el
  keyResolver) y giroxService lo aplica en: `creditGift` (pisa `rolloverX`),
  `creditUserBalance` con `multiplier` (pisa) **y en el regalo directo** (con global
  > 0 el bono 0 pasa por `creditGift` con ese x — por eso reembolsos, rakeback y nivel
  VIP también lo reciben), y `bonus_multiplier` de `depositToUser` cuando la carga lleva
  bono nuestro. **`ignoreGlobalRollover:true` lo evita**: comisiones de referidos y
  devolución de retiro rechazado (no son bonos). Los resultados traen `rolloverApplied`.
  `applyGlobalRollover(x)` en server.js para lo que se muestra/registra (status cashback,
  fueguito, ruleta `_prizesPublicEff` + `DailyRouletteSpin.rolloverX`, lotes, código,
  respuestas de reembolso/rakeback). Apagado ⇒ cada flujo con su rollover propio, sin
  migración. `getGiroxBonusMultiplier()` devuelve el global si está encendido.
- `depositToUser` acepta `wagering` opcional (`multiplier`, `bonus_percent`,
  `bonus_amount`, `bonus_multiplier`). Caso raro documentado: la carga se acredita pero
  el bono falla (`wagering.bonus.status === 'failed'`) → se marca `bonusFailed` y se
  loguea en ERROR. **No reintentar el depósito completo** (la reference devolvería
  duplicate): escalar a soporte de 1girox.

### 4.6 Stats por jugador — netwin y apostado (Partner API v1.8/v1.9)

**Actualizado 2026-08-03.** Desde la v1.8/v1.9 (2026-07-31, WORKLOG #101) los stats
salen de la MISMA Partner API, con la misma `X-Api-Key` y por **username**:

- `GET /players/{username}/stats?from&to` → `girox.getPlayerStats()`.
- `POST /players/stats/batch` (hasta **100 usuarios** por request) →
  `girox.getPlayersStatsBatch()`. Es lo que hace viables los referidos y el motor
  VIP sin comerse el cupo de 60 req/min.
- Devuelven `totals` + `categories.casino/sports`, cada uno con `bets_count`,
  **`wagered` (apostado)**, `payout` y `netwin` — todo en **PESOS**.
- **`bonus: { granted, still_locked }`** (sección 2.10 del manual actualizado, soporte
  1girox 2026-09-10): bono OTORGADO al jugador en el rango (cargas con %, /bonus,
  campañas, bonos dados a mano en el panel de 1girox) y cuánto sigue con rollover.
  A nivel jugador, no por categoría. `getPlayerStats`/batch lo exponen como
  `bonusGranted` / `bonusStillLocked` (0 si la API no lo manda). Es la base de
  "reembolso sobre plata REAL" = netwin − granted. **No existe** el desglose
  bono/real por apuesta (saldo unificado): no pedirlo ni inventarlo.
- ⚠️ `netwin` POSITIVO = el jugador PERDIÓ (base del reembolso); negativo = ganó.
- Rango **máximo 92 días** por consulta, evaluado en **hora argentina** del lado de
  la plataforma (`formatStatsDate` ancla a -03:00).
- **Sólo CASINO** por decisión del owner (2026-07-31): reembolsos y comisiones usan
  `casinoNetwin` (`GIROX_NETWIN_SCOPE=total` incluiría sports); el motor VIP usa
  `categories.casino.wagered` (`VIP_WAGER_SCOPE=total` ídem).
- El `not_found` del batch mezcla "no existe" y "no es tuyo" a propósito (lo aclara
  el manual): se trata igual — sin stats.

**La comisión de referidos no viene del proveedor:** 1girox devuelve todos los campos
`commission` en 0, así que la tasa es NUESTRA: `GIROX_REFERRAL_COMMISSION_PCT`
(default **8%** del netwin = owner-revenue), y sobre eso va la tasa del referidor.

**`giroxUserId`** — el propio `stats` devuelve el ID numérico del jugador y los flujos
lo persisten "gratis" (update condicional sólo si estaba vacío). Ya NO bloquea nada:
todo va por username.

🪦 **Lo que había acá antes:** `giroxReportsService.js` scrapeaba el panel
`admin.1girox.com` con un Bearer de sesión auto-renovable (base64+deflate) y el ID se
buscaba con `POST /users/fetch` (LIKE ambiguo). Era el punto más frágil de toda la
integración. **ELIMINADO el 2026-07-31** junto con `GIROX_ADMIN_USER/PASS/TOKEN`,
`GIROX_ADMIN_BASE_URL` y `GIROX_AGENT_USER_ID`.

### 4.7 Migración de la base (`scripts/migrate-users-to-girox.js`)

- **Dry-run por default**: sin flags no escribe nada (ni en Mongo ni en 1girox); para
  escribir hay que pasar `--execute`. Un argumento desconocido ABORTA. Otros flags:
  `--limit=N`, `--username=xxx`, `--retry-errors`.
- **Throttling**: cada usuario consume hasta 3 llamadas (existe? + alta + búsqueda del
  ID). Default `GIROX_MIGRATION_DELAY_MS=2500` (~24 usuarios/min). Si aparecen 429,
  **SUBIR** el delay: la cuota es compartida con producción.
- **Reanudable e idempotente**: el estado vive en Mongo (`giroxSyncStatus` /
  `giroxUserId`), no en un archivo. Los `synced`/`linked` con ID se saltean; a los que
  tienen cuenta pero les faltó el ID sólo se les reintenta el ID.
- **Las contraseñas NO se migran**: las locales son bcrypt, irrecuperables por diseño.
  Cada cuenta se crea en 1girox con una clave random fuerte que no se guarda en ningún
  lado, y el usuario queda con `giroxPasswordSynced:false`. No deja a nadie afuera: al
  casino se entra por SSO. La clave real se replica en el próximo login o cambio de
  contraseña en VIPCARGAS (server.js ~L3614) y ahí pasa a `true`.
- **No toca `jugaygana*`**: se conservan para revertir.
- Usernames válidos en 1girox: **3-18 caracteres, sólo `[A-Za-z0-9_]`**. Los que no
  pasan quedan en `giroxSyncStatus:'invalid_username'` y necesitan decisión manual.

### 4.8 Variables de entorno

Todas **lazy**: se leen en runtime, NUNCA en el `require()` (SSM carga después) —
por eso `giroxService`/`giroxReportsService`/`giroxPublisherKeys` usan getters y
construyen el cliente HTTP on-demand. Congelarlas en una const de módulo es el bug que
tenían los 4 clientes viejos.

| Variable | Default | Para qué |
|---|---|---|
| `GIROX_API_URL` | — | Base de la Partner API, sin barra final (ej. `https://api.1girox.com/api/v1`) |
| `GIROX_API_KEY` | — | Header `X-Api-Key` de la cuenta MASTER (`pk_...`). **SSM, nunca en el repo** |
| `GIROX_PLAY_URL` | `https://1girox.com` | Sitio del jugador (fallback si el SSO falla) |
| `GIROX_NETWIN_SCOPE` | `casino` | `casino` \| `total` (incluiría sports) en reembolsos/comisiones |
| `GIROX_MAX_RPM` | `55` | Techo local de requests/min **por instancia** |
| `PANEL_OWNER` | — | #231: username(s) del dueño de 🛡️ Seguridad separados por coma (`juan,pedro`), los únicos que ven el registro con IPs/dispositivos. Sin valor nadie la ve |
| `TELEGRAM_ALERT_BOT_TOKEN` / `TELEGRAM_ALERT_CHAT_ID` | — | #231: bot y grupo de Telegram para las alertas de seguridad interna (y el aviso de campaña programada fallida). Sin las dos, no se manda nada |
| `GIROX_REFERRAL_COMMISSION_PCT` | `8` | % de netwin que es owner-revenue (el proveedor ya no la informa) |
| `GIROX_GIFT_AS_BONUS` | `1` | `0/false/off` = kill switch: los regalos vuelven a acreditarse por depósito libre (como antes del 2026-09-07) |
| `VIP_USD_ARS_RATE` | `1500` | Tasa USD→ARS de los umbrales VIP (los umbrales de Stake están en USD) |
| `VIP_WAGER_SCOPE` | `casino` | Qué apostado suma para el nivel (`casino` \| `total`) |
| `VIP_WAGER_EPOCH` | `2026-07` | Primer mes que se acumula (cuando arrancó 1girox) |
| `VIP_ACTIVE_DAYS` | `3` | Días de `lastLogin` que definen "activo" para el tick de 30 min |
| `REFUND_CLAIM_STATS_TIMEOUT_MS` | `35000` | UN intento de lectura del período al COBRAR un reembolso (5–40 s, cola ≤ 5 s: lectura + crédito antes del corte de 60 s de nginx). La pantalla usa la última lectura buena al instante y una lectura larga de fondo (#247) |
| `VIP_STATS_TIMEOUT_MS` | `35000` | Espera de las lecturas de stats del VIP (lectura PARCIAL: un grupo cortado no tira la tanda, #246) |

Opcionales/afinado: `GIROX_TIMEOUT_MS` (20000) y las `GIROX_MIGRATION_*` del script.
🪦 `GIROX_ADMIN_*` y `GIROX_AGENT_USER_ID` se fueron con el scraping del panel (#101).

Si falta la config, el arranque lo grita por consola: `girox.isEnabled()` se chequea
en el bootstrap (y `GET /api/admin/girox/health` es el diagnóstico completo).

### 4.9 Login único (SSO) — el botón CASINO

`POST /api/platform/session` (alias histórico `POST /api/auth/platform-login`,
mismo handler, ~L4250) → `girox.createSession(username)` →
`POST /players/{username}/session` de 1girox → **`redirect_url` con un código de UN
SOLO USO que vence a los 60 segundos**. No se cachea ni se persiste; el front redirige
apenas lo recibe. **No se le pide la contraseña al usuario**: ya está autenticado en
VIPCARGAS con su JWT, y el cliente nunca más necesita conocer su clave del casino.

- ⚠️ **Trampa del bloqueador de pop-ups** (`VIP.ui.enterCasino`, `public/js/ui.js`): el
  link viene de un fetch asíncrono y los navegadores —sobre todo en mobile— bloquean
  `window.open` fuera del gesto del usuario. Por eso **la pestaña se abre PRIMERO,
  vacía** (con un "🎰 Entrando al casino…"), y recién después se le cambia la URL. Si
  igual la bloquearon, se navega en la pestaña actual. Si el SSO falla, se cierra la
  pestaña y se cae al modal de acceso manual. Hay guard anti-doble-click
  (`_casinoOpening`). **No mover el `window.open` después del `await`.**
- **Página del casino desde COMANDOS (#228):** `/sys_casino_url` (vacío = `GIROX_PLAY_URL` / 1girox.com; solo
  https, `_cleanCasinoUrl`). `_refreshCasinoUrl()` (arranque + cada 60 s + al guardar/vaciar el comando) →
  `girox.setPlayUrlOverride(url)` + `_setCasinoFrameOrigin(origin)`. `createSession` devuelve el `redirect_url` con
  ESE protocolo+dominio (`applyPlayDomain`: camino `/auth/sso?code=…` intacto) y `platformRedirectUrl` = el original.
  Tiene que ser un dominio espejo del MISMO casino de 1girox. La PWA toma `playUrl` de `GET /api/config/access` para
  el respaldo sin SSO. Test: `node scripts/test-casino-url.js`.
- **Auto-reparación**: si 1girox responde `player_not_found` (usuario que el script de
  migración no alcanzó, o creado mientras la migración corría), el backend lo crea al
  vuelo con una contraseña random, actualiza `giroxSyncStatus` y reintenta UNA vez.

## 5. Flujos principales

- **Registro**: `POST /api/auth/register` (user+pass; OTP solo si manda teléfono) o
  `register-quick` (link de pauta con campaignCode válido, sin SMS,
  phoneVerificationPending=true → no puede retirar hasta verificar). Crea en 1girox
  PRIMERO (`girox.syncUserToPlatform`); guarda atribución, fbc/fbp, registrationIp.
  Crea ChatStatus solo el flujo público (los usuarios creados por admin/publisher NO —
  evita chats vacíos).
  **Alta pública = nunca vincular (#248, réplica #279c de BUFFALOGIROX):** si el nombre YA existe en 1girox
  (`alreadyExists`) y no está en la base, `/api/auth/register` (y `register-quick`, cerrado con 410) responde 400 "Ese
  nombre de usuario ya está en uso. Elegí otro." y `/api/landing/signup` (rama master; nombre con sufijo al azar) 409,
  ANTES de crear User / ChatStatus / ReferralEvent: el alta no prueba la clave del jugador, vincularlo era quedarse con su
  cuenta y su saldo. Ese jugador entra por el login (valida la clave contra 1girox) o lo vincula un cajero desde el panel.
  La rama de publicista de la landing ya rechazaba (`createUserAsPublisher` → `success:false`). Test:
  `node scripts/test-signup-no-link.js`.
- **Login**: `POST /api/auth/login` (~L3361). `findUserByUsernameCI` con
  `critical:true` (fallback regex SIEMPRE disponible — nadie queda afuera). Si no existe
  local pero SÍ en 1girox, se crea la cuenta local al vuelo (cubre jugadores que nunca
  pasaron por VIPCARGAS). Soporta login por teléfono, OTP y `temporaryCode`. Roles staff
  reciben las cookies admin. JWT 30d (registro: 90d). **Efecto lateral importante**: si
  el usuario todavía tiene `giroxPasswordSynced:false`, acá se aprovecha que la clave
  viaja en claro para replicarla en 1girox (fire-and-forget, una sola vez por usuario).
- **Alta por publisher_admin**: `giroxPublisherKeys.createUserAsPublisher(campaignCode)`
  firma el `POST /players` con la **API key de la campaña**, así el jugador queda colgado
  del publicista correcto en la jerarquía. Sin key configurada (o si falla) → fallback a
  `girox.syncUserToPlatform` con la key master. ⚠️ Si el username YA existía en 1girox,
  queda bajo el agente que lo creó primero: recrearlo con otra key NO lo mueve de rama.
  Cargas, retiros y bonos van SIEMPRE por la key master (los depósitos salen del saldo
  del dueño de la key — que es lo que queremos).
  **Multi-publicista (2026-08-07):** una cuenta publisher_admin puede tener VARIAS
  campañas (`User.publisherCampaignCodes`, lista; `publisherCampaignCode` queda como
  "principal"/compat = la primera). Los permitidos se resuelven SIEMPRE con
  `_publisherCodesOf(employee)` (server.js, unión de ambos campos). Con 2+ campañas el
  create-user exige `body.campaignCode` (validado contra su lista — un código ajeno da
  403), el selector del panel lo manda y los influencers se piden por campaña
  (`GET .../influencers?campaign=`). my-stats/users agregan sobre TODAS
  (`acquisitionCampaign: {$in}`); la lista "Mis usuarios" acepta `?campaign=` para
  filtrar y muestra a qué publicista pertenece cada usuario. La gestión del admin
  (POST/PUT `/api/admin/publisher-admins`) acepta `campaignCodes` (lista) o el legacy
  `campaignCode`.
- **Pauta / vanity URL**: `GET /:code` matchea Campaign.code exacto (DB directa) o slug
  del publisher (cache 30s). Setea cookie httpOnly `vip_campaign` (60 días) → el server
  reinyecta el código en CADA carga SPA (`renderIndexHtml`) para que "registro sin SMS"
  sea determinístico (las webviews de Meta rompen localStorage).
- **Bienvenida**: `POST /api/messages/welcome` — mensajes de SISTEMA + upsert de
  ChatStatus. Throttle 24h server-side. Guard `_isStaleClientWelcome` descarta
  bienvenidas-fantasma de PWA cacheadas viejas.
- **Chat**: HTTP `POST /api/messages/send` + socket `send_message` (misma lógica
  duplicada: validaciones, comandos `/`, SLA, comprobantes). Imagen de cliente →
  `analyzeComprobanteFromMessage` (IA, fire-and-forget) → aviso adminOnly
  (duplicado/verificado/manual) → `hgcashMatchFromComprobante`.
- **Carga manual**: `POST /api/admin/deposit` → `girox.depositToUser` con
  `reference = vip-dep-<txId>` (el uuid se genera ANTES de llamar y después se reusa
  como `Transaction.id`: así una operación de 1girox se rastrea hasta su fila local y
  viceversa). El bonus va como segunda llamada (`vip-depbonus-<txId>`); el mensaje al
  cliente refleja el resultado REAL y si el bonus falla → alerta adminOnly.
  Consume PromoBonus vigente y movimiento hgcash
  pendiente del mismo monto (`hgcashConsumeOnManualDeposit`). Mensajes `/sys_deposit*`,
  `/sys_reminder`, `/sys_install_app`, `/sys_recover_100`.
- **AUTO-CARGA hgcash** (`POST /api/hgcash/webhook`, firma HMAC sobre rawBody,
  fail-closed en prod): guarda BankMovement → matching contra Comprobantes por
  monto + (N° operación==coelsa/externalID, o nombre de origen + destino consistente)
  dentro de una ventana (60min desde comprobante / 10min desde movimiento). Ambigüedad
  → NO carga. `hgcashAutoCarga`: claims atómicos de movimiento y comprobante → modo
  sombra o real → **mínimo $2.000** (menor → needs_review + aviso) → candado
  HgcashCharge por coelsa → guard anti-duplicado (misma carga <8min → needs_review) →
  `depositToUser` con `reference = vip-hg-<coelsa|movementId>` (**doble candado**: el
  índice único de HgcashCharge de nuestro lado y la idempotencia de 1girox del otro) →
  Transaction + mensaje + SLA. Fallo → se BORRA el HgcashCharge y es reintentable hasta
  3 veces (la reference estable impide que el reintento duplique la carga).
  **Credenciales desde el PANEL (#215, réplica #320 de AUTOGIROXcompartido):** el
  token de API y el secreto del webhook se pueden cargar en Comandos → Banco
  automático → card "🔐 Cuenta hgcash conectada" (solo admin general,
  `GET/POST/DELETE /api/admin/hgcash/credentials`). Se guardan CIFRADOS (AES-256-GCM,
  clave derivada de `JWT_SECRET`) en `Config['hgcashCredentials']`; cada instancia los
  carga en memoria a los 8 s del arranque y cada 60 s (`_loadHgcashCredentials` →
  `hgcashPay.setTokenOverride` + `_hgcashPanelSecret`). **Panel > SSM**
  (`HGCASH_API_TOKEN` / `HGCASH_WEBHOOK_SECRET` quedan de respaldo). El webhook acepta
  la firma con CUALQUIERA de los secretos (`_hgcashWebhookSecrets()`), así un cambio de
  cuenta no pierde avisos. El POST prueba el token contra `GET /accounts` de hgcash
  antes de guardar y limpia `Config['hgcash'].accountId` (se resuelve con la cuenta
  nueva). Si `JWT_SECRET` cambia, lo guardado no se descifra → cae a SSM y la card avisa.
  **Fan-out** (#94 → #215/#326): reenvía el webhook crudo+firma a OTRAS páginas que
  comparten la cuenta hgcash. Destinos en `Config['hgcashFanout'].urls` (hasta 5, card
  "🔁 Reenviar los avisos…", `GET/POST/DELETE /api/admin/hgcash/fanout`, cache 30 s);
  si ese Config existe manda el panel (vacío = no reenviar), si no vale
  `HGCASH_FANOUT_URL` (default autoreembolsos.com, 'off' apaga). Anti-círculo: lo que
  llega con `X-Forwarded-By` no se reenvía y nunca se manda a la URL propia. Stats por
  destino en memoria por instancia (`_hgcashFanoutStats`), visibles en la card.
- **Webhook hgcash — secreto exclusivo (#216, 2026-10-13):** si hay secreto cargado en el panel,
  `_hgcashWebhookSecrets()` devuelve SOLO ese: el `HGCASH_WEBHOOK_SECRET` de SSM deja de valer y
  los avisos de la cuenta hgcash vieja se rechazan. Sin secreto en el panel vale el de SSM. ⚠️ Si
  las dos cuentas comparten usuario/secreto de hgcash esto no alcanza (no hay filtro por CBU destino).
- **Retiro self-service**: `POST /api/withdrawal/request` — exige phoneVerified, lock
  anti-doble, chequeo de saldo (UX), dedup 10min → crea PendingPayout
  (`deductAtPay:true`, SIN descontar) → mueve el chat a Pagos. El AGENTE confirma:
  `POST /api/admin/payouts/:id/pay` → `_deductChipsAtConfirm` (saldo **`available`**, no
  `balance` — ver §4.5 → `withdrawFromUser` con `reference = vip-payout-<payoutId>` →
  verificación anti-fantasma de que bajó) → cash-out hgcash (externalID=payout.id =
  idempotencia; retry con accountId fresco ante 403) → webhook/poller confirma DONE →
  aviso `/sys_payout_paid` + comprobante PDF (foto vía mupdf + link permanente
  `/api/payout-receipt/:id`). Rechazo (`/cancel`): si NO se descontó → nada que
  devolver; si se descontó → devolución (split bonus/fichas para pagos legacy).
  `pay-other-bank` = pago manual (descuenta igual). Poller `_pollPayingPayouts` cada
  45s (últimas 2h) cubre webhooks perdidos.
- **Reembolsos**: `POST /api/refunds/claim/{weekly|monthly}` — lock Redis,
  ventanas de `models/refunds.js` (semanal: lunes/martes; mensual: desde día 7),
  rangos en hora ART de `src/utils/periodRanges.js`, NETWIN real de
  `girox.getPlayerStats(username, …)` (**sólo casino**, ver §4.6; por username, sin
  gate de ID). El % sale del RANGO por pérdida del período
  (`src/utils/refundTiers.js`). 🪦 **El reembolso DIARIO se ELIMINÓ el 2026-08-07**
  (decisión del owner): `claim/daily` quedó como stub que responde "ya no está
  disponible" (para PWAs cacheadas), el status manda un stub `daily` en $0 por la
  misma razón, y los RefundClaim históricos `type:'daily'` siguen en la base (el
  enum del modelo conserva 'daily' SOLO por esos docs). **Desde 2026-08-05 los
  rangos son EDITABLES desde el panel y CADA PERÍODO tiene su propia escalera**
  (semanal ≠ mensual): `Config['refundTiersByPeriod']`
  (`{weekly/monthly: [{name,pct,max}]}` — una llave `daily` vieja se ignora),
  leída SIN cache por `getRefundTiersByPeriod()` (server.js) con fallback a
  `DEFAULT_TIERS` (3/6/10%) por período si falta/es inválida. Validación en
  `refundTiers.normalizeTiers` (1-6 rangos, % 0-100, umbrales crecientes, último
  sin techo). Endpoints `GET/POST /api/admin/refund-tiers` (solo admin general);
  el POST devuelve `commandWarnings` = comandos `/sys_*` cuyo texto menciona
  porcentajes (esos se editan A MANO desde COMANDOS). El status manda
  `tiersByPeriod` (+ `tiers` legacy = la del semanal). **Mínimos para COBRAR
  (2026-08-10):** `Config['refundMinimums']` (`{weekly, monthly}`, defaults
  $1.500/$5.000, 0 = sin mínimo), leída SIN cache por `getRefundMinimums()`.
  Si el reembolso calculado da > $0 pero MENOS que el mínimo, el claim rechaza
  ANTES de la reserva atómica (no quema el período) con el mínimo VIGENTE en el
  mensaje (`belowMinimum:true, minAmount`). Se editan en la misma card de
  rangos del panel y viajan en el mismo GET/POST de refund-tiers (`minimums`
  es opcional en el body: un panel cacheado viejo no los pisa). El status
  manda `minAmount` y `belowMinimum` por período. Los viejos
  Config['refundPercents'] quedaron `enUso:false` y su card del panel fue
  reemplazada por el editor de rangos. **El RefundClaim se CREA antes de acreditar** (el índice único
  `userId+type+periodKey` es el candado atómico contra doble cobro; si el crédito
  falla se borra la reserva). El crédito va por `creditUserBalance` = **bono 0
  regalo directo** (figura como Bono en 1girox; fallback a depósito si el monto
  queda fuera de los límites del bono — ver §4.5) con la reference derivada del período.
  Ver #96 y §4.4. ⚠️ En la UI los reembolsos muestran SOLO el % — los nombres
  Bronce/Plata/Oro son del nivel VIP (abajo). **Desde 2026-09-11 (ESPEC-REEMBOLSO
  §5) la base del período es la pérdida sobre plata REAL:** `netLoss = max(0,
  casinoNetwin − bonusGranted)` del mismo rango, y al monto calculado se le resta
  lo ya cobrado como reembolso ACUMULATIVO dentro del período
  (`_cashbackPaidBetween`). Un bono otorgado la semana anterior y perdido esta
  semana no se descuenta (imprecisión aceptada).
- **Reembolso ACUMULATIVO de por vida** (2026-09-11, `docs/ESPEC-REEMBOLSO-1GIROX.md`
  de la gemela; #208): `pct%` de lo que el jugador perdió **con su plata** desde el
  alta, nunca de regalos ni de lo que ganó, sin que el mismo peso se reembolse dos
  veces. `_cashbackStateToday` (server.js) + fórmula pura en
  `src/utils/cashbackFormula.js`:
  `netoDePorVida = carryNet + netwin(ancla→hoy)` (plegado de 60 días cuando el
  tramo vivo pasa los 85 — §2 CashbackClaim/User); `regalado = max(localViejo,
  grantedViejo) + max(localVivo, grantedVivo)` (local = `bonus` de los deposits +
  Transactions `bonus|fire_reward|refund|rakeback|vip_levelup|referral_commission|
  roulette` sin `payout_refund`, matcheadas por userId O username; oficial =
  `bonus.granted`; se toma el MAYOR tramo a tramo — nunca se reembolsa un regalo
  que alguno de los dos vio; **incluye los propios reembolsos cobrados**: perder
  $C de reembolso sube neto y regalado por igual → $0); `reclamable = floor(pct% ×
  max(0, neto − regalado) − cobrado)`, `min(…, topeDiario − cobradoHoy)`, mínimo
  para cobrar. Propiedades: se acumula hasta reclamar (no vence), al reclamar queda
  en 0, una ganancia resta PARA SIEMPRE, el regalo perdido no genera reembolso.
  Endpoints: `GET /api/cashback/status` (`?fresh=1` sin cache, cooldown 30s/usuario),
  `POST /api/cashback/claim` (recalcula fresh → guard 20s → reserva `CashbackClaim`
  → guard 20s → `girox.creditGift` con rollover del panel y reference `vip-cbk-*`
  → fallo definitivo borra la reserva, `duplicate:true` = pagado → Transaction
  `type:'bonus'` + `metadata.source:'instant_cashback'` + nota admin-only),
  `GET/POST /api/admin/instant-cashback` (solo admin general: on/off, %, rollover,
  mínimo, tope diario — `Config['instantCashback']`, arranca APAGADO),
  `GET /api/admin/girox/stats-raw` (diagnóstico). PWA: tarjeta en el perfil
  (`VIP.refunds.showProfileModal`, sólo si está encendido). Panel Transacciones: se
  etiqueta "💸 Reembolso acumulativo", entra en el filtro Reembolsos (no en
  Bonificaciones). Validación: `node scripts/test-cashback-spec.js` (tabla §7).
- **Niveles VIP** (2026-08-03, réplica de Stake): se sube por APOSTADO acumulado de
  por vida (buckets `VipWagerMonth`, ver §2 y el motor en
  `src/services/vipLevelService.js`; lee el batch de stats en modo PARCIAL — un grupo de key de publicista que se corta
  no tira los datos de los demás, solo esos esperan al próximo tick, #246). Escalera en `src/utils/vipLevels.js`: umbrales
  de Stake en USD × `VIP_USD_ARS_RATE` (1500) — Bronce $15M ARS … Diamante V $750.000M.
  Cada nivel destraba: (a) **bono one-time** al alcanzarlo (lo acredita el motor con
  bono 0 regalo directo (§4.5), reference `vip-lvl-<userId>-<idx>`, aviso por chat+push vía
  `/sys_vip_levelup`; `duplicate:true` = otra instancia ya pagó → no re-notificar) y
  (b) **rakeback semanal**: `POST /api/vip/rakeback/claim` paga `rakebackPct` del
  APOSTADO de casino de la semana pasada (gane o pierda) — mismo patrón de reserva
  atómica que los reembolsos (RefundClaim type `rakeback`, periodKey
  `rake:<lunes>`, reference `vip-rake-<lunes>-<userId>`). Estado:
  `GET /api/vip/status` (nivel, progreso, escalera, rakeback). El nivel NUNCA baja;
  `lifetimeWagered` sólo se escribe con `$max`. **On/off desde el panel** (SOLO admin
  general, `GET/POST /api/admin/vip-levels` → flag `vip_levels_disabled` en Config;
  apagado = no acumula, no paga, la PWA oculta la sección; reactivar recupera todo
  solo porque los buckets se recalculan con `$set`).
- **Referidos**: preview/calculate (delta incremental sobre ledger de payouts) /
  payout (acredita con `giroxService.creditUserBalance`, reference
  `vip-refcom-<payoutId>` reusando el documento de intentos fallidos). El revenue sale
  del netwin del panel × `GIROX_REFERRAL_COMMISSION_PCT` (8%) y sobre eso la tasa del
  referidor (7%). Ver §4.6.
- **Ruleta diaria** (v2 2026-09-18, premios CONFIGURABLES): gates editables en el panel
  (`Config['dailyRoulette']`: `enabled`, `requireAppInstalled` default sí,
  `minCargas30d` default 10 = "más de 10 cargas reales en 30 días"; default = la tabla
  vieja en $, así que sin guardar nada se comporta como siempre). Premios `percent`
  (X% EXTRA pendiente para la próxima carga → `User.dailyRoulettePendingPct`, lo aplica
  `resolveAutoBonus` con tope), `cash` (plata al instante vía `girox.creditGift` con
  `rolloverX`, reference `vip-roulette-<spinId>`) y `none`; `weight` = probabilidad
  (`probPct` real en status/panel/PWA). **Budget pacing** degrada a "sin premio" o al
  primer % (no gasta plata). `credit_failed` → retry desde el panel con la MISMA
  reference y el rollover del giro. Cada premio en $ escribe una **Transaction type
  'roulette'** (idempotente por metadata.spinId). ⚠️ Sigue el candado de pushes de
  ruleta (#204).
- **Fueguito**: reclamo diario sin requisitos; premios de hitos (editables en panel,
  Config['fireMilestones']) exigen actividad de cargas y expiran el mismo día. Crédito
  como bono (rollover >0 → /bonus con multiplier; 0 → bono 0; fallback depósito —
  ver §4.5) (`vip-fire-<userId>-d<día>-<fecha>`).
- **BONO AUTOMÁTICO EN LA CARGA** (2026-09-18, #210): `resolveAutoBonus(user, amount,
  usedBy)` (server.js) reserva atómico UN bono pendiente por carga, en orden: bono por
  instalar la app (% congelado) → código de bienvenida `next_charge` → % de la ruleta
  diaria → `PromoBonus` activo en %. Monto con TOPE (`src/utils/bonusCap.js`,
  `Config['bonusCap']` {enabled, capArs 20000, restPct 20}): `pct% × min(carga, cap) +
  restPct% × exceso` cuando pct > restPct. Lo usan la carga MANUAL (`/api/admin/deposit`:
  pisa el bonus tipeado por el agente y deja nota interna con el motivo; sin bono
  pendiente vale el del agente) y la AUTO-CARGA hgcash (bono adjunto al deposit). Si la
  carga o el bono adjunto fallan → `revert()`. Config en COMANDOS → "Bonos automáticos en
  la carga". Nada de esto se aplica a mano: el botón "Marcar como usado" del panel queda
  sólo para bonos dados por otra vía. **#240: el BONO GENERAL de carga compite adentro de
  `resolveAutoBonus`** (ver "Bono general de carga" abajo).
- **BONO GENERAL DE CARGA** (#240, réplica #267/#268/#270/#270b de BUFFALOGIROX):
  `Config['generalDepositBonus'] = {enabled, pct, capArs, excessPct, untilDate, rolloverX, maxBalanceArs}`
  → `getGeneralDepositBonusConfig()` (`active` = prendido + % > 0 + antes del fin del día `untilDate` en hora argentina,
  `_generalBonusUntilMs`). Default APAGADO; para prenderlo la fecha de fin es obligatoria (máx. ~3 meses) y se apaga solo.
  Monto: `_generalBonusAmount` = pct% hasta `capArs` (0 = sin tope) + `excessPct`% del resto (es SU tope, no el de `bonusCap`).
  **Dónde entra:** al final de `resolveAutoBonus(user, amount, usedBy, {agentBonus})`, después de reservar (si hay) UNA fuente
  pendiente, `_generalDepositBonusFor(user, amount, reservado, agentBonus)` decide: (1) ajusta el general a
  `bonus.fixed_min/fixed_max` de `girox.getPlatformConfig()` (debajo del mínimo ⇒ sin general; arriba ⇒ recorte; un bono fuera
  de rango hace que 1girox rechace la CARGA ENTERA); (2) solo sigue si es MAYOR que el reservado (empate ⇒ el reservado); (3) si el
  cajero tipeó un bono MAYOR ⇒ `agentWins` (va el del cajero); (4) con `maxBalanceArs` > 0 lee el saldo fresco (una lectura, tope
  3 s `GENERAL_BONUS_BALANCE_TIMEOUT_MS`): saldo ≥ tope ⇒ sin general; sin respuesta ⇒ CON bono y aviso; (5) rollover propio solo
  si está en `bonus.multipliers` hoy (si no, el de siempre). Si gana el general (o el cajero), el reservado se DEVUELVE con su
  `revert()` (no se llama su `settle`): le queda al cliente para otra carga. El general no se reserva por cliente (es una regla).
  Resultado: `{ source:'general_deposit_bonus', general:true, mult, … }` + avisos `generalSkippedNote` / `generalRangeNote` /
  `generalUncheckedNote` que emite cada llamador con la carga YA acreditada. Los dos llamadores mandan
  `bonusMultiplier: mult` + `ignoreGlobalRollover:true` si hay rollover propio. Carga manual: con el general no se marca usada la
  promo (`PromoBonus`) ni el premio del fueguito. Auto-carga (`hgcashAutoCarga`): `charged = true` apenas la plataforma confirma;
  un resultado `duplicate` sigue el camino normal solo si `result.data.wagering.bonus` informa el MISMO bono; si no (`_hgDupUnsure`)
  registra el informado (o $0), devuelve el bono reservado y deja aviso. Panel: tarjeta "🎉 Bono general de carga" en COMANDOS;
  `GET/POST /api/admin/general-deposit-bonus` (POST solo `_isGeneralAdminReq`). Decisiones del owner: con rollover sobre un bono
  activo, 1girox PISA el anterior; aplica a TODA carga manual (también "sin transferencia"). Test: `node scripts/test-general-bonus.js`.
  **#240b (auditoría):** APAGAR (POST con `enabled !== true`) nunca falla: guarda `enabled:false` con la config vigente, sin validar
  ni consultar 1girox; al PRENDER el rollover se valida con `getPlatformConfig({ force: true })`. `agentWins` viaja en el resultado
  de `resolveAutoBonus` ⇒ la carga manual no marca el lote (`PromoBonus`) como usado en el bloque ROI (el fueguito sigue igual).
  Rollover propio no confirmado en la carga ⇒ aviso interno `generalRolloverNote`. Auto-carga: una carga SIN bono ahora que vuelve
  `duplicate` sin `wagering` no es dudosa; si tras `charged = true` falla un paso local, movimiento y comprobante pasan a
  `auto_charged` con `chargeError` "ACREDITADA … falló el registro local" (nunca `needs_review`, que se puede reasignar = doble
  carga) + nota "NO la cargues de nuevo". La respuesta de la carga manual trae `autoBonus.general` para el toast del panel.
- **Registro MANUAL sin bienvenida** (2026-09-18): `_welcomeBonusEligible(u)` = no
  `createdByAgent` ni `acquisitionSource:'manual'`. Sin eso no hay bono por instalar la
  app (cartel oculto, claim `MANUAL_SIGNUP`) ni código de bienvenida (`MANUAL_SIGNUP`).
- **Bono por instalar la app** (🪦 antes "bono instalación $5.000" acreditado; hoy NO
  acredita plata): exige standalone real (token FCM), teléfono verificado (salvo
  cuentas creadas por agente), anti-multicuenta por token FCM compartido, reserva
  atómica (`installBonusClaimed` + `firstChargeBonusStatus:'pending'`). Es un **% EXTRA
  en la PRÓXIMA CARGA que aplica el agente a mano** y marca como usado desde el chat
  del panel (`POST /api/admin/users/:userId/first-charge-bonus/use`). **El % es
  `Config['installBonusPct']`** (default 25; 2026-09-17 — antes 100 fijo), editable en
  COMANDOS (card "Bono por instalar la app", sólo admin general) y se **congela** en
  `User.firstChargeBonusPct` al reclamar. Todos los textos lo leen por la variable
  `{pct}`: `/sys_install_bonus` (mensaje), `/sys_install_bonus_banner` y
  `/sys_install_bonus_banner_note` (cartel dorado de la PWA, que los recibe ya
  renderizados por `GET /api/install-bonus/status`). Migración al boot: "100%" literal
  guardado en esos comandos → `{pct}%`.
- **Link de acceso de un solo uso** (2026-08-03): el admin general o un DEPOSITOR
  generan `?acceso=<token>` para un cliente (`POST /api/admin/users/:userId/access-link`,
  también desde el alta del panel; regenerar pisa el anterior). En `User` vive SOLO
  el sha256 (`accessLinkHash`). El canje (`POST /api/auth/access-link`, público +
  authLimiter) borra el hash EN EL MISMO findOneAndUpdate (single-use a prueba de
  carreras), fuerza `mustChangePassword` y emite el mismo JWT del login → la PWA
  (auth.js `tryAccessLink`, disparado en el arranque por app.js) guarda el token,
  limpia la URL del historial y `verifyToken()` abre el recuadro obligatorio de
  crear contraseña (estilo WhatsApp claro/oscuro; piso front: 8+ chars con letras
  y números). No hay botón de logout en la app (eliminado a pedido del owner).
- **SLA demoras**: reloj en ChatStatus (`delayClockOnUserMessage`/`delayClockResolve`);
  responder (mensaje/comando/carga/retiro/CBU) o cerrar lo resuelve; sobre-umbral →
  ChatDelay. Reporte `GET /api/admin/chat-delays` (solo admin).

  **Cuentas hgcash múltiples (#229, réplica #223/#223b de CARGASGIROXactivo):** `Config['hgcashAccounts'] = { accounts: [{ key, label,
  tokenEnc, secretEnc, …Last4, accountId, accountName, cbu, alias, bank, titular, incomingEnabled }], activeKey, switchedBy/At, incomingMode }`,
  cifrado igual que antes; cada instancia lo descifra en memoria a los 8 s y cada **15 s** (`_hgAccounts`, `_hgActiveKey`, `_hgIncomingMode`).
  `Config['hgcashCredentials']` (una sola cuenta) se migra solo a `a1` la primera vez; panel > SSM (`HGCASH_API_TOKEN` / `HGCASH_WEBHOOK_SECRET`
  valen solo sin cuentas en el panel). La **ACTIVA** paga (`hgcashPay.setTokenOverride`), responde el saldo y define lo que ve el cliente
  (`_hgApplyActiveToConfigs` → `hgcash.accountName/cbu/accountId` y `Config['cbu']` — desde el #235 solo si `getBankShown()==='hgcash'`,
  y sin heredar banco/titular/CBU/alias de la cuenta anterior; además una cuenta no se guarda sin CBU de 22 dígitos + alias). **TODAS reciben:** `_hgcashWebhookSecretEntries()` → el
  webhook acepta la firma de cualquiera y guarda por cuál entró en `BankMovement.accountKey`; `_comprobanteToOurBank` reconoce el CBU/titular
  de cualquiera que RECIBA. **Qué cuentas cargan solas:** `incomingMode 'all'|'active'` + `accounts[].incomingEnabled` → `_hgAccountReceives(a)`;
  `_hgMovementAutoOff(m)` da el motivo y el movimiento queda `pending` con `chargeError` (`hgcashMatchFromMovement` lo saltea,
  `hgcashMatchFromComprobante` no lo toma de candidato). **Cada pago recuerda su cuenta** (`PendingPayout.hgAccountKey`):
  `hgcashService` acepta `token` opcional en todas las llamadas y las consultas de estado/recibo pasan `_hgTokenFor(key)`; el pago recarga las
  cuentas antes de resolver (`_loadHgcashCredentials()`). Endpoints: `GET/POST /api/admin/hgcash/accounts`, `DELETE /:key`, `POST /:key/activate`,
  `POST /accounts/incoming-mode`, `POST /:key/incoming` (ver/rotar/modo/pausa: admin, depositor, withdrawer; credenciales: solo admin); legacy
  `POST/DELETE /api/admin/hgcash/credentials` siguen (escriben sobre la activa / borran todas). Panel: card "🏦 Cuentas hgcash (hasta 3)" en
  sección **🏛️ Bancos — Configuración** del panel (#230, debajo de Comandos, solo admin general; antes en Comandos → Banco automático); movimientos llevan `hgAccount {key,label,active}`.

## 6. Front-end: PWA cliente y panel admin

### PWA (`public/`)
- Namespace global `window.VIP` (`VIP.config`/`VIP.state` en config.js; módulos IIFE:
  auth, socket, chat, ui, refunds, fire, roulette, reviews, promobonus, notifications,
  withdraw, installbonus, notifsurvey, publisherwelcome, campaign, meta-pixel, apptest,
  app). El orden real de carga está en index.html (el comentario de app.js está viejo).
- **SW único**: `firebase-messaging-sw.js` (CACHE_VERSION se bumpea por release —
  ver el valor actual en el archivo) — FCM + caché: `/js/` y `/css/`
  stale-while-revalidate (deploy llega en la SIGUIENTE carga sin bumpear versión),
  `/app.js` y manifest network-first, API/socket nunca. `user-sw.js` es un stub de
  auto-desregistro (no volver a registrarlo).
- **Header del chatScreen** (2026-08-03): [botón Información | menú hamburguesa ☰].
  TODAS las acciones (referidos, soporte con ícono de auricular, notificaciones,
  instalar app, canal, configuración, logout) viven en el desplegable `#mainMenu`
  DENTRO del `<header>`. ⚠️ Los IDs de los botones son los históricos — el JS los
  cablea por id; el inline de FCM reescribe el innerHTML de `#notificationBtn`.
- **Barra de escribir estilo WhatsApp** (réplica de foto del owner): íconos SVG de
  trazo fino sin fondo (`.wa-icon-btn`) — tarjeta = CBU, cámara = foto — + send
  verde. El fueguito NO va ahí: vive en la cabecera del chat (`.fire-topbar-btn`
  en `.chat-topbar`, ids fireBtn/fireStreak intactos). Modo oscuro vía `body.wa-dark`.
- **FCM**: todo el manejo real (getToken 3 tiers, refresh, register-token) está en el
  INLINE de index.html; `window.sendFcmTokenAfterLogin` del inline pisa a propósito la
  de notifications.js. Firebase config duplicada en index.html Y en el SW (cambiar
  ambas). iOS: push solo en PWA instalada.
- SPA sin router: `#loginScreen`/`#chatScreen` + modales. Estado de login en globals
  `window._loginMode` etc. Interceptor global de fetch (auth.js) reabre el modal
  obligatorio ante 403 MUST_CHANGE_PASSWORD.
- Server-side rendering mínimo: `renderIndexHtml` reemplaza placeholders
  (`__META_PIXEL_ID_PLACEHOLDER__`, `__VIP_PUBLIC_BASE_URL_PLACEHOLDER__`,
  `__VIP_CAMPAIGN_CODE_PLACEHOLDER__`) con cache en memoria por proceso.
- **Botón CASINO** (`#plataformaBtn` → `VIP.ui.enterCasino()`): login único contra
  1girox. Ver la trampa del pop-up blocker en §4.9. El modal de acceso manual sigue
  existiendo, pero **sólo como camino de respaldo** cuando el SSO falla.
- Duplicados front/back a mantener sincronizados: mínimo retiro $4.999, bono $5.000,
  `VIP.config.PLATFORM_URL` = `https://1girox.com` (respaldo del SSO; también aparece
  hardcodeada en los mensajes `/sys_deposit*`, `/sys_bonus` y `/sys_welcome` sembrados
  en `initializeData()`), defaults de % de reembolso.
- **Perfil del jugador** (recuadro USUARIO → `VIP.refunds.showProfileModal`): nivel
  VIP con barra de progreso + botón de rakeback semanal + reembolsos por período
  (solo %) + escalera completa (viene de `GET /api/vip/status`, no se duplica). El
  rótulo del recuadro muestra la medalla del nivel (`updateDashVipBadge`).

### Panel admin (`public/adminprivado2026/`)
- `admin.js` (~12k líneas), auth mixta: login → Bearer en memoria + cookies httpOnly;
  `checkAdminSession()` (`GET /api/admin/me`) restaura sesión al recargar.
- Roles: admin ve todo; depositor (abiertos/cerrados); withdrawer (solo Pagos);
  comunidad (abiertos/cerrados/comunidad); **publisher_admin tiene vista propia**
  (`#publisherAdminSection`, early-return en setupRoleBasedUI, funciones `pa*`).
- Chat: `renderConversations` con coalescing rAF + delegación de eventos (#91);
  `selectConversation` → `loadUserInfo` → banners (bloqueo, fraude/multicuenta,
  fueguito 30%, tags/notas, payout pendiente con botones pay/other-bank/cancel/
  dismiss/sync, promo bonus). Races protegidas por `activeConversationId` +
  AbortController — **no romper ese patrón**. La cabecera muestra el nivel VIP del
  cliente (`user.vipLevelInfo`, resuelto por el backend) y la tabla de Usuarios la
  medalla junto al nombre.
- **Nombres legacy en la API de campañas** (deuda a propósito para no romper el panel):
  el body sigue mandando `jugayganaPassword` y el endpoint se llama
  `POST /api/admin/campaigns/:code/test-jugaygana-creds`, pero adentro se guarda y se
  prueba `giroxApiKey` (el panel valida que empiece con `pk_`). La respuesta del listado
  expone `hasJugayganaCreds` mapeado desde `hasGiroxKey`. El "probar login" ya no
  loguea: consulta un jugador inexistente — 404 = key válida, 401 = key rechazada.
- **🏛️ Bancos — Configuración (#230 / #235):** barra "👁️ El cliente transfiere a…" (todas las cuentas hgcash + Finpro), CBU del
  cliente, **🏦 Bancos automáticos** (3 llaves), hgcash (config + cuentas + reenvío), **🔁 Rotación automática**, **🟣 Finpro** (modo,
  cuentas, saldos, diagnóstico, verificación manual) y Movimientos del banco (filtro por banco). Solo admin general. Detalle en §11.
- `public/admin-sw.js` (scope /adminprivado2026/; `CACHE_VERSION` se bumpea por release —
  ver el valor actual en el archivo, v52 al 2026-10-07): network-first no-store para el shell.
- Servido por handlers propios con cache en memoria (`readFileCached`) + ADMIN_HOST
  check opcional; el catch-all bloquea todo otro path bajo /adminprivado2026/.
- Secciones "Automatización" y "Estrategia de bonos" están marcadas "No se usa" en el
  sidebar pero siguen funcionales (candidatas a limpieza con el owner).
- La sección "Base de Datos" fue ELIMINADA por completo (2026-07-09): era inalcanzable.

## 7. Motores automáticos / crons (todos `setInterval` en server.js — corren en CADA instancia)

| Motor | Frecuencia | Estado | Idempotencia |
|---|---|---|---|
| `_runNotifRulesEvaluator` (reglas push) | 5 min | **APAGADO por default** (#222: corre sólo con `featureFlags.legacyNotifs` ON) | lastFiredAt + ventana |
| `_runEncuestaTick` | 5 min | **APAGADO por default** (#222: sólo con `legacyNotifs` ON); bonos apagados (`bDays=[]`) | EncuestaFire.slotKey único |
| `_runInactividadTick` | 6 h | **APAGADO** (`INACTIVIDAD_DISABLED=true`) | InactividadFire.fireKey único |
| `_runBonusStrategy` | 10 min | **APAGADO** (`BONUS_STRATEGY_DISABLED=true`) | step en StrategyEnrollment |
| `_runDueSchedules` (ScheduledNotif) | 60 s | **APAGADO por default** (#222: sólo con `legacyNotifs` ON) | lastRunAt |
| `_storyAutoTick` / `_storiesRepeatTick` (#224) | 5 min / 1 h | sólo con `stories` ON | `Story.autoKey` único |
| `_journeyTick` / `_refundReminderTick` / `_weeklyReviewTick` (#225) | 20 / 15 / 30 min | sólo con `notifCenter` ON | lock `_cronClaim` (Config `cronlock_*`) + `journeyLast`/`refundRemindLast.slots`/`weeklyReview.weekKey` |
| `_autopilotTick` (#225) | 3 h | sólo con `autopilot` ON | `ScheduledCampaign.autoKey` único sparse |
| `_pollPayingPayouts` | 45 s | activo (confirma pagos si el webhook no llegó) | handlePayoutStatusWebhook idempotente |
| `_runVipTick` (niveles VIP) | 30 min | activo (se apaga desde el panel: Config → "Niveles VIP", flag `vip_levels_disabled` en Config, SOLO admin general — sin cache a propósito para que aplique al instante en todas las instancias) | buckets con `$set` idempotente + bono con reference `vip-lvl-*` (la plataforma dedupe) |
| `_runVipSweepCheck` (sweep VIP) | 1 h (corre a las 05 ART) | activo | claim atómico por día en Config (`vip_sweep_day`) → instancia única |
| `_runFcmPrune` | 24 h | activo | flag anti-overlap en memoria |
| `fbAdsWebhook.startWorker` | 5 min | activo | nextRetryAt |
| `_sharedSyncTick` (#249) | 60 s | **APAGADO de fábrica** (solo con `sharedLedger` ON y `BANK_SHARED_URI`) | escrituras condicionales a `sharedSync` / `sharedTakenBy` vacíos |
| Limpieza mensajes >3d | 6 h | activo (red de seguridad del TTL) | deleteMany |

Migraciones one-shot: patrón flag en Config (`migration_*_done`) en `initializeData()`.
El backfill de `usernameLower` corre en CADA arranque (idempotente) y setea
`_usernameLowerReady`.

## 8. Convenciones importantes

- **Mensajes automáticos al usuario** → `renderSystemCommand(name, fallback, vars)` y
  sembrar el comando en `systemCmds` de `initializeData()`. Respuesta VACÍA en el panel
  = "no enviar" (null). Variables: montos como `${amount}` en el template y se
  reemplaza `{amount}` (el `$` queda como signo); texto como `{username}` sin `$`.
  **Un % de bono NUNCA va hardcodeado en un texto** (owner 2026-09-17: varía según el
  mes/día): guardarlo en Config, exponerlo como variable (`{pct}`) y, si el cliente lo
  tiene que ver en la PWA, mandar el texto YA renderizado desde el backend (patrón del
  cartel del bono por instalar la app). `_renderVars(template, vars)` renderiza un
  default sin ir a la base.
- **Identidad**: `user.id` (uuid), no `_id`. Username case-insensitive →
  `findUserByUsernameCI` (indexado + fallback), NUNCA regex nuevo.
- **periodKey**: `YYYY-MM` (referidos y VipWagerMonth); RefundClaim usa
  `weekly:YYYY-MM-DD` / `monthly:YYYY-MM` / `rake:YYYY-MM-DD` (lunes de la
  semana del rakeback VIP). (`daily:YYYY-MM-DD` sólo en claims históricos: el
  reembolso diario se eliminó el 2026-08-07.)
- **Montos 1girox: PESOS.** Se envían tal cual (2 decimales), y los balances y el netwin
  del panel vuelven en pesos. **NO multiplicar ni dividir por 100** — el ×100 de
  centavos era de JUGAYGANA y ya no existe.
- **Toda operación de plata lleva `reference`** estable y persistida (§4.4). Reintento
  ⇒ MISMA reference. Chequear `result.duplicate` antes de dar un pago por bueno.
- **Todo lo fire-and-forget** (tracking, comprobantes, fanout, SLA) va en try/catch y
  JAMÁS frena la respuesta al cliente — mantener ese patrón.
- **Crédito de plata al cliente = RESERVAR ATÓMICO ANTES de acreditar** (nunca acreditar
  y limpiar el flag después → TOCTOU/doble cobro). Patrón: `findOneAndUpdate` con guard
  del flag (ruleta, bono instalación, fueguito claim-reward) o `create` con índice único
  (reembolsos). Si el crédito falla, revertir la reserva. Ver #96.
- **Bonos en % NUNCA se aplican a mano** (2026-09-18): todo bono pendiente en % entra por
  `resolveAutoBonus` en la carga (manual y hgcash) con el tope de `bonusCap`. Una fuente
  nueva de bono en % ⇒ sumarla ahí (claim atómico + revert), no un banner para el agente.
- **Rollover de un regalo nuevo** (2026-10-19): no hace falta leer el global en el flujo —
  `creditGift`/`creditUserBalance`/`depositToUser` ya lo aplican. Sólo si el valor se
  MUESTRA o se GUARDA (mensaje "apostá N×", Transaction, status) pasarlo por
  `applyGlobalRollover(valorPropio)` o leer `r.rolloverApplied`. Si lo que se acredita NO
  es un bono (plata del cliente/referidor) pasar `ignoreGlobalRollover:true`.
- **Endpoints muertos**: se eliminan con comentario-lápida y rollback `git revert`.
- **Validación local**: sólo `node --check` (no hay node_modules en Tails).

## 9. Trampas / "no rompas esto"

- **Usernames de 1girox: únicos GLOBALES, visibilidad POR RAMA** (caso gxdaiana323,
  2026-09-07): un nombre puede estar tomado por un jugador de OTRA estructura que
  nuestras keys no ven ni operan. `syncUserToPlatform` devuelve
  `username_taken_foreign` en ese caso y TODOS los altas (registro, panel,
  publicista) FALLAN sin dejar cuenta local — jamás crear una cuenta 'linked' a un
  jugador que la key no puede leer.
- **Seguridad interna (#231):** toda vía NUEVA que cambie una clave tiene que exigir `_isGeneralAdminReq(req)` (o ser la propia con la
  clave actual) y llamar `_auditPasswordChange(req, target, via)`. Ninguna cuenta de staff entra ni recupera clave por SMS: no abrir eso.
  `StaffAudit` es la evidencia — no ponerle TTL ni guardar claves/tokens en `details`. El dueño de Seguridad es `isPanelOwner`
  (`PANEL_OWNER`), NO `isOwner` (Publicidad).
- **Permisos del staff (#233):** sección NUEVA del panel ⇒ sumar sus rutas a `STAFF_SECTION_API` (si no, ocultarla solo la saca del menú).
  Ruta nueva que cambie una clave / cree cuentas / bloquee / mueva plata ⇒ `_pwdChangeDenied` / `_canDo` / `_capMw` (no volver a chequear
  `req.user.role` a mano). Acción nueva ⇒ `STAFF_ACTIONS` + etiqueta en `SEC_ACTION_PERM_LABELS` del panel.
- **DOS `connectDB`**: el real es `config/database.js`; el de `src/models/index.js` NO
  se usa. No definir schemas en config/database.js.
- **Secrets por SSM**: no leer `process.env.X` al require; lazy getters. Los módulos
  `girox*` ya siguen ese patrón (getters + cliente HTTP on-demand); los 4 clientes
  viejos congelaban `process.env` en consts de módulo — no copiar ese patrón.
- **Código muerto de JUGAYGANA**: `jugaygana.js`, `jugaygana-movements.js`,
  `jugayganaService.js`, `jugayganaPublisherSessions.js`, `referralRevenueService.js` y
  `jugayganaUserLinkService.js` siguen en el repo pero **nadie los importa** (sólo se
  importan entre ellos y desde `scripts/_archive/`). Están para revertir. No agregarles
  llamadas nuevas ni "arreglarlos".
- **Montos en PESOS** — el ×100 murió con JUGAYGANA (§8).
- **`reference` = plata** (§4.4): repetida entre operaciones distintas ⇒ la segunda NO
  se acredita (vuelve `duplicate:true`); cambiada entre reintentos del mismo pago ⇒ se
  paga dos veces. La del reembolso sale del **periodKey**, no del RefundClaim.id (si
  saliera del id, el reintento tras un fallo falso pagaría doble).
- **Retiros: validar contra `available`, no `balance`** — el rollover está activo en
  1girox y parte del saldo puede estar bloqueado (§4.5).
- **Regalos = BONO 0, NO depósito** (2026-09-07): para acreditar un regalo usar
  `creditUserBalance` (bono 0 con precheck y fallback — §4.5), NUNCA `depositToUser`
  directo (figuraría como Carga en 1girox). El kill switch es
  `GIROX_GIFT_AS_BONUS=0`. La devolución de retiro rechazado es la excepción
  (plata real que vuelve → depósito). Tipo nuevo de Transaction en el panel ⇒
  etiqueta en getTransactionTypeLabel + botón de filtro + case del resumen (§6).
- **Rate limit 60/min es POR INSTANCIA** (`GIROX_MAX_RPM`, default 55): con N instancias
  el techo real es N×55. Si aparecen 429, BAJAR el valor (§4.3).
- **El netwin sale de la Partner API por username** (§4.6; 🪦 el scraping del panel
  con `giroxReportsService` y el gate por `giroxUserId` se fueron el 2026-07-31). Es
  **sólo casino** (`GIROX_NETWIN_SCOPE`) y POSITIVO = perdió.
- **Reembolsos = sobre plata REAL** (2026-09-11, ESPEC-REEMBOLSO): la base SIEMPRE
  descuenta lo regalado (`bonus.granted` oficial y/o nuestras Transactions de regalo).
  Al agregar un tipo nuevo de regalo (Transaction) sumarlo a `CASHBACK_GIFT_TX_TYPES`
  (server.js) o el acumulativo lo reembolsaría. El reembolso acumulativo cobrado
  cuenta como regalo (sin "reembolso del reembolso") — no excluirlo. El índice
  único de `CashbackClaim` (`userId+dateKey+seq`) y el plegado condicionado al ancla
  son la idempotencia multi-instancia: no tocarlos.
- **Credenciales hgcash: panel > SSM, cifradas con `JWT_SECRET`** (#215): rotar
  `JWT_SECRET` deja ilegible `Config['hgcashCredentials']` (el server cae a SSM y loguea
  ERROR; hay que recargar token+secreto en el panel). El webhook valida contra TODOS los
  secretos disponibles (`_hgcashWebhookSecrets`) — no volver a leer
  `process.env.HGCASH_WEBHOOK_SECRET` directo. `Config` baja las keys a minúsculas y
  Mongoose las castea también en los filtros: `Config.set` / `getConfig` /
  `Config.deleteOne` sobre la misma key coinciden; no cambiar ese `lowercase:true`.
- **Message TTL 3 días; Transaction permanente.** Snapshot en ChatDelay por eso.
- **ChatStatus se crea con actividad**, no al crear el usuario.
- **Atribución de publicista** se fija al registrar; el login NO la cambia. El referido
  (`?ref=`) tiene prioridad sobre publicista en el front.
- **publisher_admin**: endpoint nuevo para ese rol ⇒ sumarlo a
  `PUBLISHER_ADMIN_ALLOWED_PATHS`.
- **Publicidad = solo dueños (#221):** endpoint nuevo que liste/edite campañas,
  publicistas o influencers ⇒ `authMiddleware, adminMiddleware, ownerMiddleware`. Respuesta
  nueva que lleve `acquisitionCampaign/Publisher/Influencer` o `publisher` al panel ⇒
  pasarla por `stripPublicity` si `!(await canSeePublicity(req.user))`. Sección nueva del
  panel de publicidad ⇒ sumarla a la lista de `switchSection` y ocultar su nav con
  `_canSeePublicity()`. No confundir con el rol `publisher_admin` (vista propia, intacta).
- **`adminMiddleware` deja pasar 4 roles** — todo endpoint sensible re-chequea
  `role==='admin'` explícito (patrón #80; los CRÍTICOS ya están cerrados).
- **Bono automático = una sola fuente por carga y con tope**: `resolveAutoBonus` reserva
  atómico y `revert()` si falla; el bonus tipeado por el agente se pisa cuando hay bono
  pendiente (nota interna). No volver a poner "avisale al agente" en los textos.
  #240: el bono general compite ahí mismo (va el mayor, nunca se suman); un bono general que gana
  devuelve el reservado y NO pisa un bono MAYOR del cajero. `_auto.general` = salió el general.
- **Rollover GLOBAL encendido ⇒ el rollover de cada card se ignora** (#220): un flujo
  nuevo que acredite plata que NO es bono (comisiones, devoluciones) tiene que pasar
  `ignoreGlobalRollover:true` o saldrá con rollover. Y al revés: no "arreglar" un flujo
  leyendo `process.env`/Config propio por encima del cliente — el resolver de
  giroxService es la única fuente. Con global ON y x no permitido por la plataforma se usa
  el permitido siguiente (`effective`), nunca el crudo (la API rechaza `invalid_multiplier`).
- **NADA de RULETA por push** (owner 2026-08-30): la ruleta diaria no está activa.
  `notificationService.isRouletteText()` bloquea en las 5 funciones de envío FCM
  cualquier push cuyo título/cuerpo mencione ruleta/roulette/giro gratis/girá (o
  `data.source` roulette) — venga de un motor, de una regla/plantilla/lote editado
  en el panel o de un envío manual. Al boot, reglas y plantillas guardadas con
  ese texto se corrigen/desactivan. Si se reactiva la ruleta, quitar ese guard.
- **Tope 30% en bonos automáticos** (owner 2026-07-08): cap de lectura en
  `_getActivePromoBonus`, validaciones ≤30 en configs, plantillas bono_50/100
  eliminadas + guard en `_runStrategyLaunch`. Los botones manuales +50/+100 del modal
  de depósito QUEDAN (herramienta del agente).
- **Multi-instancia**: crons corren en cada instancia — la idempotencia vive en los
  índices únicos (slotKey, fireKey, chargeKey, userId+dateKey) — ahora reforzada por la
  `reference` de 1girox del otro lado. No dropearlos. La blacklist JWT de
  src/middlewares/auth.js, `generalLimiter` y el limitador de RPM de `giroxService` son
  por-instancia.
- **USERS_LIST_FIELDS** (`GET /api/admin/users`) y la proyección de
  `AUTH_USER_FIELDS` (authMiddleware): campo nuevo consumido ⇒ sumarlo al select.
- **onclick inline** en panel y PWA dependen de `window.*` — no renombrar exports sin
  actualizar los strings. En `renderUsers` las comillas SIMPLES del onclick con JSON
  son a propósito.
- **CACHE de assets por proceso** (`readFileCached`, `_indexHtmlBase`,
  `_adminHtmlRendered`): index.html/admin.js/css se leen 1 vez por proceso — cambios
  llegan con el redeploy (que reinicia). No agregar contenido dinámico por-request al
  HTML sin pasar por `renderIndexHtml`.
- **Firebase config duplicada** (index.html + firebase-messaging-sw.js) y VAPID key en
  el inline: cambiar en ambos lados.
- **`Campaign.hasGiroxKey` es un espejo** de `giroxApiKey` (que es `select:false`):
  cualquier camino que escriba o limpie la key TIENE que actualizar el booleano, o el
  panel muestra el badge equivocado.
- **CSP del casino embebido (#228):** el `frame-src` se arma con `_buildCspHeader(extra)`; el dominio de
  `/sys_casino_url` entra por `_setCasinoFrameOrigin`. Un dominio de casino nuevo que no pase por ahí deja el
  iframe en blanco. No volver a una CSP `const`.
- **Trampa del pop-up blocker en el botón CASINO**: la pestaña se abre ANTES del fetch,
  dentro del gesto del usuario. Mover el `window.open` después del `await` rompe el SSO
  en mobile (§4.9).
- **`GET /api/movements` quedó sin backend**: la Partner API no expone historial de
  apuestas/movimientos, así que `girox.getUserMovements()` devuelve siempre
  `not_supported` (explícito a propósito, para fallar claro en vez de con un TypeError).
  El endpoint responde 400. Si alguien lo necesita, hay que pedirlo a 1girox o sacarlo.
- **`_communityRecommendCard` (roulette.js)**: feature pedida por el owner que nunca
  se conectó — lee `VIP.state.communityLink*` que nadie setea (el wiring real de
  comunidad es `loadCommunity()` inline → `/api/config/community`). Es MEJORA
  PENDIENTE (reconectar seteando VIP.state desde loadCommunity), no código muerto.
- **`checkUsernameAvailability` (PWA)**: existe pero no se dispara — mejora pendiente.
- **vercel.json es un artefacto** de un deploy anterior; el deploy real es AWS EB.
- **Env DB_PASSWORD ya no se usa** (sección Base de Datos eliminada 2026-07-09).

## Cronograma de campañas programadas (#218, réplica del #190 de AUTOREEMBOLSOSjygactivo)

- **Modelo `ScheduledCampaign`**: `payload` = body exacto del POST de lotes, `parts[]` (tandas con
  `runAt`/`status`/`usernames`/`batchId`), `paused/cancelled`. Estado de la campaña derivado al leer.
- **`_createNotifBatchFromBody(body, user)`**: el cuerpo del `POST /api/admin/notif-batches` (stub de
  `res` → `{http, body}`). El endpoint y el programador llaman a la misma función: toda validación o
  efecto nuevo del lote va AHÍ.
- **Motor `_schedTick`** (setInterval 60 s en cada instancia): claim posicional
  `parts.$.status scheduled→sending`, crea el lote, marca sent/error; tanda colgada >15 min → error.
  Tandas: audiencia resuelta una vez y repartida sin repetir; cada tanda = lote `list`.
- **Rutas** `/api/admin/cronograma*` (+ `/api/admin/cronograma-report?month=`). `/api/admin/campaigns`
  es de publicistas: no reusar.
- **Rangos de audiencia**: `_notifInactiveRange` sobre la audiencia "inactivos"; campos `audienceDaysMax/dateFrom/dateTo/audienceLabel` en NotifBatch.
- **Panel**: sección 📅 Cronograma (calendario, lista con acciones, edición, comparativo semanal) +
  bloque "📅 Cuándo sale" en el formulario del lote.
- **#219 (réplica #191):** `kind:'push'` en ScheduledCampaign = aviso del compositor, enviado por
  `notificationRoutes.sendBatchPush` (wrapper de `POST /api/notifications/send-batch`) en chunks;
  `manual:true` = envío a mano registrado por `setPushLogHook`. El `GET` del cronograma suma lotes
  enviados a mano y ocurrencias de ScheduledNotif como ítems de sólo lectura.

## 10. Interruptores de funciones y modo de registro (#222, réplica de PICAROJA30)

- **`src/services/featureFlags.js`** — `Config['features']` = `{ datosIa, fraudRadar, notifCenter, autopilot,
  stories, legacyNotifs }`, **todo `false` por default**, cache 30 s por proceso. `isOn(name)`, `getAll()`,
  `set(patch, by)`. Rutas `GET/POST /api/admin/features` (POST solo admin general). Hooks `onFeaturesChanged(fn)`
  en server.js (p. ej. limpiar lo que una función programó al apagarla). Panel: COMANDOS → "🧩 Funciones"; los
  `.nav-item[data-feature]` se esconden si el flag está OFF (`applyFeatureNav`). Regla: **toda función replicada de
  PICA ROJA consulta su flag** en sus rutas (responder 404/`{ok:false}` apagada) y al principio de cada cron.
- `legacyNotifs` = el sistema automático anterior de esta página (reglas, encuesta, estrategia programada). Los envíos
  manuales no dependen de él.
- **Registro:** `Config['registrationMode']` `'open'|'invite'` (`getRegistrationMode`, `_inviteOnlyBlocks`). En
  `invite`, `/api/auth/register` y `/api/auth/send-register-otp` → `403 INVITE_ONLY` salvo código de referido real o
  campaña activa. Aviso `/sys_register_invite`. `GET /api/config/access` (público, nuevo en este repo) publica
  `registrationMode`, `registerInviteText` y `features.stories`; la PWA (`auth.js`) guarda `VIP.publicConfig`,
  dispara el evento `vip:public-config` y pone `body.reg-invite`.

### 10.1 Alertas de estafa y Datos IA (#223)

- **Alertas de estafa:** `src/services/fraudRadar.js` (`scan(deps,{days})`, `caseFile(deps,userId)`, `RULES`). Rutas
  `/api/admin/fraud/alerts|case/:id|review/:id`, gate `_fraudGate` (flag `fraudRadar` + admin general). Campos de
  `User`: `fraudFlags`, `fraudNotes`, `fraudReview{status legit|watch|null,by,at,note}`, `lastDevice`, `deviceIds`.
  Un cliente `legit` no vuelve a aparecer. Usa `PendingPayout`, `BankMovement`, `Transaction` y las stats batch de 1girox.
- **Datos IA:** `src/services/datosIaService.js` (`analyze`, `compare`, `project`, `review`, `dailyRetained`,
  `dayTotals`, `dateKeyART`; cache 5 min por proceso), modelos `AppSession` (TTL 180 d) y `DatosIaSnapshot` (TTL 2 años).
  `app.use('/api/admin/datos-ia')` = flag `datosIa` → admin general → clave (`Config['datosIaPinHash']`, header
  `x-datos-pin`, 423/429). Config: `datosIaPinHash`, `usdtRate`, `adSpend`, `adSpendTotal`, `otherPageStats`,
  `projectionCalibration`. `_diaPromoConfig` lee los getters de ESTA página (`getInstantCashbackConfig`,
  `getRefundTiersByPeriod`, `getInstallBonusPct`, `getBonusCapConfig`, `getDailyRouletteConfig`), cada uno en try/catch.
  `POST /api/activity/ping` (rol user) arma las sesiones y escribe `lastDevice`/`deviceIds`; apagado ⇒
  `{ok:false, off:true}`. Cliente: `public/js/activity.js` + `window.VIP_DEVICE` (index.html).

### 10.2 Historias (#224)

- Modelo `Story` (`src/models/Story.js`; `autoKey` único sparse, `mediaData` y `autoImg` con `select:false`; TTL no: vencen
  por `expiresAt` pero quedan en el panel). `User.storyBonus`.
- Rutas cliente: `GET /api/stories/public` (sin sesión), `GET /api/stories/active` (`off:true` si está apagado),
  `POST /api/stories/:id/view|click|react`, `GET /api/stories/:id/auto.svg|media`, `POST /api/stories/:id/claim-bonus`,
  `GET /api/stories/bonus`. Admin: `/api/admin/stories*`, `/api/admin/stories-autopilot*` (admin general). Gate `_storiesGate`.
- Motor: `_storyAutoTick` (5 min), `_storiesRepeatTick` (1 h); plan del día = `storyAuto.planDay(dayKey, matches, ctx)`;
  fotos = `storyImage.renderSvg(spec)` servidas en `/auto.svg` (CSP estricta). `STORY_IMG_VER` fuerza rearmar las fotos.
  Config: `storiesConfig`, `storyAutoMatches`, `storyGamesSnapshot`, `storyAutoDiag`.
- **Bono de historia en la carga:** `claimStoryBonusPercent` dentro de `resolveAutoBonus` (orden: app → código →
  ruleta → historia → lote; UN bono por carga). `settle`/`revert` mantienen los contadores de la Story. El flujo de
  carga (manual y hgcash) escribe el Transaction `bonus` con `metadata.source 'story_bonus'`. Un flujo de carga nuevo
  que pase por `resolveAutoBonus` lo hereda solo.
- PWA: `public/js/stories.js` (`VIP.stories = {init, load, loadPublic, open, openById, claimBonus, close, …}`), botón
  `#navHistorias` (header), anillo `#lgStoriesRing` (ingreso), visor `#storyViewer`; CSS en `chat.css` y `login.css`.
  El SW reenvía `data.url` de la push (`vip-open`).

### 10.3 Centro de avisos y piloto automático (#225)

- **Servicios puros:** `retentionJourney` (`STEPS`, `classify`, `pickStep`, `render`, `batchBody`), `weeklyReview`
  (`tuningFor`, `decide`, `reportText`), `arCalendar.specialDays(año)`. El estado vive en Config: `notifCenter`,
  `journeyTuning`, `journeyLast`, `refundRemindLast`, `weeklyReview`, locks `cronlock_*`. `User.notifPrefs {level,
  fatigue}`, `User.journey {segment, lastStep, sent[]}`.
- **Preferencias:** `data.kind` en toda push automática: `'promo'` (masivo), `'personal'` (lo suyo), sin kind = sistema.
  `sendPushIfOffline` y `notificationService.prefsFilter` las aplican; `bumpFatigue`/motor de lotes suman fatiga.
- **Lotes:** `giftType:'none'` (sólo aviso, modo window). `_resolveNotifBatchAudience` = wrapper (`appOnly`,
  `monthlyCap`, `dailyCap`, `rotGroup{n,k}`) sobre `_resolveNotifBatchAudienceBase`. Un flujo nuevo que arme lotes pasa
  esos campos en el body y hereda el tope.
- **Piloto:** `_autopilotMonthItems(mes, cfg)` arma el plan (días para todos vs grupos que rotan; textos del servicio; nunca
  nombran la ruleta); `_autopilotProgramMonth` crea `ScheduledCampaign` con `autoKey`; `_autopilotClearFuture` borra las
  futuras (al apagar, al cambiar el tope o cuando la revisión semanal cambia el nivel). Rutas: `/api/admin/notif-center`
  (GET/PUT/run), `/api/admin/weekly-review` (+/run), `/api/admin/cronograma-autopilot`, `/api/notifications/prefs`.
- **Diferencias con el gemelo:** sin aviso diario de reembolso (no hay rango diario acá), sin `DailyClose` (regalado /
  depositado sale de Transaction), sin cohortes de INICIO.

### 10.4 Sorteos (#241, réplica #271–#271d de BUFFALOGIROX; allá réplica de PICA ROJA)

> Los comentarios `#271x` del código son números del WORKLOG de la fuente. Todo arranca APAGADO.

- **Interruptores:** `featureFlags.sorteos` (COMANDOS → 🧩 Funciones) y, adentro, `Config['sorteos'].enabled`. Función apagada ⇒
  `GET /api/sorteos` responde `{enabled:false, off:true}`, las demás rutas 404 `FEATURE_OFF` (`_sorteoGate`), `_sorteoTick` devuelve
  `{off:true}`, `_sorteoNudgeTick` no hace nada; el ítem del panel (`data-feature="sorteos"`), `#btnSorteoExplain`, el ☰ `#menuSorteosBtn` y
  las tarjetas `[data-srt-cards]` quedan ocultos. `/api/config/access` informa `features.sorteos`.
- **Todo el server en UN bloque** de `server.js` entre `// ===== #271 SORTEOS` y `// ===== fin #271 SORTEOS =====` (antes del SPA fallback,
  después de `authMiddleware`). `scripts/test-sorteos-server.js` lo corta por esas marcas y lo corre en un `vm`: ruta o cron nuevo de
  sorteos va ADENTRO; si el bloque usa un identificador nuevo de afuera, hay que sumarlo a los mocks del test.
- **Reglas puras:** `src/services/sorteos.js` (defaults, `normalize`, `periodOf`, `computePoints`, tickets, `drawIndex`, Bases
  `terms(cfg, key, now, brand)`, `explainVars`, `drawKey` / `extraKey` / `prizeRef`, tiempos `FREEZE_H=6`, `REVEAL_H=48`, `MIN_GAP_H=12`,
  `MID_REVEAL_HOUR=20`, `commitBlock` / `revealBlock`). Modelos: `SorteoEntry` (anotados; único userId+key), `SorteoScore` (puntaje por
  período; único key+periodKey+userId), `SorteoTicket` (números correlativos; únicos key+periodKey+n y key+periodKey+userId+seq),
  `SorteoCounter` (contador atómico), `SorteoImage` (fotos de premios, ≤600 KB).
- **Motor `_sorteoTick`** (cada hora, 1ª a los 3 min): lock atómico con dueño (`_sorteoLock('tick')`, docs `Config['srtlock_*']`; si la
  base falla NO corre; al terminar queda "descansando" 50 min ⇒ una pasada por hora entre todas las instancias). Toma los que cargaron en el
  período (`SORTEO_REAL_DEP`), pide apostado/bono a 1girox (`girox.getPlayersStatsBatch`, ≤100 por request, tramos ≤85 días), calcula
  puntos y emite la DIFERENCIA de tickets (lo ya emitido se CUENTA en `SorteoTicket`). Batch caído ⇒ no toca puntajes. Diag en
  `Config['sorteodiag']`. Activación en `Config['sorteoactivated']` (un período que cerró antes de activar nunca se sortea; "⏮ Reiniciar
  activación" en el panel). El mensual también cierra el mes anterior (`prevPeriod`).
- **Sorteo verificable:** registro `Config['sorteodraws']` escrito POR CAMPO con escrituras condicionales (`_sorteoDrawSaveIf`, sin
  upsert; nunca guardar el objeto entero). Huella una sola vez → semilla una sola vez, con tiempos fijos (sin "adelantar"; el panel nunca
  recibe la semilla antes de revelar). Al publicar la huella se congela la lista de tickets que pueden ganar en docs aparte
  (`Config['srtfrz:<llave>:<hash16>']` + partes de 20.000) — anotados hasta el corte, sin bloqueados / `fraudFlags` / staff / multicuenta
  por banco — y el ganador es `lista[drawIndex(seed, llave, count)]`. 2° y 3° (`rankTop`) se congelan con la huella. SORTEO EXTRA: también
  huella → semilla (`draw-extra {step:'commit'|'reveal'|'discard'}`), mezcla `extraShuffle` (nunca arranca de sha256(semilla): esa es la
  huella pública).
- **Multicuenta por banco** (`_sorteoBankMulti`): `BankMovement.fromKey` compartido con otro `matchedUserId` (estados
  `SORTEO_BANK_STATES`), sin contar NUESTROS titulares (`_sorteoOurHolderKeys`: hgcash config, `Config['cbu'].titular`, cuentas hgcash y
  Finpro, normalizados con `_normName`). ⚠️ `fromKey` lo dejan Finpro y, desde el #241, el webhook de hgcash; los movimientos de hgcash
  anteriores no lo tienen.
- **Premios en plata** (SORTEO EXTRA y quincenales): SOLO `POST /api/admin/sorteos/:key/pay {kind:'extra'|'mid', periodKey, date?, userId}`
  (admin general) → `girox.creditGift(username, monto, { rolloverX: cfg.payout.rolloverX, reference: prizeRef(...) /* vip-srt-… */,
  description: 'REGALO — Premio del …', ignoreGlobalRollover: true })`. Pasos: lock `pay-<ref>` (6 min) → creditGift → `credited.<userId>`
  (`{at, amount, creditedAs, rolloverApplied, mergedOld, txId}`, condicional) → Transaction con id FIJO `srt-<ref>` (`type:'bonus'`,
  `metadata.source:'sorteo_prize'`, `metadata.sorteoRef`, `_giftMeta`; E11000 = ya existe) → `paid.<userId>` condicional (sólo si sigue
  siendo el ganador del acta). Reintento con `credited` ⇒ NO vuelve a llamar a creditGift. Falla en cualquier paso ⇒ `payErr` + 502
  "reintentá" (misma reference ⇒ `duplicate`). Aviso `/sys_sorteo_paid` cuando ESTA llamada escribió `paid`, con `{rollover}` =
  `_sorteoRolloverNote(rolloverApplied)` (si el texto de COMANDOS no la trae, se agrega al final). El monto que se guarda es SIEMPRE el del
  premio (nunca `mergedTotal`). Premios en especie: se entregan a mano (nota interna en el chat del ganador).
- **Rutas:** app `GET /api/sorteos`, `GET /api/sorteos/:key/frozen` ("ver lista": la PWA recalcula la huella con `crypto.subtle`),
  `POST /api/sorteos/:key/join` (requisitos: app, notificaciones, celular VERIFICADO `phoneVerified`, una carga, cuenta con 7 días y,
  opcional, "Comunidad" = clave `telegram`, link `/go/comunidad`), `GET /api/sorteos/img/:id`. Panel (`adminMiddleware`; editar / sortear
  / acreditar / aviso = admin general, `_sorteoOwnerOnly`): `GET|PUT /api/admin/sorteos`, `POST …/prize-image`, `…/recalc`,
  `GET …/:key/tickets`, `POST …/:key/draw/:step`, `…/:key/draw-extra`, `…/:key/pay`, `…/:key/reactivate`, `…/explain`, `GET …/stats`,
  `POST …/nudge/run`. `STAFF_SECTION_API.sorteos`.
- **Aviso semanal** (`_sorteoNudgeTick`, cada 10 min; lunes ART 12 h y 19 h): a quien cargó en 30 días y no se anotó al mensual, como LOTE
  sin regalo por `_createNotifBatchFromBody` (`giftType:'none'`, `dailyCap:1`, `monthlyCap` del Centro de avisos, `link:'/?open=sorteos'`).
  A las 10 h publica una historia (`app:sorteos`) SÓLO con `featureFlags.stories`. `NotifBatch.link` (sólo `/?open=<sección>`) lo aplica
  `_processOneNotifBatch`: `metadata.action` en el mensaje del chat y `url` en la push.
- **Soporte:** botón "🏆 Explicación del sorteo" en el header del chat del panel → `POST /api/admin/sorteos/explain` →
  `_sorteoSendSystemMessage` con `metadata.action:'sorteos'` (texto `/sys_sorteo_explain`); `chat.js` de la PWA pinta el botón
  `.srt-chat-btn` (visible sólo con `html.srt-on`). `GET /api/messages/:userId` proyecta `metadata`.
- **PWA:** `public/js/sorteos.js` (`VIP.sorteos = {init, load, open, close, join, step, terms, termsClose, frozen}`; arma su ventana
  `#srtModal`), `public/css/sorteos.css`. Entradas: ☰, tarjetas del inicio, push `/?open=sorteos` (y `vip-open` del SW), historia
  `app:sorteos`, botón del chat. `VIP.ui.showChatScreen` llama `VIP.sorteos.init()`.
- **Panel:** sección `#sorteosSection` (`loadSorteos` y compañía al final de `admin.js`).
- **Marca:** `SORTEO_BRAND = 'CARGAS 1GIROX'` (acá no hay equipos).
- Tests: `node scripts/test-sorteos-rules.js`, `test-sorteos-server.js`, `test-sorteos-front.js`.

## 11. Bancos con API: hgcash + Finpro, "Bancos automáticos", rotación y barra única (#235)

Réplica de los **#202, #207, #208, #209, #210, #212, #213, #214 y #216 de AUTOREEMBOLSOSjygactivo** (tal cual quedó allá). Finpro es el
SEGUNDO banco con API y convive con hgcash: comparten `BankMovement`, candados (`HgcashCharge`) y `hgcashAutoCarga`.
⚠️ En el código, los comentarios `#202`, `#207`…`#216` de bancos/Finpro son números del WORKLOG **de la fuente**, no de este repo (acá es todo el #235).
**Diferencias con la fuente:** la plata va por `giroxService` directo (acá no existe `plat`); no hay sección 🏦 Banco, bandeja, bajadas ni
cierre diario (lo que no carga solo queda `pending` en "Movimientos del banco"); no existe el chequeo de "comprobante a otro CBU" (#125 de
la fuente) ni `_systemFactsForAi`; el rol `cajero` entra en `_bankCanView` y el pago pasa por `_capMw('withdraw')`.

### 11.1 Las tres llaves generales (panel 🏛️ Bancos — Configuración → 🏦 Bancos automáticos)
| Llave | Config | Lee | Valores |
|---|---|---|---|
| Por dónde ENTRAN las cargas | `hgcash.enabled` + `Config['finpro'] = {enabled, mode}` | `getHgcashConfig()` / `getFinproConfig()` | hgcash / finpro / both / none |
| Por dónde SALEN los retiros | `Config['bankProvider']` | `getBankProvider()` | `'hgcash'` (default) \| `'finpro'` |
| Qué cuenta VE el cliente | `Config['bankShown']` | `getBankShown()` | `'hgcash'` (default) \| `'finpro'` \| `'manual'` |

`bankShown` decide QUIÉN puede reescribir `Config['cbu']`: `_hgApplyActiveToConfigs` solo lo toca si es `'hgcash'`, `_fpApplyShownToCbu` solo si
es `'finpro'`; con `'manual'` nadie (queda lo de la card de CBU). Al reescribirlo **no se hereda nada de la cuenta anterior** (un alias viejo
mandaría la plata a la otra cuenta). `_bankLabel(provider)` da el nombre para textos; `_bankCfgForMovement(m)` devuelve la config
(enabled/mode/umbrales) del banco de ESE movimiento. Sin tocar nada tras el deploy todo sigue como antes (hgcash / hgcash / hgcash, Finpro apagado).

### 11.2 Cuentas Finpro (`Config['finproAccounts']`)
`{ accounts: [{ key:'f1'…, label, apiKeyEnc, apiSecretEnc, webhookSecretEnc, …Last4, bankId, account, fromCvu, extraCvus, baseUrl, alias, bank,
titular, cuit, incomingEnabled }], activeKey, incomingMode:'all'|'active', switchedBy/At }`. Cifrado con `_credEncrypt` (clave derivada de
JWT_SECRET, igual que las de hgcash). Cada instancia lo descifra a los 9 s y cada 15 s (`_loadFinproCredentials` → `_fpAccounts`,
`_fpActiveKey`, `_fpIncomingMode`) y pone la cuenta EN USO como estado global de `src/services/finproService.js`. Sin cuentas en el panel valen
las env/SSM (`FINPRO_API_KEY/SECRET/ACCOUNT/FROM_CVU/WEBHOOK_SECRET/API_URL`) como pseudo-cuenta `key:null` (`_fpEnvAccount`, se guarda `'env'`).
- **EN USO** = paga retiros (si `bankProvider='finpro'`) y es lo que ve el cliente (si `bankShown='finpro'`). Las demás = **respaldo**.
- **Quién recibe:** `_fpAccountReceives(a)`; `_fpMovementAutoOff(m)` da el motivo si la cuenta del movimiento no carga sola (lo usa
  `_hgMovementAutoOff`, que cubre los DOS bancos — es el único punto de control de "no se carga solo").
- **Contexto por cuenta:** toda operación de `finproService` acepta `ctx`; `_fpCtx(a)` lo arma y **`_fpCtxFor(key)`** lo resuelve para un pago
  existente (devuelve `{ok:false}` si esa cuenta ya no está: nunca cae en otra cuenta).
- **#212:** una cuenta (hgcash o Finpro) no se guarda sin CBU/CVU de 22 dígitos + alias.

### 11.3 Cargas entrantes por Finpro
1. **Webhook secundario** `POST /api/finpro/webhook` (público, firmado HMAC-SHA256 de `timestamp.body` con `X-Webhook-Signature` /
   `X-Webhook-Timestamp`; fail-closed en producción sin secreto). La cuenta sale del CVU destino (`_fpAccountForCvu`), si no del secreto que
   firmó, si no la en uso. → `_finproIngestIncoming` crea el `BankMovement` (`movementId 'fp:<notification_id>'`, `provider:'finpro'`,
   `accountKey`; dedupe por id y por coelsa) → `hgcashMatchFromMovement`. Entrante a un CVU no cargado, o saliente → `_finproIngestLedger`
   (`matchStatus 'ignored'`; un saliente con el coelsa de un retiro nuestro queda `outKind 'payout'`).
2. **Verificación del comprobante** (respaldo si el webhook no llegó): `hgcashMatchFromComprobante` → `_finproVerifyComprobante` →
   `_finproVerifyAcross` (`transfers/verify/incoming` por coelsa, o monto+fecha con ventana de 180 min, a todas las cuentas que reciben).
   Confirmada → ingesta + carga. No encontrada → `Comprobante.finproVerifyStatus='pending'` y `_finproReverifyTick` reintenta cada 2 min hasta
   90 min. Ambigua / sin monto confirmado / titular distinto → revisión con nota interna 🟣, NO se carga.
3. La carga es la de siempre (`hgcashAutoCarga`: claims atómicos, `HgcashCharge` por coelsa, mínimo, guard de duplicados, bono automático con
   `resolveAutoBonus`, `girox.depositToUser` con `reference vip-hg-<coelsa|movementId>`), con el modo (sombra/auto) del banco del movimiento.
   Nota interna nueva (#207): "⚠️ transfirió a la cuenta X, que NO es la que está en uso" (la carga entra igual).

### 11.4 Retiros
`POST /api/admin/payouts/:id/pay` → banco = `body.provider` (#213, pagar ESTE retiro por el otro banco) o `getBankProvider()`. Si es Finpro →
`_payPayoutViaFinpro`: cuenta en uso fresca, resuelve alias (`accounts/information`), reclamo atómico → `paying`, `_deductChipsAtConfirm`
(el mismo de hgcash), guarda `fpProcessId` (uuid), `fpTransactionId`, `fpAccountKey` y manda UN lote (`transfers/cvu`, `withCvuLock` por CVU de
origen). `0201` = aceptado. Sin respuesta → queda `paying` con `fpAccepted:null` y `_finproSyncPayout` (poll hasta 24 h, botón sincronizar,
callback) pregunta `processes/status` → `processes/{id}/result` con la cuenta que pagó y aplica vía `handlePayoutStatusWebhook(p, 'finpro')`.
**Webhook principal** `POST /api/finpro/callback`: decide desde el payload solo si la firma es válida Y habla del `fpProcessId` vigente; si no,
es una pista y se consulta. `GET /api/admin/payouts` trae `bankProvider`, `bankAccount`, `otherBank`, `otherReady`, `otherAccount`.
Botones del retiro en el chat (#214): **Pagar / Pagar nuevamente** (banco elegido) · **Pagar con otro banco** (el otro banco con API, si está
listo) · **Ya lo pagué por fuera** (`pay-other-bank`: solo MARCA pagado a mano; antes se llamaba "Pagar con otro banco").

### 11.5 Rotación automática de cuentas (`Config['bankRotation']`, todo APAGADO por defecto)
`{ enabled, onFailure, failChecks (2/3/5), onLimit, crossBank, movePayouts, loop, limits:{'hgcash:a1':{day,month,next,skip}…}, log }` (`skip` = fuera de la rotación, §11.11).
`_bankRotationTick` (cada 2 min por instancia) mira la cuenta EN USO del banco que ve el cliente (`getBankShown()`; "manual" = no rota):
(1) **tope** — lo que ENTRÓ por esa cuenta hoy / este mes (`_rotUsage`: `BankMovement` Inbound, hora Argentina; cuenta también los
movimientos sin `accountKey`, #210); (2) **caída** — N controles seguidos sin respuesta (`_rotProbe`: hgcash `/accounts` con su token, Finpro
saldo). Destino: el elegido en "Al rotar pasa a" (`limits[id].next`, #213) si está disponible; si no la siguiente cuenta que recibe, tiene
CBU/CVU para mostrar, responde y no llegó a su tope — primero el mismo banco, el otro solo con `crossBank` (cambia `bankShown`; con
`movePayouts` y solo por CAÍDA también `bankProvider`). **Vueltas (#216):** si TODAS llegaron al tope del DÍA arranca otra vuelta
(`Config['bankRotationLap'] = {dayKey, n}`; en la vuelta N el tope vale N×). El tope del MES no da vueltas. Usa los mismos caminos que el botón
(`_hgActivateAccount` / `_fpActivateAccount`). Candado atómico `Config['bankRotationLock']` (5 min). Avisa por Telegram (si está configurado)
y guarda los últimos 30 cambios. Endpoints `GET/POST /api/admin/bank-rotation` (`?probe=1` prueba las cuentas; solo admin general).

### 11.6 Barra única de cuentas (#208) y endpoints
`GET/POST /api/admin/bank-in-use` (`_bankCanView`: admin, depositor, withdrawer, cajero): lista TODAS las cuentas de los dos bancos; elegir una
= cuenta EN USO de su banco + `bankShown` a ese banco (los retiros no se tocan). **Acá no hay sección 🏦 Banco**: la barra (`#bankInUseBar`)
vive arriba de 🏛️ Bancos — Configuración (que solo ve el admin general); para los demás roles el cambio queda por API, igual que ya pasaba con
`POST /api/admin/hgcash/accounts/:key/activate`.
Resto (después de `authMiddleware`; credenciales y llaves = solo admin general): `GET/POST /api/admin/banks` · `GET/POST /api/admin/bank-provider`
· `GET/POST /api/admin/finpro/config` · `GET/POST /api/admin/finpro/accounts` · `DELETE …/:key` · `POST …/:key/activate` · `POST …/:key/incoming`
· `POST …/accounts/incoming-mode` (ver/rotar/pausar/modo: `_bankCanView`) · `GET /api/admin/finpro/balance` · `GET /api/admin/finpro/diag` ·
`POST /api/admin/finpro/verify` · `GET /api/admin/hgcash/movements?provider=hgcash|finpro` (los movimientos traen `hgAccount {key,label,active,bank}`).
Todas las rutas de escritura están en `STAFF_SECTION_API.banksConfig` (#233).

### 11.7 Trampas
- **Nunca se reenvía un lote de Finpro sin respuesta**: se consulta con `_finproSyncPayout`. No reusar un `process_id` salvo que el lote anterior
  haya sido ACEPTADO por la misma cuenta. Un lote `hgStatus 'enviando'` (`_finproInFlight`, tope 15 min) no se consulta.
- **Rechazo seguro** = sin error de red, http < 500 y (4xx salvo 408/429, o código de la tabla de errores). Todo lo demás es "no se sabe".
- Después del envío, todo `updateOne` del pago va con `{ id, fpProcessId, status: 'paying' }` (no pisar lo que otro resolvió).
- **Cambio de banco con un intento previo:** `PendingPayout.hgSendUnknown` (envío a hgcash sin respuesta) frena el pago por Finpro hasta que el
  agente confirme (`confirmOtherBank`; el server responde 409 `needsConfirm`). hgcash consulta a Finpro antes de pagar un retiro con
  `fpProcessId` no rechazado. `handlePayoutStatusWebhook`: ERROR solo actúa sobre `paying`; un estado de un banco no toca un pago que salió por
  el otro, y un DONE cruzado dispara la alerta "POSIBLE PAGO DOBLE".
- Un pago existente se consulta con `_hgTokenFor(p.hgAccountKey)` / `_fpCtxFor(p.fpAccountKey)`, nunca con la cuenta en uso. Un flujo nuevo que
  pague guarda `hgAccountKey` / `fpAccountKey`. No se editan credenciales/CVU ni se borra una cuenta con pagos `paying` suyos.
- La verificación carga el monto que CONFIRMA Finpro, nunca el de la imagen. Finpro **no informa reversiones**.
- La URL base por defecto (`mw-dev.finpro.com.ar`) dice "dev" pero es la que la fuente usa en PRODUCCIÓN (#209): el panel no lo avisa.
- `BankMovement.provider` falta en los documentos viejos (= hgcash): filtrar con `{ $in: ['hgcash', null] }`.
- El HTML del panel NO debe repetir ids: el bloque de hgcash estaba DUPLICADO entre COMANDOS y Bancos — Configuración (quedó así desde el #230;
  `getElementById` agarraba la copia de COMANDOS). El #235 sacó la copia de COMANDOS.
- Tests: `node scripts/test-finpro-accounts.js`, `node scripts/test-finpro-webhook.js`, `node scripts/test-bank-rotation.js`. Recortan bloques
  reales de `server.js` por marcadores de texto (`const FINPRO_DEFAULTS`, `async function _banksPayload`, `const _finproLastProcessByCvu`, …):
  si se renombra uno, actualizar el test.

### 11.8 Candado anti pago doble entre cuentas / bancos (#237, réplica #219 de AUTOREEMBOLSOSjygactivo)
La idempotencia de cada banco solo vale DENTRO de una cuenta (hgcash: `externalID`; Finpro: `process_id`). Todo camino que mande un retiro
llama, antes de reclamar el `PendingPayout`, a **`_payoutResendGuard(payout, banco, cuenta, cbuDestino, confirmado)`** (devuelve `null` o
`{ http, body }` para responder tal cual): (1) salida del banco ya registrada con el id del retiro → `alreadySent`, nunca se paga otra vez;
(1b) desde que se pidió el retiro salió el mismo monto al mismo CBU por fuera de la app (`outKind:'unknown'`) → `needsConfirm` antes del
primer envío; (2) desde el primer envío salió el mismo monto al mismo CBU/CVU sin ligar a otro retiro → `needsConfirm`; (3) reintento por
otra cuenta u otro banco → `wait` durante `PAYOUT_RESEND_COOLDOWN_MS` (2 min) y después `needsConfirm` si el envío anterior no quedó `rejected`.
Justo antes del POST al banco: **`_payoutNoteSend(id, banco, cuenta, quién)`**; con la respuesta: **`_payoutNoteResult(id, 'accepted' |
'rejected' | 'unknown', detalle)`** (`PendingPayout.lastSend*` + `sendLog`). En hgcash la cuenta que paga se fija al empezar el pedido
(`_hgAcctPay` / `_hgTokPay`) y el token viaja explícito (`createCashOut({ token })`, `resolveHgcashAccountId({ acct })`): nunca el global.
El panel muestra `wait` / `alreadySent` con un cartel fijo y `needsConfirm` con la confirmación de siempre (`confirmOtherBank`); el cartel
de confirmación dice "SALE POR: <banco · cuenta>".
Test: `node scripts/test-payout-guard.js` (recorta el bloque entre `const PAYOUT_RESEND_COOLDOWN_MS` y `async function _payPayoutViaFinpro`).

### 11.9 Retiro "VERIFICANDO" y cartel del chat (#237, réplica #221)
- **Estados que ve el operador** (cartel `loadPayoutBanner`, `GET /api/admin/payouts?status=chat`): `pending_review` → RETIRO PENDIENTE;
  `failed` con `verifyLeftSec>0` → 🛑 VERIFICANDO (sin botones); `paying` → ⏳ EN PROCESO (solo "Consultar estado"); `failed` → PAGO FALLADO
  (botones). `status=chat` solo trae `paying`/`failed` con `lastSendAt` de las últimas 24 h. El listado agrega `verifyLeftSec` y `sendLabel`.
- **Ventana de verificación (solo hgcash):** `PendingPayout.verifyUntil` + `hgSendUnknown`; `_payoutVerifyLeft/_payoutVerifyBlock` (junto al
  candado). La abre la rama de fallo de `/pay` cuando hgcash no responde claro (red / 5xx / 408 / 429; `PAYOUT_VERIFY_MS` = 3 min); la
  cierran `handlePayoutStatusWebhook` (`_wasUnknown`: el banco lo tiene → `paying`/pagado; ERROR → liberado) y el webhook de movimientos
  (salida `outKind:'payout'` done → DONE). Mientras dura: `/pay` (los dos bancos), `/pay-other-bank`, `/cancel` y `/dismiss` → 409.
  ⚠️ Trampa: toda ruta nueva que cambie el estado de un `PendingPayout` desde `failed` tiene que llamar a `_payoutVerifyBlock` antes.
- **Evento de socket `payout_update`** `{ userId, id, status }` a la sala de admins: refresca el cartel.

### 11.10 Pagos por fuera de la app y comprobante Finpro (#237, réplica #220)
- **Salientes clasificados:** el webhook de hgcash marca cada `BankMovement` `Outbound` con `outKind`: `'payout'` + `payoutId` si trae
  `externalID` (la app SIEMPRE manda el id del retiro), `'sweep'` si el `externalID` empieza con `sweep-` (bajada de un proyecto hermano
  que comparta la cuenta: este repo NO tiene bajadas) y `'unknown'` si no trae. Los de Finpro ya los clasificaba `_finproIngestLedger`
  (por el coelsa del retiro). Los salientes de hgcash anteriores al #237 no tienen `outKind`.
- **Saliente externo:** un `Outbound` con `outKind:'unknown'` es una transferencia que la app no originó (alguien la cargó en el panel del
  banco). `_alertUnknownOutbound(movementId)` se dispara al registrarlo (webhook hgcash y webhook de Finpro tras `_finproIngestLedger`):
  espera 20/60/120 s por si se vincula a un pago nuestro (`hgTxId`/`hgTransactionId`, `fpCoelsaId`), reclama `raw._extAlertAt` (una alerta
  por movimiento) y avisa por Telegram; si hay un `PendingPayout` de 48 h con mismo monto (±1) y CBU, nota adminOnly en el chat (POSIBLE
  PAGO DOBLE si está `paying`/`paid`; PAGADO POR FUERA si `pending_review`/`failed`). ⚠️ Trampa: todo saliente NUEVO que origine la app
  tiene que quedar vinculado (`externalID` / `payoutId`) o va a disparar esta alerta.
- **Comprobante Finpro:** `maybeSendFinproReceipt(payout, coelsaId)` en la rama DONE de `handlePayoutStatusWebhook` (hgcash sigue con
  `maybeSendPayoutReceipt`). Texto por `renderSystemCommand('/sys_payout_receipt_finpro')`, idempotente por `receiptSentAt`.

### 11.11 Código COELSA del comprobante y cuenta fuera de la rotación (#237, réplica #219)
- La IA devuelve `codigo_coelsa` además de `numero_operacion` (`comprobanteAiService`, `normCoelsa`: 22 alfanuméricos con letras y números)
  → `Comprobante.coelsaCode`. Lo usan `_comprobanteMatchesMovement` (regla 1b: == `BankMovement.coelsaCode`) y `_finproVerifyInputFor`
  (consulta por código; si no confirma, se prueba por monto + fecha y solo se adopta si confirma una única transferencia). Una verificación
  por MONTO que no alcanza para decidir NO pone el comprobante en `needs_review`: sigue matcheable para el aviso del banco que llega después.
  (Acá el servicio de IA es el de prompt único con JSON libre: solo se le sumó ese campo.)
- `bankRotation.limits[id].skip === true` → nunca es destino de `_bankRotate` y, si está en uso, `_bankRotationTick` no hace nada con ella.

### Cuenta en uso: cambio manual y registro (#236)
Cualquier rol del panel menos `comunidad` cambia la cuenta que ve el cliente con el botón fijo "🏦" (`bankQuickChip`, `admin.js`) →
`POST /api/admin/bank-in-use` (`_bankCanSwitch`). Todo cambio MANUAL (ese botón, la barra, o "USAR ESTA" en las cards de hgcash/Finpro)
queda en `Config['bankSwitchLog']` vía `_bankSwitchLog` (quién, rol, hora, de cuál a cuál); se lee con `GET /api/admin/bank-in-use/log`.
Un camino nuevo que cambie la cuenta en uso a mano tiene que llamar a `_bankSwitchLog`.

### 11.12 De qué cuenta sale cada retiro (#239, réplica #223 de AUTOREEMBOLSOSjygactivo)
`_payoutPickSource(body, monto)` → `{ provider, key }` (key `null` = la cuenta en uso de ese banco). Prioridad: `body.source`
(cuenta elegida para ESE retiro, botón "🏦 Elegir cuenta") > `body.provider` (#213) > `Config['payoutSource'].mode`:
`active` (default) · `fixed` · `richest` (mayor saldo entre `_paySlots()`, las cuentas de los dos bancos que pueden pagar;
saldos por `_paySlotInfo`, caché 20 s). La ruta `/api/admin/payouts/:id/pay` lo deja en `req._paySrc` y los dos caminos (hgcash y
`_payPayoutViaFinpro`) pagan con esa cuenta; si la elegida ya no está cargada → 400 (no se cae sola a otra). El candado §11.8 recibe la
cuenta real y el pago guarda `hgAccountKey` / `fpAccountKey` como siempre.
En hgcash, la cuenta REAL que debita un perfil la decide `_hgPickApiAccount` (fijada a mano `payAccountId` > única > CBU > titular >
id guardado > adivinar): un token puede ver varias cuentas. Una cuenta adivinada no se guarda en el perfil. `_hgLastApiPick` recuerda
lo último resuelto (para la nota interna, `_hgDebitNote`).
**Candado por cuenta REAL (#239c, réplica #223c):** el envío guarda `PendingPayout.lastSendAccountId` (id de la cuenta del banco) con
`_payoutNoteSend(id, bank, account, by, realAccountId)` y `_payoutResendGuard(…, confirmed, realAccountId)` trata como "otra ruta" al
mismo perfil con otra cuenta real (espera de 2 min + confirmación); Finpro no pasa cuenta real. `resolveHgcashAccountId({ acct })` (un
pago) no usa el respaldo "último movimiento": sin cuenta cierta devuelve null y el pago no sale. `_payoutPickSource(body, monto, prev)`:
en `richest`, un reintento con envío anterior no rechazado vuelve por la misma cuenta (`why:'retry-same'`); un perfil hgcash sin secreto
de webhook no se elige solo si otro perfil tiene secreto (`_paySlotNoWebhook`, `noWebhook` en el payload). Titulares: `_hgNameKey`
(compacto, igualdad) y `_hgNameContains` (palabras enteras, nunca la etiqueta); `_normName` es OTRA cosa (identidad bancaria /
anti-multicuenta). Alta/edición de perfil con token nuevo: `_hgIdForNewToken(prof, v)` (única, o por CBU/titular; si no, null). La
respuesta de `/pay` trae `paidFrom`.
Endpoints: `GET /api/admin/payout-sources` (admin / withdrawer / cajero) · `POST /api/admin/payout-sources` y
`POST /api/admin/hgcash/accounts/:key/pay-account` (solo admin general; en `STAFF_SECTION_API.banksConfig`). El listado
`GET /api/admin/payouts` suma `payFrom`, `paySources`, `payFromReady`. Panel: bloque `payoutSrcBox` en la card de Bancos automáticos
(`loadPayoutSources`, `savePayoutSource`, `pinHgPayAccount`) y `choosePayoutAccount` / `payPayout(id, confirm, provider, source, label)`.
**Trampas:** la rotación (§11.5) y "USAR ESTA" no cambian de dónde salen los retiros si el modo es `fixed` / `richest`; un flujo nuevo
que pague dentro de `/pay` no debe leer `_hgActiveKey` / `_fpActiveAccount()` directo (usar `req._paySrc`); nunca volver a tomar "la
primera de la lista" de `GET /accounts`. Test: `node scripts/test-payout-source.js`.

---

## 12. CBU por DNI (#242, réplica del #242 de AUTOREEMBOLSOSjygactivo) — APAGADO de fábrica

A los clientes cuyo DNI cae en un rango se les muestra un **CBU especial** (cuenta sin carga automática); al resto, el de siempre.

- **Llaves:** `featureFlags.dniCbu` (🏛️ Bancos — Configuración → 🔌 Funciones de banco, #243) + `Config['dniCbu']` (`enabled, desde, hasta, cbu, alias, titular, banco,
  ownDocs`). `dniCbu.normalizeConfig` solo da `active:true` con todo completo y válido. `_dniCbuActive()` devuelve la config activa o `null`.
- **Archivos:** `src/services/dniCbu.js` (reglas puras; igual al de la fuente salvo el rol `cajero`), bloque `// ===== #242 CBU POR DNI`
  de `server.js` (después de las rutas de `registration-mode`), bloque `// ====== #242 CBU por DNI` de `admin.js`.
- **Decisión:** `_cbuForUser(userId)` → `{ cbu, special, why }`. Sin función activa devuelve `getConfig('cbu')` sin leer al usuario. Con
  función: `dniCbu.decide(user, cfg)` — `cbuMode:'special'` ⇒ especial; `'normal'` ⇒ el de todos; si no, DNI con fuente conocida dentro de
  `[desde, hasta]` (comparación numérica) ⇒ especial. Solo `role:'user'`. Cualquier error ⇒ el de todos.
- **Salidas que pasan por la función (las 4 que le muestran el CBU a un cliente en este repo):** `GET /api/config/cbu`,
  `POST /api/cbu/request`, `POST /api/messages/welcome` (`{cbu}`), `POST /api/admin/send-cbu` (botón CBU del panel). Los lectores de
  `Config['cbu']` que quedan (8) son del panel / bancos / sorteos: no le hablan al cliente. Este repo NO tiene IA de auditoría del chat
  (`_systemFactsForAi` de la fuente): no hay nada que enganchar ahí.
- **Modelo `User` (todos `select:false`, sin default):** `dni, dniSource ('manual'|'bank'|'comprobante'), dniAt, dniRef (mov:<id> / comp:<id> /
  admin:<user>)`, `dniPrev*` (el anterior al reemplazo), `dniOther*` + `dniOtherCount` (documento distinto que NO pisó; el contador es
  de ESE documento), `dniSharedSeen`, `cbuMode, cbuModeBy, cbuModeAt`. Quien los necesite los pide con `+campo`. Índices parciales
  `dni_exists_1` / `cbuMode_exists_1` (`$exists:true`). `BankMovement.fromCUITSource` (sin default) y `'special_cbu'` en
  `Comprobante.bankMatchStatus`.
- **Lo NUESTRO (`_dniCbuOwn`)**: documentos (`ownDocs` + CUIT de cuentas Finpro + `_dniCbuOwnAuto`: `toCUIT` de entrantes y `fromCUIT` de
  salientes de los últimos 120 días, memoria 15 min, `maxTimeMS`), nombres de titulares (config, hgcash, Finpro, los que informa el
  banco) y CBU/alias (el de todos, cuentas con API, la especial). Si esa lectura del banco todavía no se pudo hacer (`autoOk:false`),
  del comprobante NO se aprende (`skip:'own_unknown'`).
- **Aprender el DNI** (todo termina en `_dniCbuApply`: plan de `dniCbu.planApply` + escritura condicional + chequeo cruzado):
  - **Banco** — `_dniCbuLearnFromMovement(movementId, userId)`, un solo enganche: `hgcashAutoCarga`, después de marcar el movimiento
    `auto_charged`, sin `await`. Reglas en `dniCbu.docFromMovement`: entrante, `auto_charged` + `chargeSource:'auto'`, vinculado a ese
    usuario. **Adaptación de este repo:** `BankMovement` no tiene `chargeSource` (acá no existe la bandeja con "asignar a mano" de la
    fuente). `_dniCbuLinkOf(m)` le pone `chargeSource:'auto'` SOLO a un movimiento sin ese campo, `auto_charged` y con
    `matchedComprobanteId` (acá `auto_charged` lo escribe únicamente `hgcashAutoCarga`, siempre con el comprobante que mandó ese
    cliente; la carga a mano deja `manual_charged`). hgcash: `fromCUIT`. Finpro: clave de `FP_ORIGIN_KEYS` en `raw` (anidada; se saltean
    objetos cuyo nombre indica destino / cuenta; dos valores distintos ⇒ nada), o `fromCUIT` con `fromCUITSource === 'coelsa:<ese
    documento>'`, o consulta a Coelsa (`needLookup`).
  - **Comprobante** — `_dniCbuLearnFromComprobante`, reglas en `dniCbu.docFromComprobante(r, own)`: destino nuestro leído
    (`accountIn`: sufijo de ≥ 6 dígitos o alias), origen no nuestro, nombre del ordenante presente y `nameLike` falso contra los
    nuestros y contra el destinatario, documento válido, distinto del destinatario y no nuestro.
  - Descartes comunes: empresa, verificador malo, igual a `toCUIT` / documento del destinatario, documento nuestro.
- **IA de comprobantes (`comprobanteAiService.js`):** acá el pedido es UN texto (`PROMPT`, sin salida estructurada). Con
  `analyzeComprobante(content, { payerDoc: true })` se manda `PROMPT_DOCS` (= `PROMPT` + los dos campos `documento_origen` /
  `documento_destino` + sus dos claves en el JSON); sin eso el pedido es byte a byte el de siempre. Los documentos vuelven en
  `payerDocs`. Con documentos pedidos, `rawText` (que va a la base) se arma por LISTA BLANCA (`safeRawText`: las 11 claves de siempre,
  valores escalares; lista / objeto envuelto / algo anidado ⇒ `null`), nunca con el texto crudo; y si la lectura de siempre no pudo
  (dos objetos, objeto + frase) se toma el primer objeto balanceado que trae la clave principal `es_comprobante` (`parseFirstJsonObject`; sin esa clave no se
  rescata nada). Sin documentos
  pedidos nada de esto corre.
- **Comprobantes — orden en `analyzeComprobanteFromMessage`:** `_dniCbuComprobanteDest` (solo configuración) → `Comprobante.create`
  (con `special_cbu` si va a la especial) → `_dniCbuAfterComprobante(...)` SIN await (notas + DNI) → matcheo del banco (salvo especial).
- **Finpro — marca:** `_finproIngestIncoming` guarda `fromCUITSource` si el aviso trae `fromCuitSource:'coelsa'` (solo lo pone el webhook
  tras `lookupPayerCached`, con la llave prendida). Un aviso posterior que cambia `fromCUIT` pone su marca o la quita en la misma escritura.
- **Rutas (`/api/admin/dni-cbu/*`, 404 `FEATURE_OFF` con la llave apagada):** `GET|POST config`, `POST user/:userId/dni` y `POST backfill`
  = admin GENERAL (`dniCbu.canAdmin` + `_isGeneralAdminReq`; acá no hay equipos, así que hoy equivale a `role === 'admin'`); `GET user/:userId` = admin, depositor, withdrawer,
  cajero; `POST user/:userId/mode` = admin, depositor, cajero. `comunidad`, publicistas y clientes: nada. `config` y `backfill` están en
  `STAFF_SECTION_API.commands` (solo escritura); la ficha y el modo (`user/*`) están en `STAFF_SECTION_API.chats` ('all'): con Chats oculto a un rol dan 403 `SECTION_HIDDEN` y
  `send-cbu` no le devuelve `special` (`_dniCbuChatsHidden`).
- **Registro del staff (`StaffAudit`):** el middleware global guarda el cuerpo de cada escritura; `_AUDIT_SECRET_RX` incluye `^dni$`, así
  el DNI que carga a mano el admin general queda como `***`.
- **Notas internas del chat:** las reciben todos los roles del panel (incluida `comunidad`) ⇒ no llevan el DNI, ni enmascarado.
- **Panel:** tarjeta `dniCbuHeader` / `dniCbuForm` en 🏛️ Bancos — Configuración (#243, réplica #245: debajo de "💳 Datos de pago", antes
  en COMANDOS), cartel `#chatDniCbuBanner` en el chat, distintivo `cbuSpecial` en Usuarios; `loadDniCbuCard()` se llama desde
  `loadBankFeatures` (que corre en `loadBanksConfigSection`) y al cambiar la llave en `saveBankFeatures`.
- **Dónde se prende (#243, owner: "todo lo de BANCO / CBU se activa desde Bancos — Configuración"):** la llave `dniCbu` está en el bloque
  "🔌 Funciones de banco" de 🏛️ Bancos — Configuración, NO en COMANDOS. Misma llave `Config['features']`, pero RUTA PROPIA (#244):
  `GET/POST /api/admin/bank-features` (el GET devuelve solo las llaves de `featureFlags.BANK_KEYS`; el POST acepta SOLO esas y descarta el
  resto, corre `_onFeaturesChanged` y devuelve todas las llaves después). El panel manda solo las que cambiaron y suma las del GET al menú
  sin pisar las demás. COMANDOS → 🧩 Funciones sigue con `/api/admin/features` y filtra las de banco con `bankKeys`.
  Secciones ocultas: `dni-cbu/config`, `dni-cbu/backfill` y `bank-features` son de `banksConfig` (escritura); `/api/admin/features` sigue
  en `commands`. Así un admin general con COMANDOS oculto y Bancos visible prende la llave sin 403 (era la limitación del #243, resuelta).
  Una llave NUEVA de banco se suma a `BANK_KEYS` (y entra sola en la ruta nueva).

- **Sin la lista automática no se aprende (#242c / #242d):** `_dniCbuOwn` devuelve `autoOk` (= `_dniCbuOwnAuto` pudo leer el banco
  al menos una vez en esta instancia; lista vacía también vale) y `autoFailSince`. Con `autoOk:false` ni
  `_dniCbuLearnFromComprobante` ni `_dniCbuLearnFromMovement` aprenden (`skip:'own_unknown'`), la recorrida contesta 503
  `OWN_UNKNOWN` antes de buscar la tanda y sin avanzar, y la tarjeta lo avisa. Un fallo se reintenta al minuto y conserva lo leído
  antes; `failSince` guarda el primer fallo de la racha y pasada 1 hora (`DNI_CBU_OWN_STALE_MS`) la tarjeta avisa que se sigue
  usando la última lista (`autoOk` no cambia). La lectura en curso es UNA por instancia (`_dniCbuOwnAutoBusy`; depende de que
  `_dniCbuOwnAutoRead` no pueda rechazar, de `maxTimeMS` 8000 en las agregaciones y de `socketTimeoutMS` 45000 de la conexión).
  **Recuperación:** lo salteado del BANCO vuelve con la recorrida (camina `BankMovement`); lo salteado de un COMPROBANTE no lo
  recupera nadie (ese cliente sigue con el CBU de todos; DNI a mano si hace falta).
  **Límite conocido:** `autoOk` / `failSince` y sus avisos son de la instancia que atiende la tarjeta, no de todas.
- **Varias cuentas especiales con tope y rotación (#245, réplica #244):** `Config['dniCbu'].accounts[]` (hasta 3, clave fija por fila
  `s1`–`s3`, `limitDay` / `limitMonth` en pesos o null, `paused`) + `onAllFull` (`normal` = todas llenas ⇒ el CBU de todos; `restart` =
  otra vuelta: tope DIARIO × vuelta, el MENSUAL es duro). Forma vieja de una cuenta ⇒ `s1`. `dniCbu.pickAccount(cfg, usage)` elige SIN
  estado la primera sin pausar que no llegó al tope; `_cbuForUser` la muestra y la anota en `User.cbuShownKey` / `cbuShownCbu` /
  `cbuShownAt`. Lo cargado: `_dniCbuDepositAcct(user, null, null)` (en `/api/admin/deposit`, antes del `Transaction.create`; acá no hay
  origen ni movimiento elegido) marca `metadata.dniCbuAcct` + `dniCbuCbu` según el comprobante especial reciente
  (`Comprobante.dniCbuAcct` / `dniCbuCbu`) o la cuenta mostrada, SIEMPRE por CBU (las filas se pueden reordenar). Después del create,
  `_dniCbuUsageTouch()`. `_dniCbuUsage` agrega hoy / mes argentino (`dniCbu.artBounds`) las marcadas sin `metadata.movementId` (índice
  parcial `dniCbuAcct_ts`); `usageForCfg` las asigna a cada cuenta por su CBU. Memoria 20 s (con generación), 5 s sin reintentar tras
  un fallo; sin lectura ⇒ la primera cuenta. Límite propio de este repo: una carga manual que consume un movimiento del banco
  (`hgcashConsumeOnManualDeposit`) no queda con `movementId` y suma igual (rota antes). Despliegue por tandas: no tocar la tarjeta
  mientras convivan instancias viejas.

**Trampas:**
- Toda fuente NUEVA de DNI automático mira `own.autoOk` antes de aprender (y devuelve `skip:'own_unknown'`); no dar por leída una lectura fallida.
- Todo lugar NUEVO que muestre o valide el CBU frente al cliente pasa por `_cbuForUser`; no leer `Config['cbu']` directo.
- No guardar nunca un CUIT/CUIL en `User.dni`, ni sacar el DNI de texto libre: siempre `dniFromIdDoc` sobre un campo de ORIGEN.
- No ampliar `LINK_SOURCES` / `LINK_STATES` (vínculos a mano) ni aflojar "destino nuestro leído" del comprobante sin que el owner lo
  pida: son las defensas contra anotar el documento de un tercero o el NUESTRO (incidente de la auditoría: comprobante de un pago nuestro).
- **Si se agrega una asignación a mano de transferencias (bandeja) que deje el movimiento `auto_charged`, tiene que escribir
  `chargeSource` (≠ `'auto'`) en el `BankMovement`**: sin el campo, `_dniCbuLinkOf` lo toma por carga automática. El test falla si
  aparece otro escritor de `matchStatus:'auto_charged'`.
- Un documento de Finpro sin marca o sin clave inequívoca no se usa; no volver a deducir "vino de Coelsa" por descarte.
- No poner `await` a `_dniCbuAfterComprobante` / `_dniCbuLearnFromMovement` en los flujos de carga.
- No sumar el CBU especial a `Config['cbu']`, la rotación ni las cuentas de un banco: dejaría de ser "sin carga automática".
- #245 (réplica #244): un flujo NUEVO de carga manual que pueda recibir plata de una cuenta especial tiene que marcar la Transaction
  con `_dniCbuDepositAcct` (si no, esa plata no cuenta para el tope y la rotación se queda corta). La marca solo sirve SIN
  `metadata.movementId`. La clave de cuenta es la fila del panel: no reordenar las filas en el código.
- `special_cbu` es un valor nuevo de `Comprobante.bankMatchStatus`: quien liste comprobantes "sin matchear" tiene que saber que existe.
- El DNI no va en claro a logs, notas, webhooks, exports, `StaffAudit` ni respuestas a la app. Nunca escribir `dni: null` (usar `$unset`).
- Si se cambia `PROMPT` de la IA de comprobantes, `PROMPT_DOCS` se arma a partir de él; si no encuentra la línea
  `- fecha:` o el cierre de las claves queda en `null`: el server arranca igual, lo avisa por log y NO se piden documentos (se pierde
  la fuente "comprobante" hasta corregir las anclas).
- Límite: el DNI "por el banco" es el de quien pagó (ver WORKLOG #242, límites conocidos).
- Test: `node scripts/test-dni-cbu.js` (con control de mutación).

## 13. Registro compartido entre apps (#249, réplica del #251 de AUTOREEMBOLSOSjygactivo) — APAGADO de fábrica

**👥 Lista de repetidos (solo lectura):** `sharedLedger.event()` copia a `repeats` (TTL 180 días) los avisos de `REPEAT_KINDS`; `repeats()` los junta con
`events` y `groupRepeats` une cuentas por comprobante. Ruta `GET /api/admin/shared-ledger/repeats`. No bloquea ni marca a nadie.

`src/services/sharedLedger.js` (copia BYTE A BYTE de la fuente: es el protocolo común; ninguna función tira, contesta `{unavailable}`) + bloque
`// ===== #251 REGISTRO COMPARTIDO` … `fin` de `server.js`. Segunda conexión de mongoose, perezosa, `BANK_SHARED_URI`.

- **Llaves:** `featureFlags.sharedLedger` (🏛️ Bancos — Configuración) + `Config['sharedLedger'].mode` `warn` | `block`. `_sharedMode` lee las dos
  directo de la base; si falla vale el último modo conocido (sin lectura previa, apagado).
- **Nombre de la app:** `BANK_SHARED_APP` o el dominio de `PUBLIC_BASE_URL` (`_projectLabel`). Distinto en cada app.
- **Colecciones:** `transfers` (`_id` = clave; `app`, `state` `claimed` → `charged`, `token`; TTL 180 d), `receipts` (imagen / COELSA),
  `unlinked` (cargas a mano sin transferencia, 3 d), `people` (hash de titular → apps donde cargó), `apps` (latido), `events`.
  Titulares, CUIT y CBU van como sha256; los usuarios, en claro.
- **Claves:** `c:<COELSA>` y `m:<banco>:<movementId>` (hgcash: el `id` del aviso; Finpro: `fp:…`). Se reclaman todas o ninguna.
- **Reclamo:** `_sharedClaim` justo antes de `girox.depositToUser` en `hgcashAutoCarga` y en `POST /api/admin/deposit`. `_sharedRelease` (siempre
  con `await`) solo si la carga seguro no entró: falló antes de la plataforma o `_sharedSureNotIn(result)`. Lo dudoso queda tomado; el
  reintento de esta app lo vuelve a conseguir.
- **Si frena (`block`):** devuelve el bono reservado y suelta `HgcashCharge`. Otra app ya la cargó ⇒ `duplicate` + `sharedTakenBy`; solo
  tomada, sin base común o con un intento fallido acá (`chargeAttempts`) ⇒ `needs_review`.
- **Carga manual:** `_hgManualCandidate` (solo lee; el mismo criterio que consume después) dice qué transferencia reclamar; sin candidata, en
  `block` se miran los comprobantes del cliente (COELSA, o titular + monto en 24 h). Frenada ⇒ 409 `SHARED_TAKEN` y el panel ofrece
  confirmar (`sharedForce`): la transferencia ajena queda excluida del consumo (`excludeIds`) y se reclama la siguiente igual, si hay. Base común
  caída ⇒ carga con advertencia. Con el registro prendido también cuentan las `shadow_matched` de las últimas 24 h. Solo suelta el reclamo si la
  transferencia sigue como se la vio (`_sharedReleaseManual`: acá no se reserva antes de cargar y la automática usa el mismo reclamo).
- **A mano sin transferencia:** va a `unlinked` y, con UN solo comprobante de ese monto con COELSA (sin forzar), se anota `c:<COELSA>` como cargada.
- **Duda propia:** `chargeAttempts > 0` o `chargeError` con "SIN CONFIRMAR" / "verificar en la plataforma" (`_sharedPrevTry`; lo escribe `_sharedNoteUnsure`
  tras una carga a mano sin respuesta clara). Nada la cierra sola: nota de POSIBLE CARGA DOBLE. Se cierra (`duplicate`, con la duda escrita) cuando el
  cajero fuerza y la otra app ya la cargó. Quien escriba otro `chargeError` encima suma `_sharedKeepDoubt(anterior)`.
- **`_sharedSyncTick` (1 min):** anota, primero lo más nuevo, lo cargado acá en los últimos 3 días (`BankMovement.sharedSync`: `ok` | `conflict` = POSIBLE CARGA DOBLE, chat +
  Telegram), marca lo pendiente que cargó otra app y lee el historial de titulares (`Config['sharedledgerpeople']`; se relee al prender).
- **Reclamo sin terminar de otra app:** Movimientos del banco → "🔓 Soltar" (admin general; más de 30 min y nunca algo ya cargado). Si
  el reclamo ya no existe limpia el texto y lo dice.
- **Rutas:** `/api/admin/shared-ledger` (GET / POST), `/remove-app`, `/release`: solo admin general, en `STAFF_SECTION_API.banksConfig`.
- Test: `node scripts/test-shared-ledger.js`.
