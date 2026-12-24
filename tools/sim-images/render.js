// Draws every item in items.js as a studio-style product picture.
// Runs in a browser; see README.md. The page prints id → webp data URLs.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import ITEMS from './items.js';

const W = 800, H = 600, F = 'Helvetica Neue, Arial, sans-serif', K = '#1b1d1f', G = '#6aa312', M = '#a3096a', N = '#1d2360';
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(1); r.setSize(W * 2, H * 2);
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = .8;
let s;

// ── Studio ──────────────────────────────────────────────────────────────────
// What shiny surfaces reflect: a dim room, a big softbox up on the left, a tall
// strip on the right for the edges, and a weak panel behind the camera.
const env = (() => {
  const e = new T.Scene(), lit = (geo, v, x, y, z) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: new T.Color(v, v, v), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  lit(new T.SphereGeometry(30, 32, 16), .42, 0, 0, .001);
  lit(new T.PlaneGeometry(9, 7), 7, -8, 9, 6); lit(new T.PlaneGeometry(2.4, 14), 8, 12, 3, 2); lit(new T.PlaneGeometry(14, 6), 1.6, 0, 5, 14);
  return new T.PMREMGenerator(r).fromScene(e, 0.02).texture;
})();
// Each picture is the average of many renders. Every render moves the lamp inside
// its softbox and takes one direction of the sky, so shadows are soft far from the
// product and dark where it touches the floor.
const PASSES = 64, RW = W * 2, RH = H * 2;
const halton = (i, b) => { let f = 1, v = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; v += f * (i % b); } return v; };
const one = new T.WebGLRenderTarget(RW, RH, { type: T.HalfFloatType }), sum = new T.WebGLRenderTarget(RW, RH, { type: T.FloatType, depthBuffer: false });
const quad = (m) => { const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(); q.frustumCulled = false; sc.add(q); return sc; };
const FULL = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 1., 1.); }', flat = new T.Camera();
const addUp = quad(new T.ShaderMaterial({ uniforms: { t: { value: one.texture } }, vertexShader: FULL, fragmentShader: `uniform sampler2D t; varying vec2 u; void main() { gl_FragColor = vec4(texture2D(t, u).rgb / ${PASSES}., 1.); }`, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false }));
const develop = quad(new T.ShaderMaterial({ uniforms: { t: { value: sum.texture } }, vertexShader: FULL, fragmentShader: 'uniform sampler2D t; varying vec2 u; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, 1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }', depthTest: false, depthWrite: false }));
// Mid-tone teal, lighter behind the product: most boxes are white and several
// bottles black, and both have to stand out from it.
const lin = (hex) => { const c = new T.Color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => ((v + .04) / .8).toFixed(4)).join(', ')})`; };
const TEAL = `vec3 teal() { vec2 p = gl_FragCoord.xy / vec2(${RW}., ${RH}.) - vec2(.46, .56); return mix(${lin('#82adb1')}, ${lin('#47727a')}, smoothstep(.0, .78, length(p * vec2(1., .95)))); }`;
const wall = () => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: FULL, fragmentShader: `${TEAL} void main() { gl_FragColor = vec4(teal(), 1.); }`, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -100; return m; };
// The floor is polished: under it hangs a mirrored copy of the product, seen
// through thin teal sheets so it fades with depth.
const SHEETS = 12, veil = () => new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${TEAL} uniform float a; void main() { gl_FragColor = vec4(teal(), a); }`, uniforms: { a: { value: .2 } }, transparent: true, depthWrite: false });

// ── Label drawing ───────────────────────────────────────────────────────────
function cv(w, h, fn, base = '#f8f8f6') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, w, h); fn(g, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; return t;
}
const tx = (g, t, x, y, px, o = {}) => {
  g.fillStyle = o.c || K; g.textAlign = o.a || 'left'; g.font = `${o.i ? 'italic ' : ''}${o.w || 500} ${px}px ${o.f || F}`;
  if (o.max) { const m = g.measureText(t).width; if (m > o.max) g.font = `${o.w || 500} ${px * o.max / m}px ${F}`; }
  g.fillText(t, x, y); return g.measureText(t).width;
};
const boxed = (g, t, x, y, px, lw = 4) => { g.font = `700 ${px}px ${F}`; const w = g.measureText(t).width + px * .5; g.strokeStyle = K; g.lineWidth = lw; g.strokeRect(x, y - px, w, px * 1.32); tx(g, t, x + px * .25, y, px, { w: 700 }); return w; };
const temp = (g, x, y, k, lo = '2°C', hi = '8°C', c = K) => {
  g.strokeStyle = c; g.lineWidth = 6 * k; g.beginPath(); g.moveTo(x + 26 * k, y - 40 * k); g.lineTo(x, y - 40 * k); g.lineTo(x, y + 40 * k); g.lineTo(x - 26 * k, y + 40 * k); g.stroke();
  tx(g, hi, x + 34 * k, y - 28 * k, 34 * k, { w: 600, c }); tx(g, lo, x - 34 * k, y + 52 * k, 34 * k, { w: 600, a: 'right', c });
};
function sign(g, k, x, y, z) {
  const line = (...p) => { g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a * z, b * z)); };
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = K; g.strokeStyle = K;
  if (k === 'T') {
    g.lineWidth = z * .05; g.fillStyle = '#fff'; line([0, -.6], [.66, .5], [-.66, .5]); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = K; line([-.06, -.25], [.06, -.25], [.035, .18], [-.035, .18]); g.fill(); g.beginPath(); g.arc(0, .32 * z, .055 * z, 0, 7); g.fill();
  } else if (k === 'B') {
    g.lineWidth = z * .1;
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI * 2 / 3); g.beginPath(); g.arc(0, -.3 * z, .25 * z, Math.PI * -.32, Math.PI * 1.32); g.stroke(); g.restore(); }
    g.lineWidth = z * .05; g.beginPath(); g.arc(0, 0, .3 * z, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, .09 * z, 0, 7); g.fill();
  } else {
    g.save(); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-.46 * z, -.46 * z, .92 * z, .92 * z); g.strokeStyle = '#d2232a'; g.lineWidth = z * .075; g.lineJoin = 'miter'; g.strokeRect(-.46 * z, -.46 * z, .92 * z, .92 * z); g.restore();
    if (k === 'X') { line([-.075, -.36], [.075, -.36], [.045, .12], [-.045, .12]); g.fill(); g.beginPath(); g.arc(0, .27 * z, .072 * z, 0, 7); g.fill(); }
    if (k === 'H') {
      g.beginPath(); g.arc(0, -.26 * z, .12 * z, 0, 7); g.fill(); line([-.32, .32], [-.28, .02], [-.12, -.1], [.12, -.1], [.28, .02], [.32, .32]); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 - Math.PI / 2, q = (i % 2 ? .05 : .15) * z; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, .13 * z + Math.sin(a) * q); } g.closePath(); g.fill();
    }
    if (k === 'C') {
      for (const m of [-1, 1]) {
        g.save(); g.translate(m * .02 * z, -.2 * z); g.rotate(m * .45); g.fillRect(m > 0 ? 0 : -.3 * z, -.05 * z, .3 * z, .1 * z); g.restore();
        for (const q of [0, .08, .16]) { g.beginPath(); g.arc(m * .22 * z, (-.04 + q) * z, .02 * z, 0, 7); g.fill(); }
      }
      g.fillRect(-.42 * z, .16 * z, .34 * z, .07 * z); g.beginPath(); g.ellipse(.24 * z, .2 * z, .17 * z, .055 * z, 0, 0, 7); g.fill();
    }
    if (k === 'E') {
      g.lineWidth = z * .05; line([-.16, .12], [-.16, -.36]); g.stroke(); line([-.16, -.1], [-.32, -.24]); g.stroke(); line([-.16, -.2], [0, -.34]); g.stroke();
      g.fillRect(-.4 * z, .12 * z, .5 * z, .05 * z); g.beginPath(); g.ellipse(.2 * z, .16 * z, .17 * z, .07 * z, .15, 0, 7); g.fill(); line([.34, .18], [.44, .1], [.44, .28]); g.fill();
    }
    if (k === 'F') {
      g.beginPath(); g.moveTo(0, -.4 * z); g.bezierCurveTo(.1 * z, -.2 * z, .26 * z, -.1 * z, .2 * z, .1 * z); g.bezierCurveTo(.16 * z, .24 * z, -.16 * z, .24 * z, -.2 * z, .1 * z); g.bezierCurveTo(-.24 * z, -.04 * z, -.08 * z, -.1 * z, 0, -.4 * z); g.fill(); g.fillRect(-.22 * z, .26 * z, .44 * z, .05 * z);
    }
  }
  g.restore();
}
const AZ = 'CONTAINS: AZIDE';
const signs = (g, ks, x, y, z, gap = 1.6) => [...(ks || '')].forEach((k, i) => sign(g, k, x + i * z * gap, y, z));
const abbott = (g, x, y, px, c = '#fff') => tx(g, 'Abbott', x, y, px, { c, w: 700, a: 'right' });
function band(g, it, x, y, w, h, px) {
  g.fillStyle = it.c || M; g.fillRect(x, y, w, h);
  let cx = x + px * .45; const my = y + h * .5 + px * .34, a = px * .72;
  if (it.sys) { cx += tx(g, 'Alinity', cx, my, px, { c: '#fff', w: 700 }) + px * .22; cx += tx(g, it.sys, cx, my, px * .82, { c: '#fff', w: 400 }) + px * .5; }
  g.font = `700 ${a}px ${F}`; const room = w - (cx - x) - px * 3.2, two = it.name.split('|');
  if (two.length > 1) { tx(g, two[0], cx, y + h * .43, a * .8, { c: '#fff', w: 700, max: room }); tx(g, two[1], cx, y + h * .82, a * .8, { c: '#fff', w: 700, max: room }); }
  else tx(g, it.name, cx, my, a, { c: '#fff', w: 700, max: room });
  abbott(g, x + w - px * .4, my, a);
}

