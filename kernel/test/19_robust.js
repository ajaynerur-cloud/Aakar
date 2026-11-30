// AakarKernel 1.12: corner blends, full round, tolerant booleans, mesh repair.
require('./_earcut.js')(); require('../dist/aakar-kernel.js');
const K = globalThis.AakarKernel.kernel, PI = Math.PI;
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b)); let p = 0, f = 0;
const T = (n, ok, d) => { ok ? p++ : f++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (d ? '  ' + d : '')); };
const run = (n, fn) => { try { fn(); } catch (e) { T(n, false, 'threw: ' + e.message); } };
const thr = (fn) => { try { fn(); return false; } catch (e) { return e.message; } };
run('corner', () => {
  const h = K.box(40, 30, 20), r = 3, spec = { v: [40, 30, 20], to: [[0, 30, 20], [40, 0, 20], [40, 30, 0]], normals: [[0, 1, 0], [1, 0, 0], [0, 0, 1]] };
  const o = K.roundCorner(h, spec, r);
  // three edge rounds meeting in a ball octant: removed = 3 * (1-pi/4) r^2 * (L - r) + corner piece
  const q = (1 - PI / 4) * r * r, ball = r * r * r * (1 - PI / 6);   // corner cube minus one-eighth ball
  const exp = 24000 - (q * (40 - r) + q * (30 - r) + q * (20 - r) + ball);
  T('sphere corner volume exact', rel(K.volume(o), exp) < 1e-6, K.volume(o) + ' vs ' + exp);
  T('valid, has a sphere face', K.validate(o).ok && K.faceLoops(o).some((x) => x.kind === 'sphere'));
  T('non-perpendicular faces refused', /perpendicular/.test(thr(() => K.roundCorner(h, { v: [40, 30, 20], to: spec.to, normals: [[0, 1, 0], [1, 0, 0], [0.5, 0, 0.87]] }, r)) || ''));
  T('edge shorter than radius refused', !!thr(() => K.roundCorner(h, spec, 25)));
});
run('full round', () => {
  const w = 6, h = K.box(w, 40, 20), o = K.fullRound(h, { p0: [0, 0, 20], p1: [0, 40, 20], nA: [-1, 0, 0], nT: [0, 0, 1], w });
  const exp = w * 40 * 20 - (w * w / 2 - PI * w * w / 8) * 40;
  T('full round volume exact', rel(K.volume(o), exp) < 1e-9, K.volume(o) + ' vs ' + exp);
  T('valid, cylinder face', K.validate(o).ok && K.faceLoops(o).some((x) => x.kind === 'cylinder'));
});
run('tolerant', () => {
  const a = K.box(10, 10, 10), b = K.translate(K.box(5, 5, 5), [5, 5, 5]);
  const r = K.tolerant('cut', a, b); T('plain case is exact', r.__tolerant.mode === 'exact' && rel(K.volume(r), 1000 - 125) < 1e-9);
  T('bad op refused', !!thr(() => K.tolerant('xor', a, b)));
});
run('heal', () => {
  const m = K.mesh ? K.mesh(K.box(20, 30, 40)) : null; if (!m) { T('mesh available', false); return; }
  const P = Array.from(m.positions), I = Array.from(m.indices);
  const drop = I.slice(3);                                                  // lose one triangle -> hole
  let r = K.heal({ positions: P, indices: drop }); T('hole filled, volume restored', rel(K.volume(r.body), 24000) < 1e-6 && K.validate(r.body).ok, K.volume(r.body) + ' ' + JSON.stringify(r.report));
  const flipped = I.slice(); for (let i = 0; i < 9; i += 3) { const t = flipped[i + 1]; flipped[i + 1] = flipped[i + 2]; flipped[i + 2] = t; }
  r = K.heal({ positions: P, indices: flipped }); T('flipped triangles re-oriented', rel(K.volume(r.body), 24000) < 1e-6);
  const inv = I.slice(); for (let i = 0; i < inv.length; i += 3) { const t = inv[i + 1]; inv[i + 1] = inv[i + 2]; inv[i + 2] = t; }
  r = K.heal({ positions: P, indices: inv }); T('fully inside-out mesh turned outward', K.volume(r.body) > 0 && rel(K.volume(r.body), 24000) < 1e-6);
  const dup = I.concat(I.slice(0, 6)); r = K.heal({ positions: P, indices: dup }); T('duplicate triangles dropped', rel(K.volume(r.body), 24000) < 1e-6 && r.report.duplicate >= 2, JSON.stringify(r.report));
  const P2 = P.concat([100, 100, 100, 101, 100, 100, 100, 101, 100]), I2 = I.concat([P.length / 3, P.length / 3 + 1, P.length / 3 + 2]);
  r = K.heal({ positions: P2, indices: I2 }); T('stray piece dropped', rel(K.volume(r.body), 24000) < 1e-6 && r.report.componentsDropped >= 1);
});
console.log(p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
