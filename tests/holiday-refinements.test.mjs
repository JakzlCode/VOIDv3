import assert from 'node:assert/strict';
import test from 'node:test';
import {Snowfall} from '../public/snowfall.js';
import {definitionsFor,validFavoriteId} from '../public/setting-definitions.js';
import {defaultSettings} from '../public/settings.js';

const animated = {holidayMode: true, holidayIntensity: 85, animationSpeed: 100, motion: true};

function fixture() {
 const doc = new EventTarget(), win = new EventTarget(), motion = new EventTarget();
 const canvases = new Set(), frames = new Map(), timers = new Map();
 let handle = 0, now = 0, points = [];
 const ctx = {
  setTransform() {},
  clearRect() { points = []; },
  beginPath() {},
  fill() {},
  arc(x, y, radius) { points.push({x, y, radius, alpha: this.globalAlpha}); },
 };
 Object.assign(win, {
  innerWidth: 1440,
  innerHeight: 900,
  matchMedia: () => motion,
  setTimeout(callback) { timers.set(++handle, callback); return handle; },
  clearTimeout(id) { timers.delete(id); },
  requestAnimationFrame(callback) { frames.set(++handle, callback); return handle; },
  cancelAnimationFrame(id) { frames.delete(id); },
 });
 Object.assign(doc, {
  defaultView: win,
  documentElement: {dataset: {}},
  body: {append(canvas) { canvases.add(canvas); }},
  createElement() {
   return {setAttribute() {}, getContext: () => ctx, remove() { canvases.delete(this); }};
  },
 });
 return {
  doc, win, motion, canvases, timers, frames,
  snapshot: () => points,
  step(count = 1) {
   for (let i = 0; i < count; i++) {
    const pending = [...frames.values()];
    frames.clear();
    now += 34;
    for (const draw of pending) draw(now);
   }
  },
 };
}

test('rollover hides Christmas controls and stops the renderer while preserving saved IDs', t => {
 t.mock.timers.enable({apis: ['Date'], now: new Date(2026, 10, 30, 23, 59, 59)});
 const env = fixture();
 const controller = new Snowfall(env.doc, {developerMode: false});
 const ids = ['appearance.holidayMode', 'appearance.holidayIntensity'];
 const controls = () => definitionsFor(defaultSettings()).filter(def => ids.includes(def.id)).map(def => def.label);
 let updates = 0;
 env.doc.addEventListener('void-christmas-availability', () => updates++);
 controller.sync(animated);
 assert.deepEqual(controls(), []);
 assert.equal(env.canvases.size, 0);
 for (const id of ids) assert(validFavoriteId(id));
 t.mock.timers.tick(1000);
 const rollover = () => [...env.timers.values()][0]();
 rollover();
 assert.deepEqual(controls(), ['Christmas Mode', 'Snowfall Intensity']);
 assert.equal(env.canvases.size, 1);
 assert.equal(env.frames.size, 1);
 t.mock.timers.setTime(new Date(2027, 0, 1).getTime());
 rollover();
 assert.deepEqual(controls(), []);
 assert.equal(env.canvases.size, 0);
 assert.equal(env.frames.size, 0);
 assert.equal(updates, 3);
 assert.equal(controller.look.holidayMode, true);

 const dev = fixture();
 new Snowfall(dev.doc, {developerMode: true}).sync(animated);
 assert.equal(dev.canvases.size, 1);
 assert.equal(dev.timers.size, 0);
});

