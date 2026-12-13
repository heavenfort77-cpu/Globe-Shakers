// b66 (owner 2026-12-14): the opening of the game. A V logo in a little snow globe, then the title over splash art,
// then the select scene (main.js) behind it. Runs before main.js finishes loading, so the logo covers the load.
// Tap or a key skips the logo. The title's tap is the gesture that unlocks sound: it sends 'gs:start' to main.js.
// ?skipintro=1 (tests) and ?from=race (back from a race) go straight to the select scene.
import { CONFIG, TEXT } from './config.js';

const FL = CONFIG.flow, Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id);
const intro = $('intro'), cv = $('logo'), title = $('title'), tapEl = $('tTap');
const state = { phase: 'logo', ready: false, t0: 0, raf: 0 };
const SKIP = Q.get('skipintro') === '1' || Q.get('from') === 'race';
const touchy = matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

// ---------------- the V logo (drawn in code; colours from the approved felt and ornament palette) ----------------
const LOGO = {
  // background: warm room at night, lamp bokeh
  bgIn: '#3a2030', bgOut: '#120a12', bokeh: ['#ffb45e', '#ff7a59', '#ffd27a', '#ff9f6a', '#ffe0a0', '#e0605a'],
  // glossy ornament red, top to bottom, and the gold rim
  red: ['#ff6a6a', '#d81e36', '#7a0c1c'], gold: '#f2c14e', goldDark: '#9a6418',
  // cream felt stitches, wood base, glass
  stitch: '#fff3e6', wood: ['#7a4426', '#4a2614'], glass: 'rgba(220, 235, 255, 0.22)',
  // snowflakes inside the dome
  flakes: 46,
};
// V outline in logo units (y down): thick left arm, thin right arm, small flat foot
const V = [[-0.50, -0.46], [-0.25, -0.46], [0.02, 0.27], [0.27, -0.46], [0.43, -0.46], [0.07, 0.50], [-0.05, 0.50]];
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const flakes = []; for (let i = 0; i < LOGO.flakes; i++) flakes.push([rnd() * 1.5 - 0.75, rnd() * 1.4 - 0.75, 0.004 + rnd() * 0.007, 0.05 + rnd() * 0.08, rnd() * 6.28]);
// soft lamp bokeh away from the middle (radius share of the long side, alpha)
const bokeh = []; for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, d = 0.32 + rnd() * 0.2; bokeh.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d * 0.9, 0.018 + rnd() * 0.035, LOGO.bokeh[i % LOGO.bokeh.length], 0.18 + rnd() * 0.22]); }
const ctx = cv.getContext('2d');
function fitLogo() { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; }
function vPath(c, k) { c.beginPath(); for (let i = 0; i < V.length; i++) { const x = V[i][0] * k, y = V[i][1] * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); }
function ease(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
const T = { draw: 0.3, stitch: 0.3 + FL.logoDraw, shine: 0.3 + FL.logoDraw + FL.logoStitch, shake: 0.3 + FL.logoDraw + FL.logoStitch + FL.logoShine };
T.hold = T.shake + 0.5; T.fade = T.hold + FL.logoHold; T.end = T.fade + FL.logoFade;
function drawLogo(t) {
  const W = cv.width, H = cv.height, S = Math.min(W, H) * 0.36, c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const bg = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7); bg.addColorStop(0, LOGO.bgIn); bg.addColorStop(1, LOGO.bgOut);
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  for (const [bx, by, br, col, a] of bokeh) {
    const r = br * Math.max(W, H), g = c.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, r); g.addColorStop(0, col); g.addColorStop(0.6, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = a * ease(t / 0.5); c.fillStyle = g; c.beginPath(); c.arc(bx * W, by * H, r, 0, 6.283); c.fill(); }
  c.globalAlpha = 1;
  // the shake: two quick wiggles of the whole globe, snow thrown up
  const sh = t > T.shake && t < T.shake + 0.5 ? Math.sin((t - T.shake) / 0.5 * Math.PI * 4) * (1 - (t - T.shake) / 0.5) : 0;
  c.translate(W / 2, H / 2 - S * 0.06); c.rotate(sh * 0.07);
  const dome = ease(t / T.draw);
  // wooden base with a gold band
  c.globalAlpha = dome;
  const bw = S * 0.8, by0 = S * 0.68, by1 = S * 0.92, wg = c.createLinearGradient(0, by0, 0, by1); wg.addColorStop(0, LOGO.wood[0]); wg.addColorStop(1, LOGO.wood[1]);
  c.fillStyle = wg; c.beginPath(); c.moveTo(-bw * 0.8, by0); c.lineTo(bw * 0.8, by0); c.lineTo(bw, by1); c.lineTo(-bw, by1); c.closePath(); c.fill();
  c.fillStyle = LOGO.gold; c.fillRect(-bw * 0.93, by1 - S * 0.07, bw * 1.86, S * 0.03);
  // the glass dome: faint fill, rim, a crescent highlight
  const R = S * 0.8; c.save(); c.beginPath(); c.arc(0, -S * 0.02, R, 0, 6.283); c.clip();
  c.fillStyle = LOGO.glass; c.fillRect(-R, -R - S * 0.02, 2 * R, 2 * R);
  // snow inside the dome (thrown up and swirling in the shake)
  const swirl = t > T.shake ? Math.min(1, (t - T.shake) / 0.5) : 0;
  c.fillStyle = '#ffffff';
  for (const f of flakes) {
    const fall = (f[1] + t * f[3] - swirl * 0.9 * (1 - swirl) * 2) % 1.5, y = (fall < -0.75 ? fall + 1.5 : fall) * S;
    c.globalAlpha = dome * 0.85; c.beginPath(); c.arc((f[0] + Math.sin(t * 1.3 + f[4]) * 0.03 + sh * 0.2) * S, y, f[2] * S * 1.6, 0, 6.283); c.fill();
  }
  c.restore();
  c.globalAlpha = dome; c.strokeStyle = 'rgba(255, 255, 255, 0.55)'; c.lineWidth = S * 0.012; c.beginPath(); c.arc(0, -S * 0.02, R, 0, 6.283); c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.5)'; c.lineWidth = S * 0.04; c.lineCap = 'round'; c.beginPath(); c.arc(0, -S * 0.02, R * 0.88, 3.6, 4.3); c.stroke();
  // the V: revealed top-down, then gold rim, felt stitches running round it, a shine sweeping across
  const draw = ease((t - T.draw) / FL.logoDraw);
  if (draw > 0) {
    c.save(); c.beginPath(); c.rect(-S, -S, 2 * S, S * (-0.46 + 0.96 * draw) + S); c.clip();
    c.shadowColor = 'rgba(0, 0, 0, 0.45)'; c.shadowBlur = S * 0.06; c.shadowOffsetY = S * 0.03;
    const rg = c.createLinearGradient(0, -S * 0.46, 0, S * 0.5); rg.addColorStop(0, LOGO.red[0]); rg.addColorStop(0.45, LOGO.red[1]); rg.addColorStop(1, LOGO.red[2]);
    vPath(c, S); c.fillStyle = rg; c.fill(); c.shadowColor = 'transparent';
    c.lineJoin = 'round'; c.strokeStyle = LOGO.goldDark; c.lineWidth = S * 0.05; c.stroke(); c.strokeStyle = LOGO.gold; c.lineWidth = S * 0.028; c.stroke();
    c.restore();
  }
  const st = ease((t - T.stitch) / FL.logoStitch);
  if (st > 0) {
    c.save(); vPath(c, S); c.clip(); c.translate(-S * 0.012, S * 0.03); c.scale(0.86, 0.86);
    c.setLineDash([S * 0.035, S * 0.03]); c.lineDashOffset = -st * S * 0.4; c.globalAlpha = st * 0.9; c.strokeStyle = LOGO.stitch; c.lineWidth = S * 0.014; c.lineCap = 'round';
    vPath(c, S); c.stroke(); c.restore(); c.setLineDash([]);
  }
  const sw = (t - T.shine) / FL.logoShine;
  if (sw > 0 && sw < 1) {
    c.save(); vPath(c, S); c.clip(); const x = (-0.9 + sw * 1.8) * S, g = c.createLinearGradient(x - S * 0.15, 0, x + S * 0.15, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(-S, -S, 2 * S, 2 * S); c.restore();
  }
  // a gold star twinkles at the top of the thin arm once the shine has passed
  const tw = ease((t - T.shine - FL.logoShine * 0.6) / 0.3);
  if (tw > 0) { c.save(); c.translate(0.35 * S, -0.5 * S); c.rotate(t * 0.8); c.globalAlpha = tw; c.fillStyle = '#fff6d0'; c.beginPath();
    for (let i = 0; i < 8; i++) { const r = (i % 2 ? 0.025 : 0.085) * S * (0.85 + 0.15 * Math.sin(t * 9)); c.lineTo(Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r); } c.closePath(); c.fill(); c.restore(); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  // fade to black before the title
  const fo = (t - T.fade) / FL.logoFade; if (fo > 0) { c.fillStyle = 'rgba(18, 10, 18, ' + Math.min(1, fo) + ')'; c.fillRect(0, 0, W, H); }
}
function logoFrame(now) {
  if (state.phase !== 'logo') return;
  if (!state.t0) state.t0 = now;
  const t = (now - state.t0) / 1000;
  drawLogo(Math.min(t, T.end));
  if (t >= T.end) toTitle(); else state.raf = requestAnimationFrame(logoFrame);
}

// ---------------- title ----------------
function setTap() { tapEl.textContent = state.ready ? (touchy ? TEXT.titleTap : TEXT.titleKey) : TEXT.titleLoading; title.classList.toggle('ready', state.ready); }
function toTitle() { if (state.phase !== 'logo') return; cancelAnimationFrame(state.raf); state.phase = 'title'; intro.style.display = 'none'; title.style.display = 'flex'; setTap(); }
function start() {
  if (state.phase !== 'title' || !state.ready) return;
  state.phase = 'done'; title.style.display = 'none';
  // dispatched inside the tap or key press, so main.js can unlock sound in the same gesture
  dispatchEvent(new Event('gs:start'));
}
function onTap(e) { if (state.phase === 'logo') toTitle(); else if (state.phase === 'title') start(); if (e && e.cancelable) e.preventDefault(); }
intro.addEventListener('pointerdown', onTap); title.addEventListener('pointerdown', onTap);
addEventListener('keydown', (e) => { if (state.phase === 'done' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Enter' || e.key === ' ' || state.phase === 'logo') { e.stopImmediatePropagation(); onTap(); } }, true);
addEventListener('gs:ready', () => { state.ready = true; if (state.phase === 'title') setTap(); if (SKIP) { state.phase = 'title'; start(); } });
addEventListener('resize', () => { if (state.phase === 'logo') fitLogo(); });
window.__title = { get phase() { return state.phase; }, get ready() { return state.ready; }, drawAt(t) { fitLogo(); drawLogo(t); }, get length() { return T.end; } };

if (SKIP) { intro.style.display = 'none'; title.style.display = 'none'; state.phase = 'skip'; }
else if (Q.get('logostill') !== null) { state.phase = 'still'; fitLogo(); drawLogo(+Q.get('logostill')); }
else { fitLogo(); state.raf = requestAnimationFrame(logoFrame); }