// ── Models ──────────────────────────────────────────────────────────────────
// Anything smoother than .24 shows the lamp positions as separate white dots.
const mat = (map, o = {}) => new T.MeshPhysicalMaterial({ map, clearcoat: .14, ...o, roughness: Math.max(.24, o.roughness ?? .6), clearcoatRoughness: Math.max(.24, o.clearcoatRoughness ?? .5) });
const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; s.add(o); return o; };
let root;
const put = (geo, m, x, y, z) => { const o = add(geo, m, x, y, z); root.add(o); return o; };
function box(w, h, d, front, top, side, o = {}) {
  const P = mat(null, { color: o.color || '#f6f6f4' }), R = side ? mat(side) : P;
  return put(new RoundedBoxGeometry(w, h, d, 3, o.r || .035), [R, R, top ? mat(top) : P, P, mat(front), P], 0, h / 2, 0);
}
// A flat label just in front of a body.
const decal = (w, h, map, x, y, z, o) => { const d = put(new T.PlaneGeometry(w, h), mat(map, o), x, y, z); d.castShadow = false; return d; };
const lathe = (p, m, y = 0) => put(new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 96), m, 0, y, 0);
const rrect = (w, d, q) => { const h = new T.Shape(), x = w / 2, y = d / 2; h.moveTo(-x + q, -y); h.lineTo(x - q, -y); h.quadraticCurveTo(x, -y, x, -y + q); h.lineTo(x, y - q); h.quadraticCurveTo(x, y, x - q, y); h.lineTo(-x + q, y); h.quadraticCurveTo(-x, y, -x, y - q); h.lineTo(-x, -y + q); h.quadraticCurveTo(-x, -y, -x + q, -y); return h; };
function ridged(R, h, y, color, teeth = 60, amp = .02) {
  const q = new T.Shape(); for (let i = 0; i <= 720; i++) { const a = i / 720 * Math.PI * 2, e = R + amp * Math.sin(a * teeth); q[i ? 'lineTo' : 'moveTo'](Math.cos(a) * e, Math.sin(a) * e); }
  const m = put(new T.ExtrudeGeometry(q, { depth: h, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 5 }), mat(null, { color, roughness: .38, clearcoat: .3 }), 0, y, 0); m.rotation.x = -Math.PI / 2; return m;
}
// Stacked rounded-rectangle slices: bottles with shoulders.
function bottle(slices, material) {
  const n = 96, pos = [], idx = [];
  slices.forEach(([y, w, d, q]) => { const p = rrect(w, d, Math.min(q, w / 2 - .001, d / 2 - .001)).getSpacedPoints(n); for (let i = 0; i < n; i++) pos.push(p[i].x, y, -p[i].y); });
  for (let j = 0; j < slices.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  material.side = T.DoubleSide; return put(g, material, 0, 0, 0);
}
const shoulder = (y0, y1, a, b, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, e = Math.sqrt(Math.max(0, 1 - t * t)); return [y0 + (y1 - y0) * t, b[0] + (a[0] - b[0]) * e, b[1] + (a[1] - b[1]) * e, b[2] + (a[2] - b[2]) * e]; });

