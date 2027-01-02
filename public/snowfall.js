import {developer} from './diagnostics.js';

export const christmasAvailable = (date = new Date(), developerMode = developer) =>
 developerMode || date.getMonth() === 11;

const snowMargin = 8;
const flakesPerSecond = 32;
const fractional = value => value - Math.floor(value);

function snowflake(index, seed, fillViewport = false) {
 return {
  x: fractional(seed + index * .61803398875),
  y: fillViewport ? fractional(seed + index * .41421356237 + Math.random() * .025) : 0,
  radius: .7 + Math.random() * 1.95,
  speed: 18 + Math.random() * 42,
  opacity: .24 + Math.random() * .65,
  drift: 4 + Math.random() * 19,
  sway: .35 + Math.random() * .65,
  phase: Math.random() * Math.PI * 2,
 };
}

export class Snowfall {
 constructor(doc, {developerMode = developer} = {}) {
  this.doc = doc;
  this.win = doc.defaultView;
  this.developerMode = developerMode;
  this.media = this.win.matchMedia('(prefers-reduced-motion: reduce)');
  this.refresh = () => this.update();
  this.onResize = () => this.resize();
  this.frame = null;
  this.tick = now => {
   this.frame = null;
   if (!this.last || now - this.last >= 32) {
    const elapsed = this.last ? Math.min(.08, (now - this.last) / 1000) : 0;
    this.last = now;
    this.paint(elapsed);
   }
   this.schedule();
  };
  doc.addEventListener('visibilitychange', this.refresh);
  this.media.addEventListener('change', this.refresh);
  this.win.addEventListener('focus', this.refresh);
 }

 sync(appearance) {
  this.look = appearance;
  this.update();
 }

 update() {
  if (!this.look) return;
  this.win.clearTimeout(this.rollover);
  const now = new Date();
  const available = christmasAvailable(now, this.developerMode);
  if (!this.developerMode && !this.doc.hidden) {
   // Recheck even while snow is off so open Settings update at month boundaries.
   const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
   this.rollover = this.win.setTimeout(this.refresh, Math.max(1, midnight - now));
  }
  if (available !== this.available) {
   this.available = available;
   this.doc.dispatchEvent(new Event('void-christmas-availability'));
  }
  const {holidayMode, motion, animationSpeed} = this.look;
  if (!available || !holidayMode || !motion || !animationSpeed || this.media.matches || this.doc.hidden) {
   this.stop();
   return;
  }
  if (!this.canvas) this.start();
  this.schedule();
 }

 start() {
  const canvas = this.doc.createElement('canvas');
  canvas.className = 'snowfall-particles';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d', {alpha: true});
  if (!ctx) return;
  this.canvas = canvas;
  this.ctx = ctx;
  this.particles = [];
  this.last = 0;
  this.seed = Math.random();
  this.sequence = 0;
  this.spawnCredit = 0;
  this.win.addEventListener('resize', this.onResize);
  this.doc.body.append(canvas);
  this.resize();
  const count = this.targetCount();
  for (let i = 0; i < count; i++) this.particles.push(snowflake(this.sequence++, this.seed, true));
 }

 schedule() {
  if (this.frame !== null || !this.canvas) return;
  if (this.look.holidayIntensity || this.particles.length) {
   this.frame = this.win.requestAnimationFrame(this.tick);
  } else {
   this.last = 0;
  }
 }

 targetCount() {
  const intensity = this.look.holidayIntensity / 100;
  const density = Math.min(144, Math.max(26, this.width * this.height / 9200));
  return intensity ? Math.max(6, Math.round(density * intensity)) : 0;
 }

 resize() {
  const {canvas, ctx, win} = this;
  const width = win.innerWidth, height = win.innerHeight;
  if (width === this.width && height === this.height && this.last) return;
  const ratio = Math.min(1, Math.sqrt(1600000 / Math.max(1, width * height)));
  canvas.width = Math.max(1, Math.floor(width * ratio));
  canvas.height = Math.max(1, Math.floor(height * ratio));
  this.width = width;
  this.height = height;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (this.last) this.paint(0);
 }

 paint(elapsed) {
  const {ctx, width, height, look, particles} = this;
  const span = height + 2 * snowMargin;
  const count = this.targetCount();
  const step = elapsed * look.animationSpeed / 100;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = this.doc.documentElement.dataset.theme === 'light' ? '#7399ba' : '#e9f5ff';
  let retiring = Math.max(0, particles.length - count), kept = 0;
  for (const flake of particles) {
   flake.y += step * flake.speed / span;
   if (flake.y >= 1) {
    // The flake's entire circle has cleared the bottom of the window.
    if (retiring) {
     retiring--;
     continue;
    }
    flake.y -= 1;
   }
   particles[kept++] = flake;
   flake.phase += step * flake.sway;
   const x = flake.x * width + Math.sin(flake.phase) * flake.drift;
   const y = flake.y * span - snowMargin;
   ctx.globalAlpha = flake.opacity * .65;
   ctx.beginPath();
   ctx.arc(x, y, flake.radius, 0, Math.PI * 2);
   ctx.fill();
  }
  particles.length = kept;
  if (kept < count) {
   this.spawnCredit += step * flakesPerSecond;
   while (this.spawnCredit >= 1 && particles.length < count) {
    particles.push(snowflake(this.sequence++, this.seed));
    this.spawnCredit--;
   }
  }
  if (particles.length >= count) this.spawnCredit = 0;
 }

 stop() {
  if (!this.canvas) return;
  if (this.frame !== null) this.win.cancelAnimationFrame(this.frame);
  this.frame = null;
  this.win.removeEventListener('resize', this.onResize);
  this.canvas.remove();
  this.canvas = this.ctx = this.particles = null;
 }
}
