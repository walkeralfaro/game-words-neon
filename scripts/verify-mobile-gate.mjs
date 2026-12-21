import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initMobileGate, isTouchDevice } from '../src/mobileGate.ts';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

// Static contract: the HTML/CSS hooks stay present.
assert.match(html, /name="viewport"[\s\S]*viewport-fit=cover/);
assert.match(html, /id="mobile-gate"[\s\S]*hidden/);
assert.match(html, /id="mobile-start"[\s\S]*ENTRAR EN PANTALLA COMPLETA/);
assert.match(css, /\.mobile-gate\[hidden\]\s*\{\s*display:\s*none;/);
assert.match(css, /position:\s*fixed;[\s\S]*inset:\s*0;[\s\S]*z-index:\s*10;[\s\S]*display:\s*grid;[\s\S]*place-items:\s*center;/);
assert.match(css, /env\(safe-area-inset-top\)/);
assert.match(css, /height:\s*100vh;\s*height:\s*100dvh;/);
assert.match(css, /min-height:\s*56px;/);
assert.match(css, /touch-action:\s*manipulation;/);
assert.match(css, /:focus-visible/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);
assert.match(css, /orientation:\s*portrait/);
assert.match(css, /margin-inline:\s*12px/);
assert.match(css, /#app\s*\{[^}]*overflow:\s*hidden;/);

// Interactive children inside scrollFactor(0) containers must own
// scrollFactor(0) for Phaser 4 hit-testing (Container.setScrollFactor's
// updateChildren skips inherited mixin properties at construction time).
const fixedInteractiveFiles = [
  ['src/game/systems/TouchControls.ts', 2],
  ['src/game/systems/Hud.ts', 1],
  ['src/game/systems/RoomHud.ts', 2],
  ['src/game/systems/FullscreenToggle.ts', 1],
  ['src/game/scenes/GameScene.ts', 1],
];
for (const [file, minCount] of fixedInteractiveFiles) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const count = (source.match(/\.setScrollFactor\(0\)/g) ?? []).length;
  assert.ok(count >= minCount, `${file} sets scrollFactor(0) on its interactive children (${count}/${minCount})`);
}

function makeClassList() {
  const set = new Set();
  return {
    add(...names) { names.forEach((name) => set.add(name)); },
    contains(name) { return set.has(name); },
    toggle(name, force) {
      const next = force === undefined ? !set.has(name) : Boolean(force);
      if (next) set.add(name); else set.delete(name);
      return next;
    },
  };
}

function makeElement(id) {
  const listeners = new Map();
  return {
    id,
    hidden: id === 'mobile-gate',
    textContent: id === 'mobile-start' ? 'ENTRAR EN PANTALLA COMPLETA' : '',
    classList: makeClassList(),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click() {
      for (const fn of listeners.get('click') ?? []) fn({ type: 'click' });
    },
  };
}

function makeEnv({ coarse, maxTouchPoints, requestFullscreen, orientationLock }) {
  const elements = {
    'mobile-gate': makeElement('mobile-gate'),
    'mobile-gate-help': makeElement('mobile-gate-help'),
    'mobile-start': makeElement('mobile-start'),
  };
  const fullscreenListeners = [];
  const body = makeElement('body');
  const root = {
    requestFullscreen: requestFullscreen
      ? (options) => requestFullscreen(options)
      : undefined,
  };
  const doc = {
    body,
    documentElement: root,
    fullscreenElement: null,
    getElementById(id) {
      return elements[id] ?? null;
    },
    addEventListener(type, fn) {
      if (type === 'fullscreenchange') fullscreenListeners.push(fn);
    },
  };
  const screen = {
    orientation: orientationLock
      ? { lock: (value) => orientationLock(value) }
      : undefined,
  };
  const win = {
    matchMedia(query) {
      return { matches: query === '(pointer: coarse)' && Boolean(coarse) };
    },
    navigator: { maxTouchPoints: maxTouchPoints ?? 0 },
    screen,
  };
  const dispatchFullscreenChange = () => {
    for (const fn of fullscreenListeners) fn({ type: 'fullscreenchange' });
  };
  return { doc, win, elements, body, root, dispatchFullscreenChange };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// 1) Desktop: never shown, no touch-device class.
{
  let requested = 0;
  const env = makeEnv({ coarse: false, maxTouchPoints: 0, requestFullscreen: () => { requested += 1; } });
  assert.equal(isTouchDevice(env.win), false);
  initMobileGate(env);
  assert.equal(env.elements['mobile-gate'].hidden, true);
  assert.equal(env.body.classList.contains('touch-device'), false);
  assert.equal(requested, 0);
}

// 2) Touch without Fullscreen API (iPhone Safari): fallback on first tap,
//    second tap hides the overlay and marks fullscreen-fallback.
{
  const env = makeEnv({ coarse: true, maxTouchPoints: 5 });
  assert.equal(isTouchDevice(env.win), true);
  initMobileGate(env);
  assert.equal(env.body.classList.contains('touch-device'), true);
  assert.equal(env.elements['mobile-gate'].hidden, false);
  assert.equal(env.elements['mobile-start'].textContent, 'ENTRAR EN PANTALLA COMPLETA');

  env.elements['mobile-start'].click();
  await flush();
  assert.match(env.elements['mobile-gate-help'].textContent, /El navegador no permitió la pantalla completa/);
  assert.match(env.elements['mobile-gate-help'].textContent, /pantalla de inicio/);
  assert.equal(env.elements['mobile-start'].textContent, 'CONTINUAR CON EL ÁREA DISPONIBLE');
  assert.equal(env.elements['mobile-gate'].hidden, false);
  assert.equal(env.body.classList.contains('fullscreen-fallback'), false);

  env.elements['mobile-start'].click();
  await flush();
  assert.equal(env.elements['mobile-gate'].hidden, true);
  assert.equal(env.body.classList.contains('fullscreen-fallback'), true);

  // Exiting fullscreen later must not bring back the gate in fallback mode.
  env.dispatchFullscreenChange();
  assert.equal(env.elements['mobile-gate'].hidden, true);
}

// 3) Touch with Fullscreen API rejected: same fallback, no unhandled rejection.
{
  const env = makeEnv({
    coarse: false,
    maxTouchPoints: 1,
    requestFullscreen: () => Promise.reject(new Error('denied')),
  });
  initMobileGate(env);
  env.elements['mobile-start'].click();
  await flush();
  assert.match(env.elements['mobile-gate-help'].textContent, /El navegador no permitió la pantalla completa/);
  assert.equal(env.elements['mobile-start'].textContent, 'CONTINUAR CON EL ÁREA DISPONIBLE');
}

// 4) Touch with Fullscreen success: landscape lock is attempted (its rejection
//    is ignored), overlay hides; exiting fullscreen reopens it with return copy.
{
  const lockCalls = [];
  const env = makeEnv({
    coarse: true,
    maxTouchPoints: 1,
    requestFullscreen(options) {
      assert.deepEqual(options, { navigationUI: 'hide' });
      env.doc.fullscreenElement = env.root;
      return Promise.resolve();
    },
    orientationLock(value) {
      lockCalls.push(value);
      return Promise.reject(new Error('orientation unsupported'));
    },
  });
  initMobileGate(env);
  env.elements['mobile-start'].click();
  await flush();
  await flush();
  assert.deepEqual(lockCalls, ['landscape']);
  assert.equal(env.elements['mobile-gate'].hidden, true);
  assert.equal(env.body.classList.contains('is-fullscreen'), true);
  assert.equal(env.body.classList.contains('fullscreen-fallback'), false);

  env.doc.fullscreenElement = null;
  env.dispatchFullscreenChange();
  assert.equal(env.body.classList.contains('is-fullscreen'), false);
  assert.equal(env.elements['mobile-gate'].hidden, false);
  assert.equal(env.elements['mobile-gate-help'].textContent, 'Toca para volver al modo de pantalla completa.');
  assert.equal(env.elements['mobile-start'].textContent, 'VOLVER A PANTALLA COMPLETA');
}

console.log('PASS: mobile gate desktop hidden, touch fallback x2, API rejection, fullscreen success and return overlay.');
