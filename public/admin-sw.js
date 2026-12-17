
/**
 * Service Worker para Admin Panel - Sala de Juegos
 * Maneja notificaciones push y caché de la app
 *
 * IMPORTANTE: Incrementar CACHE_VERSION en cada deploy para forzar
 * la invalidación del caché en dispositivos con la app instalada.
 */

// ============================================
// FIREBASE CLOUD MESSAGING — handler de background del panel admin.
// Sin esto, los push al admin con la app cerrada no se mostraban (este SW
// no importaba el SDK y no había handler de background).
// ============================================
try {
    importScripts('/lib/firebase/9.1.2/firebase-app-compat.js');
    importScripts('/lib/firebase/9.1.2/firebase-messaging-compat.js');
} catch (localImportErr) {
    console.warn('[SW-Admin] Firebase SDK local no disponible, cayendo a gstatic:', localImportErr && localImportErr.message);
    importScripts('https://www.gstatic.com/firebasejs/9.1.2/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/9.1.2/firebase-messaging-compat.js');
}

const firebaseConfig = {
    apiKey: "AIzaSyAjZuVIxNY-SrnihkyNVupZ8AhXX6qxAxY",
    authDomain: "saladejuegos-673fa.firebaseapp.com",
    projectId: "saladejuegos-673fa",
    storageBucket: "saladejuegos-673fa.firebasestorage.app",
    messagingSenderId: "553123191180",
    appId: "1:553123191180:web:277eb460ef78dab8525ea9",
    measurementId: "G-3ZJRT0NCTE"
};
firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

