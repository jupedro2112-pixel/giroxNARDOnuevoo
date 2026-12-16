#!/usr/bin/env node
// #248 (réplica #279c de BUFFALOGIROX): el alta PÚBLICA nunca vincula un jugador que ya existe en 1girox.
// Chequeos de texto sobre server.js (no hay node_modules local para levantar el server).
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

let ok = 0;
function t(name, fn) { fn(); ok++; console.log('OK  ' + name); }

function routeBody(sig) {
  const i = src.indexOf(sig);
  assert.ok(i >= 0, 'no encuentro la ruta ' + sig);
  const rest = src.slice(i + sig.length);
  const j = rest.search(/\napp\.(get|post|put|patch|delete)\(/);
  return rest.slice(0, j < 0 ? rest.length : j);
}
function before(body, a, b, msg) {
  const ia = body.search(a), ib = body.search(b);
  assert.ok(ia >= 0, msg + ': falta ' + a);
  assert.ok(ib >= 0, msg + ': falta ' + b);
  assert.ok(ia < ib, msg + ': el rechazo tiene que ir ANTES de ' + b);
}

t('register: rechaza alreadyExists (400) antes de User.create / ChatStatus / ReferralEvent', () => {
  const b = routeBody("app.post('/api/auth/register',");
  assert.match(b, /if \(jgResult\.alreadyExists\) \{[\s\S]{0,300}?status\(400\)\.json\(\{ error: 'Ese nombre de usuario ya está en uso\. Elegí otro\.' \}\)/);
  before(b, /if \(jgResult\.alreadyExists\)/, /User\.create\(/, 'register');
  if (/ChatStatus/.test(b)) before(b, /if \(jgResult\.alreadyExists\)/, /ChatStatus/, 'register');
  if (/ReferralEvent/.test(b)) before(b, /if \(jgResult\.alreadyExists\)/, /ReferralEvent/, 'register');
});

t('register-quick (cerrado con 410): también rechaza alreadyExists antes de User.create', () => {
  const b = routeBody("app.post('/api/auth/register-quick',");
  assert.match(b, /return res\.status\(410\)/);
  assert.match(b, /if \(jgResult\.alreadyExists\) return res\.status\(400\)\.json\(\{ error: 'Ese nombre de usuario ya está en uso\. Elegí otro\.' \}\)/);
  before(b, /if \(jgResult\.alreadyExists\)/, /User\.create\(/, 'register-quick');
});

t('landing/signup: rama master rechaza alreadyExists (409) antes de User.create; rama publicista exige success', () => {
  const b = routeBody("app.post('/api/landing/signup',");
  assert.match(b, /if \(r\.alreadyExists\) \{[\s\S]{0,200}?status\(409\)\.json\(\{ error: 'No pudimos crear tu cuenta con ese nombre\. Probá de nuevo\.' \}\)/);
  before(b, /if \(r\.alreadyExists\)/, /User\.create\(/, 'landing');
  assert.match(b, /createUserAsPublisher\([\s\S]{0,80}?\);\s*\n\s*if \(!r\.success\) \{/);
  assert.doesNotMatch(b, /syncStatus = 'linked'/);
});

t('ninguna ruta PÚBLICA (sin authMiddleware) llama a syncUserToPlatform sin cortar alreadyExists', () => {
  const re = /\napp\.(post|put)\('([^']+)',([^\n]*)/g;
  let m;
  while ((m = re.exec(src))) {
    if (/authMiddleware|adminMiddleware/.test(m[3])) continue;
    const b = routeBody("app." + m[1] + "('" + m[2] + "',");
    if (!/syncUserToPlatform\(/.test(b) || !/User\.create\(/.test(b)) continue;
    assert.ok(/if \((jgResult|r)\.alreadyExists\)/.test(b), 'ruta pública ' + m[2] + ' vincula sin cortar alreadyExists');
  }
});

t('login sigue vinculando, pero SOLO después de validar la clave contra 1girox', () => {
  const b = routeBody("app.post('/api/auth/login',");
  before(b, /girox\.validateCredentials\(username, password\)/, /User\.create\(/, 'login');
  assert.match(b, /if \(!gxAuth\.valid\)[\s\S]{0,200}?status\(401\)/);
  assert.match(b, /giroxSyncStatus: 'linked'/);
});

console.log(`\n${ok} OK`);