const MAKE = {
  white(it) {
    const front = cv(2400, 1960, (g, w) => {
      tx(g, it.name, w / 2, 330, 136, { w: 700, a: 'center', max: 2100 });
      tx(g, `REF ${it.ref}`, 170, 690, 98, { w: 700 }); tx(g, 'SIZE', 1200, 690, 98, { w: 700 });
      tx(g, `R1 ${it.r1}`, 1470, 690, 98, { w: 700 }); if (it.r2) tx(g, `R2 ${it.r2}`, 1470, 830, 98, { w: 700 });
      tx(g, it.temp, 1600, 1430, 116, { w: 700 }); tx(g, 'Alinity c Series', 1560, 1740, 74, { w: 600 });
    });
    box(4.6, 3.75, 1.7, front, cv(2400, 890, (g, w, h) => tx(g, it.name, w / 2, h - 230, 126, { w: 700, a: 'center', max: 2100 })));
  },
  kit(it) {
    const c = it.c;
    const front = cv(2400, 1960, (g, w) => {
      g.setLineDash([18, 12]); g.strokeStyle = '#cfcfca'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 620); g.lineTo(w, 150); g.stroke(); g.setLineDash([]);
      if (it.inv) { g.strokeStyle = K; g.lineWidth = 6; g.strokeRect(1010, 800, 90, 90); g.strokeRect(1180, 795, 1010, 100); tx(g, 'INVERSIONS PERFORMED', 1685, 872, 74, { w: 800, a: 'center' }); }
      g.fillStyle = G; g.fillRect(w - 170, 1240, 170, 640); g.fillStyle = N; g.fillRect(0, 1880, w, 45);
      band(g, it.tag ? { ...it, sys: '' } : it, 0, 1020, w, 180, 124);
      if (it.tag) { g.fillStyle = c; g.fillRect(1760, 1240, 440, 130); tx(g, 'Alinity c', 1980, 1335, 90, { c: '#fff', w: 700, a: 'center' }); }
      let y = 1330; if (it.short) { tx(g, it.short, 70, y, 84, { w: 700 }); y += 120; }
      if (it.ref) { const q = boxed(g, 'REF', 70, y, 56); tx(g, it.ref, 100 + q, y, 76, { w: 600 }); if (it.n) tx(g, it.n, 660, y, 76, { w: 600 }); } else if (it.n) tx(g, it.n, 70, y, 76, { w: 600 });
      temp(g, 260, y + 230, 1.7);
      (it.comps || []).forEach((t, i) => boxed(g, t, 1180, 1330 + i * 92, 58));
      const four = (it.comps || []).length > 3; signs(g, it.hz, four ? 700 : it.tag ? 1250 : 1270, four ? 1640 : 1330 + Math.max((it.comps || []).length * 92, it.comps ? 60 : 200) + 90, 165);
      if (it.az) boxed(g, AZ, 480, 1830, 56);
      tx(g, 'CE', 2010, 1810, 116);
    });
    const top = cv(2400, 700, (g, w) => tx(g, 'Alinity', w / 2, 420, 220, { w: 700, a: 'center', c: N }));
    const side = cv(700, 1960, (g, w) => { g.fillStyle = c; g.fillRect(0, 1020, w, 180); g.fillStyle = N; g.fillRect(0, 1880, w, 45); });
    box(4.8, 3.92, it.inv ? 1.5 : 2.2, front, top, side);
  },
  wide(it) {
    const front = cv(2600, 1300, (g, w, h) => {
      g.setLineDash([18, 12]); g.strokeStyle = '#cfcfca'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 420); g.lineTo(w, 420); g.stroke(); g.setLineDash([]);
      tx(g, 'Abbott', w / 2, 300, 170, { w: 700, a: 'center', c: N });
      g.fillStyle = '#dcdcd8'; g.fillRect(w / 2 - 190, 420, 380, 120); g.fillStyle = G; g.fillRect(0, 690, w, h - 750); g.fillStyle = N; g.fillRect(0, h - 60, w, 60);
      g.fillStyle = '#f8f8f6'; g.fillRect(0, 620, 1720, h - 620); band(g, { ...it, sys: 'c' }, 0, 620, 1720, 150, 100);
      if (it.short) tx(g, it.short, 60, 890, 84, { w: 700 }); temp(g, 230, 1090, 1.6); signs(g, it.hz, 760, 1030, 190); if (it.az) boxed(g, AZ, 700, 1000, 60); tx(g, 'CE', 1540, 1210, 100);
    });
    box(5.4, 2.7, 3, front, null, cv(1300, 1300, (g, w, h) => { g.fillStyle = G; g.fillRect(0, 690, w, h - 750); g.fillStyle = N; g.fillRect(0, h - 60, w, 60); }));
  },
  cal(it) {
    const front = cv(2600, 1500, (g, w) => {
      band(g, it, 110, 0, w - 220, 400, 160);
      let y = 520; if (it.short) { tx(g, it.short, 140, y, 92, { w: 700 }); y += 30; }
      const many = it.lines.length > 3, st = many ? 106 : 130, px = many ? 66 : 78;
      it.lines.forEach(([a, b], i) => { const q = y + 90 + i * st; const bw = boxed(g, a, 140, q, px * .8, 4); tx(g, b, 170 + Math.max(bw, 170), q, px, { w: 600 }); if (it.conc) tx(g, it.conc[1][i], 1050, q, px, { w: 600, a: 'center' }); });
      if (it.conc) tx(g, it.conc[0], 1050, y - 8, 58, { w: 600, a: 'center' });
      signs(g, it.hz, 1380, 590, 190); if (it.az) boxed(g, AZ, 1850, 610, 58); if (!it.noTemp) temp(g, 1500, 1290, 1.6);
      if (it.ref) { const q = boxed(g, 'REF', 1240, 960, 68); tx(g, it.ref, 1280 + q, 960, 92, { w: 700 }); }
      tx(g, 'CE', 2260, 1380, 116);
    });
    const top = cv(2600, 1000, (g, w, h) => { g.fillStyle = it.c; g.fillRect(110, h - 330, w - 220, 330); g.fillStyle = G; g.fillRect(w - 330, 0, 220, h - 330); g.fillStyle = N; g.fillRect(110, 0, w - 220, 36); });
    box(5, 2.88, 1.92, front, top);
  },
  ctl(it) {
    const front = cv(2800, 1240, (g, w, h) => {
      g.fillStyle = G; g.fillRect(0, 0, w, 300); let cx = 80; cx += tx(g, 'Alinity', cx, 205, 156, { c: '#fff', w: 700 }) + 40; cx += tx(g, 'i', cx, 205, 130, { c: '#fff', w: 400 }) + 80; tx(g, it.name, cx, 200, 118, { c: '#fff', w: 700, max: w - cx - 80 });
      g.fillStyle = G; g.fillRect(0, 620, 90, h - 720); g.fillStyle = N; g.fillRect(0, h - 100, 90, 100);
      let y = 410; if (it.short) { tx(g, it.short, 140, y, 92, { w: 700 }); y += 110; }
      it.lines.forEach(([a, b], i) => { boxed(g, a, 140, y + 30 + i * 112, 66); tx(g, b, 720, y + 30 + i * 112, 78, { w: 600 }); });
      signs(g, it.hz, 260, 1050, 190); if (it.az) boxed(g, AZ, 900, 1075, 62); if (!it.noTemp) temp(g, 2000, 530, 1.7); tx(g, 'CE', 2480, 800, 124);
    });
    box(5.4, 2.4, 2.3, front, cv(2800, 1200, (g, w, h) => { g.strokeStyle = '#dcdcd8'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); if (it.short) tx(g, it.short, w * .25, h - 130, 100, { w: 700, a: 'center', c: '#79a63a' }); }));
  },
  chem(it) {
    const lw = it.plain || it.base ? 2000 : 1960;
    const front = cv(2500, 1600, (g, w, h) => {
      if (!it.plain) { g.fillStyle = G; it.base ? g.fillRect(0, 1090, w, h - 1150) : g.fillRect(lw, 760, w - lw, h - 820); if (it.strip) g.fillRect(0, h - 260, w, 200); g.fillStyle = N; g.fillRect(it.base || it.strip ? 0 : lw, h - 60, w, 60); }
      const y0 = it.base ? 90 : 560; band(g, { ...it, sys: it.tag ? '' : 'c' }, 0, y0, lw, 230, 130);
      let y = y0 + 350; if (it.short) { tx(g, it.short, 80, y, 88, { w: 700 }); y += 125; }
      it.lines.forEach(([a, b]) => { const q = boxed(g, a, 80, y, 66); tx(g, b, 120 + q, y, 82, { w: 600 }); y += 125; });
      if (it.ref) { const q = boxed(g, 'REF', 80, y, 66); tx(g, it.ref, 120 + q, y, 88, { w: 700 }); }
      if (it.tag) { g.fillStyle = M; g.fillRect(1480, y0 + 270, 480, 150); tx(g, 'Alinity c', 1720, y0 + 375, 100, { c: '#fff', w: 700, a: 'center' }); }
      temp(g, 1250, y0 + 480, 1.5); signs(g, it.hz, it.strip ? 1580 : 1380, it.strip ? y0 + 590 : y0 + 710, 180); if (it.note) boxed(g, it.note, 80, y0 + 880, 60);
      if (!it.strip) tx(g, 'CE', 1680, it.base ? 960 : y0 + 860, 120);
    });
    const top = cv(2500, 1700, (g, w, h) => { g.strokeStyle = '#dededa'; g.lineWidth = 8; g.strokeRect(w / 2 - 330, h - 130, 660, 200); });
    box(4.5, 2.88, 3, front, top, it.plain ? null : cv(1600, 1600, (g, w, h) => { g.fillStyle = G; const y = it.base ? 1090 : 760; g.fillRect(0, y, w, h - y - 60); g.fillStyle = N; g.fillRect(0, h - 60, w, 60); }));
  },
  ict(it) {
    const front = cv(3000, 1050, (g, w, h) => { g.fillStyle = G; g.fillRect(0, 470, w, h - 530); g.fillStyle = N; g.fillRect(0, h - 60, w, 60); g.fillStyle = '#f8f8f6'; g.fillRect(1040, 0, w - 1040, 900); band(g, { ...it, sys: 'c' }, 1040, 0, w - 1040, 270, 136); tx(g, 'ICT', 1140, 470, 110, { w: 700 }); tx(g, 'CE', 2700, 800, 120); });
    box(5.8, 2.03, 2.5, front, cv(3000, 1290, (g, w, h) => { g.fillStyle = M; g.fillRect(1040, h - 250, w - 1040, 250); }));
  },
  sent(it) {
    const h = it.tall ? 4 : 2.9, R = '#c3202b', ch = it.tall ? 2220 : 1610;
    const front = cv(2220, ch, (g, w) => {
      const y = it.tall ? 560 : 560; tx(g, it.name, 130, y, 140, { w: 700, max: 1500 }); tx(g, 'CE', w - 330, y, 140); g.fillStyle = R; g.fillRect(100, y + 70 + (it.tall ? 130 : 0), w - 200, 9);
      const ry = it.tall ? y + 150 : y + 230, q = boxed(g, 'REF', 130, ry, 76); tx(g, it.ref, 170 + q, ry, 94, { w: 700 }); if (it.vol) tx(g, it.vol, 130, ry + 190, 88, { w: 600 }); temp(g, w - 420, y + (it.tall ? 420 : 330), 1.9);
      if (it.tall) { g.fillStyle = R; g.fillRect(100, ch - 380, w - 200, 14); tx(g, 'SENTINEL', w / 2, ch - 200, 190, { w: 800, a: 'center', c: R }); tx(g, 'D I A G N O S T I C S', w / 2, ch - 110, 78, { w: 500, a: 'center' }); }
    });
    box(4, h, it.tall ? 2.2 : 2.8, front, cv(2220, it.tall ? 1220 : 1550, (g, w, q) => { tx(g, 'SENTINEL', w / 2, q / 2, 200, { w: 800, a: 'center', c: R }); tx(g, 'D I A G N O S T I C S', w / 2, q / 2 + 110, 80, { a: 'center' }); }));
  },
  cart(it) {
    const three = it.n === 3, wd = 5.2, fr = mat(null, { color: it.frame, roughness: .45, clearcoat: .3 }), blk = () => mat(null, { color: '#141516', roughness: .42, clearcoat: .25 });
    put(new RoundedBoxGeometry(wd, .5, 1.1, 4, .08), fr, 0, 3.9, 0); put(new RoundedBoxGeometry(wd, .16, 1.1, 3, .05), fr, 0, .08, 0);
    for (const m of [-1, 1]) { put(new RoundedBoxGeometry(.14, 3.8, 1.1, 3, .05), fr, m * (wd / 2 - .07), 2, 0); const a = put(new RoundedBoxGeometry(.6, .12, .5, 3, .05), fr, m * (wd / 2 + .2), 2.35, .1); a.rotation.z = m * .12; put(new RoundedBoxGeometry(.12, .55, .5, 3, .05), fr, m * (wd / 2 + .46), 2.12, .1); }
    const ws = three ? [1.35, 1.4, 2.0] : [2.72, 2.08]; let x = -wd / 2 + .15;
    ws.forEach((bw, i) => {
      const cx = x + bw / 2; x += bw + .03; put(new RoundedBoxGeometry(bw, 3.5, .98, 4, .07), blk(), cx, 1.92, .1);
      const last = i === ws.length - 1, lw = bw - .22, px = 1000 / 2, W2 = Math.round(lw * px), H2 = Math.round(2.35 * px);
      const lab = cv(W2, H2, (g, w, h) => {
        const A = it.ac;
        if (last) { tx(g, it.name, w / 2, 165, 118, { w: 700, a: 'center', max: w - 70 }); g.fillStyle = A; g.fillRect(0, 225, w, 12); (it.right || (it.sub ? it.sub.split(/ (?=Solution)/) : [])).forEach((t, k) => tx(g, t, 45, 330 + k * 84, 62, { w: 600, max: w - 90 })); abbott(g, w - 45, h - 50, 74, K); }
        else {
          const sq = (q, n) => { g.fillStyle = A; for (let k = 0; k < n; k++) g.fillRect(q + k * 105, 45, 78, 110); };
          if (three && i === 0) sq(80, 3); else { g.fillStyle = A; if (!three) sq(50, 3); const q = three ? 40 : 400; g.fillRect(q - 25, 0, 20, 180); g.fillRect(q - 25, 180, w, 14); tx(g, 'Alinity', q + 30, 135, three ? 104 : 124, { w: 700, c: N }); if (!three) tx(g, 'c', q + 480, 135, 96, { c: G, w: 600 }); }
          (it.left || []).forEach((t, k) => boxed(g, t, 50, 340 + k * 130, 62)); if (!three || i === 0) temp(g, three ? 260 : w - 320, three ? h - 180 : h - 160, 1.4, it.lo || (three ? '2°C' : '15°C'), it.hi || (three ? '8°C' : '30°C'));
        }
        signs(g, (it.hz || [])[i], 170, three ? 570 : 760, 175, 1.55);
      });
      decal(lw, 2.35, lab, cx, 2.12, .595);
      const cap = it.caps[i]; if (cap) { const cm = mat(null, { color: cap === 1 ? '#151515' : cap, roughness: .4 }); put(new T.CylinderGeometry(.3, .33, .2, 40), cm, cx, 4.22, 0); put(new RoundedBoxGeometry(.72, .5, .16, 5, .07), cm, cx, 4.52, 0); } else { const e = put(new T.CylinderGeometry(.3, .3, .02, 40), blk(), cx, 4.155, 0); e.castShadow = false; }
    });
  },
  black(it) {
    const w = it.slim ? 1.9 : it.big ? 3.7 : 2.9, d = it.slim ? 1.7 : 1.7, h = it.big ? 3.9 : it.slim ? 3.4 : 3.2, q = .42, m = mat(null, { color: '#17191a', roughness: .4, clearcoat: .3 });
    bottle([[0, w * .86, d * .8, q], [.06, w * .96, d * .94, q], [.7, w * .97, d * .95, q], [.76, w, d, q], [h * .7, w, d, q], [h * .7 + .06, w * .97, d * .95, q], ...shoulder(h * .86, h, [w * .97, d * .95, q], [1.25, 1.2, .6])], m);
    put(new RoundedBoxGeometry(w * .72, .3, .12, 5, .06), m, 0, h * .79, d / 2 - .06);
    lathe([[.58, 0], [.58, .3]], m, h - .1); ridged(.72, .42, h + .06, it.collar, 44, .025); put(new T.CylinderGeometry(.66, .66, .42, 64), mat(null, { color: '#1e2021', roughness: .55 }), 0, h + .74, 0);
    const ink = it.ink || '#ffffff', lh = it.big ? 1.25 : h * .7 - .82, lw = w - .5;
    if (it.big) for (const x of [-1, 1]) { const e = put(new T.SphereGeometry(.3, 40, 24), mat(null, { color: '#050606', roughness: .7 }), x * .62, 2.42, d / 2 - .02); e.scale.set(.75, 1.15, .1); }
    const lab = cv(Math.round(lw * 560), Math.round(lh * 560), (g, W2, H2) => {
      g.fillStyle = '#fff'; g.fillRect(40, 0, W2 * .42, 120); tx(g, 'Alinity', 65, 92, 92, { w: 700, c: N, max: W2 * .36 }); abbott(g, W2 - 40, 95, 78, ink);
      tx(g, it.name, 60, 260, 108, { w: 700, c: ink, max: W2 - 110 }); tx(g, it.vol, it.big ? 420 : 60, it.big ? 420 : 390, 104, { w: 700, c: ink });
      signs(g, it.hz, it.slim ? 150 : 170, it.slim ? H2 - 300 : H2 - (it.big ? 130 : 175), it.slim ? 170 : 190, 1.5); tx(g, 'CE', W2 - 60, H2 - 60, 100, { a: 'right', c: ink });
    }, it.lc);
    decal(lw, lh, lab, 0, .8 + lh / 2, d / 2 + .012, { roughness: .4 });
  },
  lyse(it) {
    const w = 2.7, d = 2, h = 3.7, m = mat(null, { color: '#f7f8f8', roughness: .38, clearcoat: .2 });
    bottle([[0, w * .84, d * .84, .3], [.06, w * .9, d * .9, .32], [h * .68, w, d, .36], ...shoulder(h * .68, h, [w, d, .36], [1.15, 1.15, .57], 14)], m);
    lathe([[.55, 0], [.55, .3]], m, h - .05); put(new T.CylinderGeometry(.66, .68, 1, 72), mat(null, { color: it.c, roughness: .28, clearcoat: .6 }), 0, h + .62, 0);
    const lab = cv(1300, 1000, (g, W2, H2) => {
      g.strokeStyle = it.c; g.lineWidth = 12; g.beginPath(); g.ellipse(190, 210, 140, 125, 0, 0, 7); g.stroke(); g.save(); g.clip(); for (let i = -2; i < 3; i++) { g.fillStyle = it.c; g.fillRect(178 + i * 50, 90, 24, 240); } g.restore();
      tx(g, it.name, 380, 190, 112, { w: 800, max: 870 }); g.fillStyle = it.c; g.fillRect(360, 240, W2 - 380, 9); g.fillRect(40, H2 - 130, W2 - 80, 9);
      tx(g, 'mindray', 70, H2 - 40, 84, { w: 700, c: '#4a4d50' }); boxed(g, 'IVD', W2 - 250, 480, 66); tx(g, 'CE', W2 - 250, 640, 110);
    }, '#fbfbfb');
    const l = decal(1.95, 1.5, lab, 0, 1.25, d / 2 - .015); l.rotation.x = .035; l.position.z = d / 2 - .02;
  },
  pouch(it) {
    const foil = mat(null, { color: '#c9ccce', metalness: .85, roughness: .27, clearcoat: .4 });
    const q = rrect(3, 4, .28), g = new T.ExtrudeGeometry(q, { depth: .02, bevelEnabled: true, bevelSize: .02, bevelThickness: .01 }); put(g, foil, 0, 2.05, -.02);
    const pg = new T.PlaneGeometry(2.6, 3.5, 60, 80), a = pg.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i) / 1.3, y = a.getY(i) / 1.75, e = Math.max(0, (1 - x ** 4) * (1 - y ** 4)); a.setZ(i, .5 * Math.sqrt(e) + .012 * Math.sin(x * 9 + y * 6) * e + .01 * Math.sin(y * 17 - x * 5) * e); } pg.computeVertexNormals(); put(pg, foil, 0, 1.95, .02);
    const pl = mat(null, { color: '#f2f4f4', roughness: .35 }); for (const [y, R] of [[4.12, .3], [4.24, .36], [4.36, .3], [4.48, .34]]) put(new T.CylinderGeometry(R, R, .1, 48), pl, 0, y, .05); put(new T.CylinderGeometry(.27, .31, .7, 48), mat(null, { color: it.c, roughness: .3, clearcoat: .5 }), 0, 4.88, .05);
    const lab = cv(1100, 1500, (c, w, h) => {
      c.strokeStyle = it.c; c.lineWidth = 11; c.beginPath(); c.ellipse(160, 160, 115, 105, 0, 0, 7); c.stroke(); c.save(); c.clip(); for (let i = -2; i < 3; i++) { c.fillStyle = it.c; c.fillRect(150 + i * 42, 40, 20, 240); } c.restore();
      tx(c, it.name, 320, 160, 118, { w: 800, max: 730 }); c.fillStyle = it.c; c.fillRect(300, 215, w - 340, 9); boxed(c, 'IVD', 850, 480, 68); tx(c, 'CE', 850, 650, 112); tx(c, 'mindray', w - 60, h - 80, 116, { w: 700, a: 'right', c: '#3c4043' });
    }, '#fafafa');
    decal(1.75, 2.38, lab, 0, 1.95, .56);
  },
  vial(it) {
    const R = it.big ? 1.35 : 1.22, h = it.big ? 2.75 : 2.5, glass = mat(null, { color: '#dfe3e0', roughness: .08, transmission: .85, thickness: .5, ior: 1.5 });
    lathe([[0, .02], [R - .12, .02], [R - .02, .1], [R, .25], [R, h - .25], [R - .06, h - .05], [R - .25, h + .15], [.92, h + .22], [.92, h + .5]], glass);
    lathe([[0, .1], [R - .1, .1], [R - .08, it.big ? 2 : .9], [0, it.big ? 2 : .9]], mat(null, { color: '#e6dfcb', roughness: .9 }));
    const lc = it.lc || it.c, lh = 1.85, LW = 4096, LH = Math.round(LW * lh / (Math.PI * 2 * (R + .015)));
    const lab = cv(LW, LH, (g, w, H2) => {
      if (!it.outline) { g.fillStyle = lc; g.fillRect(0, H2 - 80, w, 80); } const x = w / 2 - 600; if (it.outline) { g.strokeStyle = K; g.lineWidth = 8; g.strokeRect(x, 60, 170, 150); } else { g.fillStyle = lc; g.fillRect(x, 60, 170, 150); }
      tx(g, 'SIEMENS', x + 960, 150, 108, { w: 800, a: 'right' }); tx(g, 'Healthineers', x + 960, 255, 108, { w: 800, a: 'right' }); if (it.hz) signs(g, it.hz, x + 1100, 150, 125);
      let vx = x + 40; if (it.arrow) { g.strokeStyle = K; g.lineWidth = 9; g.beginPath(); g.moveTo(x + 40, 390); g.lineTo(x + 250, 390); g.moveTo(x + 200, 358); g.lineTo(x + 255, 390); g.lineTo(x + 200, 422); g.stroke(); vx = x + 330; }
      tx(g, it.vol, vx, 425, 108); if (it.name) tx(g, it.name, x + 40, it.extra ? 548 : 585, 128, { w: 500 }); if (it.boxName) boxed(g, it.boxName, x + 40, it.big ? 590 : 640, it.big ? 112 : 128, 8); if (it.boxName2) boxed(g, it.boxName2, x + 520, 548, 96, 7);
      if (it.extra) tx(g, it.extra, x + 40, 652, 84); if (it.letter) { g.strokeStyle = K; g.lineWidth = 9; g.strokeRect(x + 890, 420, 200, 250); tx(g, it.letter, x + 990, 605, 170, { w: 800, a: 'center' }); }
      tx(g, it.num, x + 40, H2 - 118, it.big ? 80 : 92); temp(g, x + 950, H2 - 170, 1.25);
    }, '#fbfbf9');
    const c = put(new T.CylinderGeometry(R + .015, R + .015, lh, 160, 1, true), mat(lab, { roughness: .45 }), 0, 1.15, 0); c.rotation.y = Math.PI;
    ridged(R + .06, it.big ? 1.15 : 1.1, h + .28, it.c, 60, .022);
  },
  tech(it) {
    const front = cv(2400, 1800, (g, w, h) => {
      g.fillStyle = '#fbfbfb'; g.fillRect(170, 60, w - 340, h - 230); const B = '#3f6fb8'; g.strokeStyle = B; g.lineWidth = 16;
      for (const m of [-1, 1]) for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(600, 330 - k * 6); g.quadraticCurveTo(600 + m * 150, 330 - k * 34, 600 + m * 330, 150 + k * 32); g.stroke(); }
      tx(g, 'T E C H N O P A T H', 600, 460, 50, { a: 'center', w: 600, c: '#5a5f66' }); tx(g, 'TECHNOPATH', 1040, 230, 122, { w: 600, max: 640 }); if (it.ref) { const q = boxed(g, 'REF', 1730, 225, 60); tx(g, it.ref, 1750 + q, 225, 66, { w: 600, max: 2200 - 1750 - q }); }
      g.fillStyle = K; g.fillRect(1040, 270, 1140, 6); tx(g, it.name, 1040, 385, 106, { w: 600, max: 1140 });
      it.lines.forEach(([n, v], i) => { const y = 640 + i * 170; boxed(g, 'CONTROL', 240, y, 74); tx(g, n, 680, y + 14, 150, { w: 600 }); if (v) tx(g, v, 830, y, 92, { w: 600 }); });
      tx(g, 'CE', 1330, 660, 150); boxed(g, 'IVD', 1760, 620, 72); sign(g, 'B', 2090, 595, 120); if (it.lo) temp(g, 1500, 960, 2.1, it.lo, it.hi);
    }, '#27305c');
    box(4, 3, 2.6, front, cv(2400, 1560, (g, w, h) => { g.fillStyle = '#fbfbfb'; g.fillRect(170, h - 320, w - 340, 320); }, '#27305c'), null, { color: '#27305c' });
  },
  carton(it) {
    const kraft = '#c69a63', ds = it.k === 'ds';
    const front = cv(2400, ds ? 1900 : 2200, (g, w, h) => {
      if (ds) { const D = '#69a83a'; g.fillStyle = D; g.fillRect(0, 0, w, 90); g.fillRect(0, h - 110, w, 110); g.beginPath(); g.arc(420, 430, 130, 0, 7); g.fill(); g.fillStyle = kraft; for (let i = -2; i < 3; i++) g.fillRect(410 + i * 50, 290, 20, 280); tx(g, 'DS DILUENT', 620, 495, 190, { w: 800 }); boxed(g, 'IVD', 2020, 480, 90); }
      else { g.fillStyle = '#eef3f8'; g.fillRect(560, 700, 1280, 640); if (it.name.includes(' A ')) { g.save(); g.translate(690, 1290); g.rotate(-Math.PI / 2); tx(g, 'Baso', 0, 0, 200, { w: 900, f: 'Georgia, serif' }); g.restore(); } g.fillStyle = it.c; g.beginPath(); g.ellipse(1670, 850, 130, 110, 0, 0, 7); g.fill(); tx(g, 'Wright-Giemsa Stain', 760, 880, 78, { w: 700 }); tx(g, it.name, 760, 1030, 100, { w: 600, max: 1020 }); boxed(g, 'IVD', 760, 1210, 66); }
    }, kraft);
    const b = ds ? [4.8, 3.8, 3.4] : [4.2, 3.85, 3.2]; box(...b, front, cv(2400, 1700, (g, w, h) => { g.fillStyle = 'rgba(120,80,35,.35)'; g.fillRect(0, h / 2 - 4, w, 8); if (ds) { g.fillStyle = '#69a83a'; g.fillRect(0, h - 90, w, 90); } }, '#cfa56f'), null, { color: kraft, r: .05 });
    if (ds) { const st = mat(null, { color: '#f4f5f5', roughness: .4 }); put(new T.BoxGeometry(.2, b[1] + .03, b[2] + .03), st, 1.32, b[1] / 2 + .01, 0); put(new T.BoxGeometry(b[0] + .03, .02, .2), st, 0, b[1] + .01, -.4); }
  },
  tall(it) {
    const pr = it.k === 'probe';
    const front = cv(1300, 2200, (g, w, h) => {
      if (pr) { const B = '#2b3f8f'; g.fillStyle = B; g.fillRect(0, 740, w, 10); g.fillRect(0, 762, w, 5); g.fillRect(0, 990, w, 10); tx(g, 'PROBE CLEANSER', w / 2, 910, 126, { w: 800, a: 'center', max: 1180 }); tx(g, 'CE', 90, 1500, 150); tx(g, 'mindray', w - 90, 1500, 120, { w: 700, a: 'right', c: '#3c4043' }); }
      else { const D = '#9ac31c'; tx(g, 'sysmex', w - 80, 230, 100, { w: 700, a: 'right' }); g.fillStyle = D; g.fillRect(80, 300, 440, 330); tx(g, 'CLI', 300, 520, 170, { w: 800, a: 'center', f: 'Menlo, monospace' }); g.strokeStyle = D; g.lineWidth = 12; g.strokeRect(80, 300, w - 160, 330); g.beginPath(); g.moveTo(520, 465); g.lineTo(w - 80, 465); g.stroke(); tx(g, 'CA CLEAN™ I', 560, 420, 100, { w: 600, max: 620 }); tx(g, 'CA クリーン™ I', 560, 590, 100, { w: 600, max: 620 }); const q = boxed(g, 'REF', 90, 790, 74); tx(g, '964-0631-3', 130 + q, 790, 88); boxed(g, 'IVD', 90, 970, 74); signs(g, 'C', 260, 1260, 260); }
    });
    box(2.35, 3.98, 2.1, front);
  },
  slides() {
    const foil = mat(null, { color: '#b9bdc0', metalness: .85, roughness: .32 }), g0 = new RoundedBoxGeometry(5.1, 1.25, 3.7, 14, .35), a = g0.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, a.getY(i) + .05 * Math.sin(x * 5 + z * 3) + .04 * Math.sin(z * 9 - x * 4)); } g0.computeVertexNormals(); put(g0, foil, 0, .62, 0);
    const R = '#c4232c', f = cv(2200, 1600, (g, w) => { tx(g, 'mindray', w - 330, 260, 250, { w: 800, a: 'right', c: R }); g.fillStyle = R; g.fillRect(90, 320, w - 180, 14); tx(g, 'MICROSCOPE SLIDES', 190, 580, 170, { w: 900, c: R, max: 1700 }); tx(g, '50', 1600, 1180, 260, { w: 900, c: R }); tx(g, 'PCS', 1910, 1180, 90, { w: 800, c: R }); boxed(g, 'IVD', 190, 1180, 100); }, '#f1f3f4');
    const t = put(new RoundedBoxGeometry(4.1, .5, 2.98, 3, .04), [mat(null, { color: '#e4e7e8' }), mat(null, { color: '#e4e7e8' }), mat(f), mat(null), mat(null, { color: '#e4e7e8' }), mat(null)], 0, 1.28, 0);
  },
  ribbon() {
    const blk = mat(null, { color: '#26272a', roughness: .3, clearcoat: .6 }); lathe([[.72, 0], [2.1, 0], [2.15, .04], [2.15, 2.2], [2.1, 2.24], [.72, 2.24], [.72, 0]], blk); lathe([[.6, -.0], [.74, 0], [.74, 2.3], [.6, 2.3], [.6, 0]], mat(null, { color: '#b98f5c', roughness: .9 }));
    const c = cv(1500, 1000, (g, w) => { tx(g, 'RICOH_B118W', w / 2, 270, 170, { w: 800, a: 'center' }); tx(g, 'TX0403020RB', w / 2, 520, 140, { w: 600, a: 'center' }); tx(g, '(40mm x 300M)', w / 2, 760, 130, { w: 600, a: 'center' }); }, '#fbfbfb');
    const l = put(new T.CylinderGeometry(2.165, 2.165, 1.35, 60, 1, true, -.48, .96), mat(c), 0, 1.1, 0); l.castShadow = false;
  },
  can() {
    const m = mat(null, { color: '#eef1f1', roughness: .35, clearcoat: .2 }), q = new T.Shape(); [[-1.5, .5], [-1.1, 0], [1.1, 0], [1.6, .6], [1.7, 3.9], [1.5, 4.9], [1.05, 5.15], [-.05, 5.1], [-.5, 4.2], [-1.5, 3.7]].forEach(([x, y], i) => q[i ? 'lineTo' : 'moveTo'](x, y)); q.closePath();
    const o = new T.Path(); [[-.1, 3.4], [1.2, 3.4], [1.32, 4.4], [1, 4.75], [.2, 4.75]].forEach(([x, y], i) => o[i ? 'lineTo' : 'moveTo'](x, y)); o.closePath(); q.holes.push(o);
    put(new T.ExtrudeGeometry(q, { depth: 1.1, bevelEnabled: true, bevelSize: .16, bevelThickness: .2, bevelSegments: 8 }), m, 0, .16, -.55);
    const cp = ridged(.48, .5, 0, '#cf1f2a', 40, .02); cp.position.set(-1, 4.3, 0); const nk = lathe([[.4, 0], [.4, .6]], m, 3.8); nk.position.x = -1;
    decal(1.9, .95, cv(1400, 700, (g, w, h) => { g.strokeStyle = '#1b4f9c'; g.lineWidth = 34; g.strokeRect(17, 17, w - 34, h - 34); tx(g, 'CA1311', w / 2, 180, 110, { w: 700, a: 'center' }); tx(g, 'Methanol', w / 2, 420, 210, { w: 800, a: 'center' }); }, '#fbfcfd'), .05, 2.1, .766); decal(.62, .62, cv(400, 400, (g) => sign(g, 'F', 200, 200, 260), '#fbfcfd'), .05, 1.25, .766);
  },
  cups(it) {
    const o = it.k === 'rv' ? { color: '#f4f7f8', transparent: true, opacity: .74, roughness: .45, side: T.DoubleSide, forceSinglePass: false } : { color: '#f3fafb', transparent: true, opacity: .42, roughness: .06, clearcoat: 1, side: T.DoubleSide, forceSinglePass: false };
    const P = { cup: [[0, 0], [.12, .02], [.42, .3], [.45, .38], [.45, 3], [.5, 3.02], [.5, 3.3], [.95, 3.34], [.95, 3.8], [.88, 3.8], [.86, 3.42], [.4, 3.36], [.38, .5], [0, .3]], rv: [[0, 0], [.3, .06], [.5, .25], [.56, .55], [.62, 3.3], [.86, 3.3], [.86, 3.72], [.6, 3.72], [.54, 3.6], [.48, .6], [0, .15]], cuv: [[0, .1], [.44, .1], [.46, 0], [.52, 0], [.62, 3.3], [.98, 3.32], [.98, 3.46], [.55, 3.46], [.46, .5], [0, .45]] }[it.k];
    const xs = it.k === 'rv' ? [-1.9, 0, 1.9] : [-1.15, 1.15]; xs.forEach((x, i) => { const m = lathe(P, mat(null, o), 0); m.position.set(x, .05, i % 2 ? .1 : -.1); m.rotation.z = xs.length > 2 ? 0 : (i ? -.07 : .07); });
  },
  open(it) {
    const f = cv(2400, 1300, (g, w) => { tx(g, 'MINDRAY', 330, 250, 118, { w: 800 }); const e = 980 + tx(g, it.name, 980, 260, 200, { w: 700 }); tx(g, 'CONTROL', e + 60, 250, 100, { w: 500 }); boxed(g, 'IVD', 330, 640, 80); });
    const w = 4.8, h = 2.55, d = 2, wall = mat(null, { color: '#f5f5f3' }); put(new T.BoxGeometry(w, h, .05), [wall, wall, wall, wall, mat(f), wall], 0, h / 2, d / 2); put(new T.BoxGeometry(w, h, .05), wall, 0, h / 2, -d / 2); for (const m of [-1, 1]) { put(new T.BoxGeometry(.05, h, d), wall, m * w / 2, h / 2, 0); const fl = put(new T.BoxGeometry(1, .03, d * .9), wall, m * (w / 2 + .45), h + .13, 0); fl.rotation.z = m * .28; }
    const lid = put(new T.BoxGeometry(w * .96, 1.7, .04), wall, 0, h + .78, -d / 2 - .22); lid.rotation.x = -.26; put(new T.BoxGeometry(w - .1, .1, d - .1), mat(null, { color: '#232527', roughness: 1 }), 0, h - .42, 0);
    const Z = { b: '#1f86d8', g: '#178a45', r: '#d2262f' }; for (const [z, row] of it.rows) [...row].forEach((q, i) => { const k = Z[q];  const x = -1.95 + i * .78; put(new T.CylinderGeometry(.27, .29, .55, 36), mat(null, { color: k, roughness: .35 }), x, h - .12, z); const e = put(new T.CylinderGeometry(.12, .12, .02, 24), mat(null, { color: '#e9eef0' }), x, h + .165, z); e.castShadow = false; });
  },
  oil() {
    const am = mat(null, { color: '#3b1808', roughness: .1, clearcoat: 1, clearcoatRoughness: .05 }); lathe([[0, 0], [1.3, 0], [1.42, .1], [1.45, .3], [1.45, 3], [1.35, 3.35], [1.05, 3.65], [.9, 3.8], [.9, 4.05]], am); ridged(.98, .5, 4, '#cf2a2a', 50, .02);
    const l = cv(2300, 1900, (g, w, h) => { g.fillStyle = '#d9622b'; g.fillRect(0, 0, w, 40); const q = boxed(g, 'REF', 1160, 210, 80, 6); tx(g, '1.04699.0500', 1190 + q, 210, 110, { w: 700, max: 850 }); tx(g, '500 ml', 90, 420, 140, { w: 700 }); tx(g, 'Microscopy', 1160, 440, 112, { w: 700 }); tx(g, 'Immersion oil', 1160, 640, 132, { w: 800 }); tx(g, 'for microscopy', 1160, 780, 112); temp(g, 480, h - 460, 2, '15°C', '25°C'); boxed(g, 'IVD', 90, h - 130, 90, 6); tx(g, 'CE', 420, h - 110, 150); sign(g, 'T', 800, h - 160, 170); tx(g, 'sigmaaldrich.com', 1160, h - 120, 100, { w: 700, c: '#d9622b' }); }, '#fafafa');
    const c = put(new T.CylinderGeometry(1.465, 1.465, 2.5, 90, 1, true, -1, 2), mat(l, { roughness: .4 }), 0, 1.6, 0); c.castShadow = false;
  },
};