// Bump this version with every deploy so the admin PWA always loads fresh code.
const CACHE_VERSION = 'v83'; // v83: 👥 quiénes usan el mismo comprobante en varias apps · v82: registro compartido — '🔓 Soltar' dice bien qué pasó y limpia el aviso (#249b) · v81: 🔗 Registro compartido entre apps en 🏛️ Bancos — Configuración, apagado de fábrica (#249, réplica #251 de AUTOREEMBOLSOSjygactivo) · v80: 🪪 CBU por DNI — hasta 3 cuentas especiales con tope diario / mensual y rotación (#245, réplica #244 de AUTOREEMBOLSOSjygactivo) · v79: 🔌 llaves de banco con ruta propia /api/admin/bank-features (#244) · v78: 🔌 CBU por DNI se prende en 🏛️ Bancos — Configuración (tarjeta 🪪 movida de COMANDOS) (#245 réplica) · v77: 🪪 CBU por DNI #242d (la recorrida cortada muestra el motivo) · v76: 🪪 CBU por DNI — tarjeta en COMANDOS (solo admin general), cartel '🏦 CBU ESPECIAL' + DNI en el chat y distintivo en Usuarios; apagado de fábrica (#242, réplica del #242 de AUTOREEMBOLSOSjygactivo) · v75: sección 🏆 Sorteos + botón 'Explicación del sorteo' en el chat (#241, réplica #271–#271d de BUFFALOGIROX) · // v74: toast de la carga manual distingue el bono GENERAL de carga del bono pendiente del cliente (#240b) · // v73: 🎉 Bono general de carga en COMANDOS (#240, réplica #267/#268/#270 de BUFFALOGIROX) · // v72: correcciones de la auditoría del #239 (aviso 'SALIÓ POR', cuentas sin webhook marcadas, moneda y estado en el selector de cuenta) (#239c, réplica #223c de AUTOREEMBOLSOSjygactivo) // v71: 💸 '¿De qué CUENTA salen los retiros?' (en uso / fija / la de más saldo), saldos por cuenta, '🏦 Elegir cuenta' en cada retiro y la cuenta real de hgcash por titular/CBU (#239, réplica #223 de AUTOREEMBOLSOSjygactivo) // v70: regalo a un jugador con bono activo → UNIFICAR / bono sin rollover / depósito (radios en Rollover GLOBAL) + tarjetas 'Regalos que 1girox muestra como Carga' y 'Bonos anteriores unificados' en Transacciones (#238, réplica #236–#239 de CARGASGIROXactivo) // v69: candado anti pago doble entre cuentas/bancos + cartel SALE POR + tilde 'entra en la rotación' + cartel del retiro con VERIFICANDO / EN PROCESO / FALLADO (#237, réplica #219–#221 de AUTOREEMBOLSOSjygactivo) // v68: cambiar la cuenta en uso desde cualquier pantalla + registro de cambios (#236) // v67: Finpro como segundo banco con API (hasta 3 cuentas) + 🏦 Bancos automáticos (cargas / retiros / cuenta que ve el cliente) + 🔁 rotación automática de cuentas (caída, topes, destino, vueltas) + barra única de cuentas + pagar un retiro con el otro banco (#235, réplica #202–#216 de AUTOREEMBOLSOSjygactivo) // v66: rol CAJERO = cargas + retiros en una sola cuenta (#234, réplica PICAROJA #1126) // v65: 👁️ Qué ve y 🔐 qué puede hacer cada tipo de admin en 🛡️ Seguridad (reemplaza al #232; réplica BUFFALOGIROX #249/#250, #233) // v64: permisos por rol del #232 (reemplazado) // v63: 🛡️ Seguridad interna del staff — registro con IP + huella del dispositivo, solo el dueño de Seguridad (PANEL_OWNER); Usuarios abre para el depositor (#231, réplica BUFFALOGIROX #245-#248) // v62: sección propia 🏛️ Bancos — Configuración debajo de COMANDOS con todo lo de bancos (#230, réplica #224 de CARGASGIROXactivo) // v61: hasta 3 cuentas hgcash con cuenta ACTIVA rotable con un botón, cargas automáticas por todas/solo la en uso y pausa por cuenta (#229, réplica #223/#223b de CARGASGIROXactivo) // v58: Publicidad solo para DUEÑOS (card 👑 Dueños en COMANDOS, sidebar/guardas) (#221) // v57: card 'Rollover GLOBAL de bonos' en COMANDOS (#220, réplica #278 de PAUTANUEVAsantino) // v56: programar desde 'Redactar notificación' + calendario con TODAS las notificaciones (avisos push, lotes a mano, plantillas automáticas) (#191) // v55: 📅 Cronograma: campañas programadas, calendario mensual, tandas, rangos de días/fechas y comparativo semanal (réplica #190 de AUTOREEMBOLSOSjygactivo) // v54: tope propio por lote (% completo hasta $X + Y% del resto) (réplica #189 de AUTOREEMBOLSOSjygactivo) // v53: el secreto hgcash de AWS ya no se acepta si hay uno en el panel (#216). v52: Banco automático — cards "Cuenta hgcash conectada" (token+secreto desde el panel, #320) y "Reenviar los avisos a otras páginas" (#326) // v51: banner del bono app sin '100%' para reclamos viejos sin % congelado // v50: lotes — tope del % en el cartel, horas para usar el bono tras canjear, resumen canjeó/cargó/venció (réplica #172/#173) // v49: premios configurables de la ruleta diaria (%/plata/sin premio + probabilidades) + tope de bonos automáticos + toast/banners de bono automático // v48: % del bono por instalar la app editable en COMANDOS + banners del chat con el % congelado de cada cliente // v47: card "Reembolso acumulativo" en Configuración + etiqueta/filtro del reembolso acumulativo en Transacciones // v46: Transacciones con ruleta / rakeback / nivel VIP (etiquetas, filtros, tarjetas, total regalos) // v44: mensajes de sistema del chat — INTERNOS (adminOnly) en VERDE con etiqueta "🔒 INTERNO"; automáticos al cliente siguen naranja con 🤖
const CACHE_NAME = 'admin-sala-' + CACHE_VERSION;

// Only pre-cache stable assets (icons rarely change).
const PRECACHE_URLS = [
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png'
];

// Main admin files that must always be fetched fresh from the network after a
// redeploy so admins never run stale admin.js code.
function isNetworkFirst(url) {
    return (
        url.includes('/adminprivado2026/') ||
        url.includes('admin.js') ||
        url.includes('admin.css') ||
        url.includes('manifest.json')
    );
}

// Verifica si una URL pertenece a Cloudflare u otros dominios de seguridad
// que NUNCA deben pasar por el caché del SW.
function isCloudflareOrSecurityUrl(url) {
    try {
        const parsed = new URL(url);
        return (
            parsed.hostname === 'challenges.cloudflare.com' ||
            parsed.hostname.endsWith('.cloudflare.com') ||
            parsed.pathname.startsWith('/cdn-cgi/')
        );
    } catch (e) {
        return false;
    }
}

// Instalación del Service Worker
self.addEventListener('install', (event) => {
    console.log('[SW-Admin] Instalando Service Worker', CACHE_VERSION);
    
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW-Admin] Pre-cacheando recursos estables');
                return cache.addAll(PRECACHE_URLS);
            })
            .catch((err) => {
                console.log('[SW-Admin] Error al pre-cachear:', err);
            })
    );
    
    self.skipWaiting();
});