test('snow maintains full viewport coverage and releases renderer resources when disabled', t => {
 let seed = 98765;
 t.mock.method(Math, 'random', () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
 });
 const env = fixture();
 const controller = new Snowfall(env.doc, {developerMode: true});
 controller.sync(animated);
 env.step(20);
 const first = env.snapshot();
 assert(first.length > 100);
 const visible = first.filter(({x,y}) => x >= 0 && x < 1440 && y >= 0 && y < 900);
 assert.equal(new Set(visible.map(({x,y}) => (x < 720 ? 0 : 1) + (y < 450 ? 0 : 2))).size, 4);
 assert(new Set(visible.map(({radius}) => Math.round(radius * 10))).size > 12);
 assert(new Set(visible.map(({alpha}) => Math.round(alpha * 100))).size > 20);
 env.step(8);
 const next = env.snapshot();
 assert(next.every(({y}, i) => y > first[i].y || y < first[i].y - 900));
 const [canvas] = env.canvases;
 Object.assign(env.win, {innerWidth: 880, innerHeight: 650});
 env.win.dispatchEvent(new Event('resize'));
 assert.deepEqual([...env.canvases], [canvas]);
 assert.equal(canvas.width, 880);
 assert.equal(canvas.height, 650);
 const resized = env.snapshot();
 assert.equal(resized.length, next.length);
 for (const [i, {x, y}] of resized.entries()) {
  assert(Math.abs(x / 880 - next[i].x / 1440) < .012);
  assert(Math.abs((y + 8) / 666 - (next[i].y + 8) / 916) < .0001);
 }
 env.step(240);
 assert(env.snapshot().length < next.length);

 for (const changes of [{animationSpeed: 0}, {motion: false}, {holidayMode: false}]) {
  controller.sync({...animated, ...changes});
  assert.equal(env.canvases.size, 0);
  assert.equal(env.frames.size, 0);
  assert.equal(controller.particles, null);
  controller.sync(animated);
  assert.equal(env.canvases.size, 1);
 }
 env.motion.matches = true;
 env.motion.dispatchEvent(new Event('change'));
 assert.equal(env.canvases.size, 0);
 assert.equal(env.frames.size, 0);
});

test('raising intensity adds flakes gradually above the viewport and keeps the existing field', () => {
 const env = fixture();
 const controller = new Snowfall(env.doc, {developerMode: true});
 controller.sync({...animated, holidayIntensity: 25});
 const [canvas] = env.canvases;
 const originals = controller.particles.slice();
 for (const flake of originals) flake.y = .5;
 env.step();
 const before = env.snapshot();
 const positions = originals.map(flake => ({...flake}));
 controller.sync(animated);
 env.step(6);
 assert.deepEqual([...env.canvases], [canvas]);
 assert.equal(env.frames.size, 1);
 assert.deepEqual(controller.particles.slice(0, originals.length), originals);
 const added = controller.particles.slice(originals.length);
 assert(added.length >= 5 && added.length <= 8);
 assert(added.every(flake => flake.y < .02));
 for (const [index, flake] of originals.entries()) {
  const {x,y,speed,drift,radius,phase,sway,opacity} = positions[index];
  assert(Math.abs(flake.y - (y + .204 * speed / 916)) < 1e-9);
  assert(Math.abs(flake.phase - (phase + .204 * sway)) < 1e-9);
  assert.deepEqual({x:flake.x,speed:flake.speed,drift:flake.drift,radius:flake.radius,opacity:flake.opacity},
   {x,speed,drift,radius,opacity});
  assert.equal(env.snapshot()[index].alpha, before[index].alpha);
 }
});

test('reducing intensity retires flakes at the bottom and idles at zero on the same canvas', () => {
 const env = fixture();
 const controller = new Snowfall(env.doc, {developerMode: true});
 controller.sync(animated);
 const [canvas] = env.canvases;
 const originals = controller.particles.slice();
 for (const flake of originals) flake.y = .55;
 const exiting = originals[0];
 exiting.y = (900 + 8 - 1) / 916;
 env.step();
 controller.sync({...animated, holidayIntensity: 0});
 env.step();
 assert.equal(controller.particles.length, originals.length);
 assert.equal(controller.particles[0], exiting);
 assert(env.snapshot()[0].y > 899);
 env.step(24);
 assert(!controller.particles.includes(exiting));
 assert.deepEqual(controller.particles, originals.slice(1));
 for (const flake of controller.particles) flake.y = .9999;
 env.step();
 assert.deepEqual(env.snapshot(), []);
 assert.equal(env.frames.size, 0);
 assert.deepEqual([...env.canvases], [canvas]);
 controller.sync(animated);
 env.step(4);
 assert.deepEqual([...env.canvases], [canvas]);
 assert(controller.particles.length > 0 && controller.particles.length < 6);
 assert(controller.particles.every(flake => flake.y < .015));
});