function shot(it) {
  s = new T.Scene(); s.environment = env; s.environmentIntensity = .55; root = new T.Group(); s.add(root);
  MAKE[it.t](it);
  if (!['vial', 'oil', 'ribbon', 'cups'].includes(it.t)) root.rotation.y = -.3;
  root.updateMatrixWorld(true); const b = new T.Box3().setFromObject(root), c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3());
  const lie = (m, y, o) => { const f = new T.Mesh(new T.PlaneGeometry(60, 60), m); f.rotation.x = -Math.PI / 2; f.position.y = y; f.renderOrder = o; s.add(f); return f; };
  s.add(wall());
  // A hair above the base, so rounded bottom edges leave no bright gap.
  const ground = b.min.y + .035;
  const mirror = new T.Group(); mirror.add(root.clone()); mirror.scale.y = -1; mirror.position.y = 2 * ground; mirror.traverse((m) => { m.castShadow = m.receiveShadow = false; m.renderOrder = -50; }); s.add(mirror);
  for (let i = 0; i < SHEETS; i++) lie(veil(), ground - .004 - i * .13, -10 - i).material.uniforms.a.value = i ? .24 : .8;
  lie(new T.ShadowMaterial({ color: '#0b2a30', opacity: .5 }), ground, -1).receiveShadow = true;
  const lamp = (l, near, far) => { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.target.position.copy(c); Object.assign(l.shadow.camera, { near, far }); s.add(l, l.target); return l; };
  const key = lamp(new T.SpotLight('#fffaf2', 1, 0, .62, .4, 2), 3, 30), sky = lamp(new T.DirectionalLight('#eef6ff', 1.3), .5, 40);
  Object.assign(sky.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  const cam = new T.PerspectiveCamera(22, W / H, .1, 100), need = Math.max(z.y * 1.06 + z.z * (it.t === 'slides' ? .8 : .3), (z.x + z.z * .15) * .75 * 1.05), dist = need / 2 / Math.tan(11 * Math.PI / 180) + z.z / 2;
  const up = it.t === 'slides' ? .72 : .27; cam.position.set(c.x, c.y + dist * up, c.z + dist * Math.sqrt(1 - up * up)); cam.lookAt(c.x, c.y, c.z);
  r.setRenderTarget(sum); r.setClearColor(0, 0); r.clear();
  for (let i = 1; i <= PASSES; i++) {
    const [u, v, p, q] = [2, 3, 5, 7].map((n) => halton(i, n)), t = u * Math.PI * 2, e = Math.sqrt(v), f = p * Math.PI * 2, k = Math.sqrt(q);
    key.position.set(c.x - 4.6 + Math.cos(t) * e * 2, c.y + 8.4 + Math.sin(t) * e * 1.2, c.z + 7.4 + Math.sin(t) * e * 1.6); key.intensity = 2.65 * 151;
    sky.position.set(c.x + Math.cos(f) * k * 15, c.y + Math.sqrt(1 - q) * 15 + .6, c.z + Math.sin(f) * k * 15);
    cam.setViewOffset(RW, RH, halton(i, 11) - .5, halton(i, 13) - .5, RW, RH);
    r.setRenderTarget(one); r.autoClear = true; r.render(s, cam); r.setRenderTarget(sum); r.autoClear = false; r.render(addUp, flat);
  }
  r.setRenderTarget(null); r.autoClear = true; r.render(develop, flat);
  const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, 0, 0, W, H);
  s.traverse((m) => { if (m.geometry) m.geometry.dispose(); [m.material].flat().forEach((x) => { if (x) { x.map?.dispose(); x.dispose(); } }); }); key.dispose(); sky.dispose();
  return o.toDataURL('image/webp', .88);
}

// #part/parts splits the work over several browser windows; #id,id draws a few.
const [a, n] = location.hash.slice(1).split('/'), ids = Object.keys(ITEMS), out = {};
const pick = n ? ids.filter((_, i) => i % +n === +a) : a ? a.split(',') : ids;
for (const id of pick) { try { out[id] = shot(ITEMS[id]); } catch (e) { out[id] = `ERROR ${e.message}`; } }
const pre = document.createElement('pre'); pre.id = 'out'; pre.textContent = JSON.stringify(out); document.body.appendChild(pre);