// Activación del Service Worker
self.addEventListener('activate', (event) => {
    console.log('[SW-Admin] Service Worker activado', CACHE_VERSION);
    
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        console.log('[SW-Admin] Eliminando cache antiguo:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
    
    self.clients.claim();
});

// Interceptar fetch requests
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') {
        return;
    }

    const url = event.request.url;

    // CLOUDFLARE FIX: nunca interceptar navigation requests.
    // Igual que en firebase-messaging-sw.js: si el SW intercepta una
    // navegación y Cloudflare redirige a challenges.cloudflare.com,
    // el challenge falla porque la respuesta se sirve en el contexto URL
    // incorrecto. Dejando pasar las navegaciones, el challenge se resuelve
    // correctamente y la pantalla de "red incompatible" desaparece.
    if (event.request.mode === 'navigate') {
        console.log('[SW-Admin] Navigation request - pasando al navegador nativo:', url);
        return;
    }

    // Excluir URLs de Cloudflare y seguridad.
    if (isCloudflareOrSecurityUrl(url)) {
        console.log('[SW-Admin] URL de seguridad excluida del caché:', url);
        return;
    }

    if (url.includes('/api/') || 
        url.includes('/socket.io/')) {
        return;
    }

    if (isNetworkFirst(url)) {
        // Network-first con `cache: 'no-store'`: ignora el caché HTTP del
        // navegador para que admin.js / index.html / admin.css siempre lleguen
        // frescos del servidor tras un deploy (el caché del SW queda solo como
        // respaldo offline).
        event.respondWith(
            fetch(event.request, { cache: 'no-store' })
                .then((response) => {
                    if (response && response.status === 200 && response.type === 'basic') {
                        // Only cache same-origin ('basic') responses.
                        // Opaque cross-origin responses are excluded intentionally
                        // to avoid caching errors or security issues.
                        const responseToCache = response.clone();
                        caches.open(CACHE_NAME).then((cache) => {
                            cache.put(event.request, responseToCache);
                        });
                    }
                    return response;
                })
                .catch(() => {
                    console.log('[SW-Admin] Red no disponible, buscando en caché:', url);
                    return caches.match(event.request);
                })
        );
    } else {
        // Cache-first for icons and other stable assets.
        event.respondWith(
            caches.match(event.request)
                .then((response) => {
                    if (response) {
                        return response;
                    }
                    return fetch(event.request)
                        .then((networkResponse) => {
                            if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
                                return networkResponse;
                            }
                            const responseToCache = networkResponse.clone();
                            caches.open(CACHE_NAME)
                                .then((cache) => {
                                    cache.put(event.request, responseToCache);
                                });
                            return networkResponse;
                        });
                })
                .catch(() => undefined)
        );
    }
});

// Notificaciones en background del panel admin (FCM SDK). Cuando el admin
// tiene la app cerrada, FCM entrega el mensaje acá y se muestra la notif.
messaging.onBackgroundMessage((payload) => {
    console.log('[SW-Admin] Notificación en background:', payload);
    const notif = (payload && payload.notification) || {};
    const webNotif = (payload && payload.webpush && payload.webpush.notification) || {};
    const data = (payload && payload.data) || {};
    const title = notif.title || webNotif.title || 'Panel Admin';
    const body = notif.body || webNotif.body || 'Tenés una notificación nueva';
    const icon = notif.icon || webNotif.icon || '/icons/icon-192x192.png';
    return self.registration.showNotification(title, {
        body: body,
        icon: icon,
        badge: '/icons/icon-192x192.png',
        tag: data.tag || 'admin-notification',
        data: data,
        vibrate: [200, 100, 200]
    });
});

// Manejar click en notificación
self.addEventListener('notificationclick', (event) => {
    console.log('[SW-Admin] Click en notificación:', event);
    
    event.notification.close();
    
    const notificationData = event.notification.data;
    let url = '/adminprivado2026/';
    
    if (notificationData && notificationData.url) {
        url = notificationData.url;
    }
    
    if (event.action === 'close') {
        return;
    }
    
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                for (const client of clientList) {
                    if (client.url.includes('/adminprivado2026/') && 'focus' in client) {
                        return client.focus();
                    }
                }
                if (clients.openWindow) {
                    return clients.openWindow(url);
                }
            })
    );
});

// Escuchar mensajes desde la app
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    // NOTA: el handler SHOW_NOTIFICATION fue removido junto con el handler
    // 'push' manual. La app admin no postMessage-ea al SW para mostrar
    // notificaciones; usa el SDK FCM (background) o muestra UI in-app
    // (foreground). Este listener solo gestiona SKIP_WAITING.
});

console.log('[SW-Admin] Service Worker cargado', CACHE_VERSION);

