// AakarKernel 1.12: draft angle (exact) and variable-radius fillet (faceted rolled surface, bounded error).
require('./_earcut.js')(); require('../dist/aakar-kernel.js');
const K = globalThis.AakarKernel.kernel, PI = Math.PI, tn = Math.tan;
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b)); let p = 0, f = 0;
const T = (n, ok, d) => { ok ? p++ : f++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (d ? '  ' + d : '')); };
const run = (n, fn) => { try { fn(); } catch (e) { T(n, false, 'threw: ' + e.message); } };
const thr = (fn) => { try { fn(); return false; } catch (e) { return e.message; } };
const B = () => K.box(40, 30, 20), V0 = 24000, th = 5 * PI / 180;
const wall = (x) => ({ point: [x, 15, 10], normal: [x ? 1 : -1, 0, 0] });
run('draft', () => {
  const r = K.draft(B(), { faces: [wall(40)], angle: 5, pull: [0, 0, 1] }), dv = 0.5 * 20 * 20 * tn(th) * 30;
  T('one wall, 5 deg: volume = box - wedge', rel(K.volume(r), V0 - dv) < 1e-9, K.volume(r) + ' vs ' + (V0 - dv)); T('valid, still 6 faces', K.validate(r).ok && K.faceLoops(r).length === 6);
  const tilted = K.faceLoops(r).find((x) => x.kind === 'plane' && Math.abs(x.n[0] - Math.cos(th)) < 1e-9); T('wall normal tilted by exactly 5 deg', !!tilted && Math.abs(tilted.n[2] - Math.sin(th)) < 1e-9);
  const a = K.draft(B(), { faces: [wall(40)], angle: -5, pull: [0, 0, 1] }); T('negative angle adds the same wedge', rel(K.volume(a), V0 + dv) < 1e-9, K.volume(a));
  const all = K.draft(B(), { faces: [wall(40), wall(0), { point: [20, 0, 10], normal: [0, -1, 0] }, { point: [20, 30, 10], normal: [0, 1, 0] }], angle: 5, pull: [0, 0, 1] });
  const tt = 20 * tn(th), A1 = 40 * 30, A2 = (40 - 2 * tt) * (30 - 2 * tt), Am = (40 - tt) * (30 - tt), fr = 20 / 6 * (A1 + 4 * Am + A2);   // prismatoid formula (the two sections are not similar) T('four walls: frustum volume', rel(K.volume(all), fr) < 1e-9, K.volume(all) + ' vs ' + fr); T('four walls valid', K.validate(all).ok);
  const dn = K.draft(B(), { faces: [wall(40)], angle: 5, pull: [0, 0, -1] }); T('pull -z hinges at the top', rel(K.volume(dn), V0 - dv) < 1e-9, K.volume(dn));
  const nu = K.draft(B(), { faces: [wall(40)], angle: 5, pull: [0, 0, 1], neutral: [40, 15, 10] }); T('neutral plane at mid height: only the upper half tilts (face splits in two)', rel(K.volume(nu), V0 - 0.5 * 10 * 10 * tn(th) * 30) < 1e-9 && K.faceLoops(nu).length === 7, K.volume(nu));
  T('face facing along the pull is refused', /faces along the pull/.test(thr(() => K.draft(B(), { faces: [{ point: [20, 15, 20], normal: [0, 0, 1] }], angle: 5, pull: [0, 0, 1] }))));
  T('curved neighbour is refused', /flat neighbour/.test(thr(() => K.draft(K.cylinder(8, 20), { faces: [{ point: [0, 0, 0], normal: [0, 0, -1] }], angle: 5, pull: [1, 0, 1] })) || ''));
  const sl = K.draft(B(), { faces: [wall(40)], angle: 4, pull: [0.1, 0, 1] }); T('slanted pull direction works', K.validate(sl).ok && K.volume(sl) < V0);
  T('angle out of range refused', !!thr(() => K.draft(B(), { faces: [wall(40)], angle: 60, pull: [0, 0, 1] })));
  const st = K.draft(K.cut(B(), K.translate(box5(), [0, 0, 0])), { faces: [wall(40)], angle: 3, pull: [0, 0, 1] }); T('draft after a boolean', K.validate(st).ok);
});
function box5() { return K.translate(K.box(10, 10, 30), [10, 10, -5]); }
const kk = (g) => 1 / Math.tan(g / 2) - (PI - g) / 2;   // removed / added cross-section area / r^2 for an interior angle g
run('variable fillet', () => {
  const e = { p0: [40, 0, 20], p1: [40, 30, 20], nA: [1, 0, 0], nB: [0, 0, 1] };
  const r = K.filletVariable(B(), e, 2, 6), exp = 30 * (4 + 12 + 36) / 3 * kk(PI / 2), got = V0 - K.volume(r);
  T('convex 2 -> 6 mm: removed volume', rel(got, exp) < 5e-3, got.toFixed(3) + ' vs ' + exp.toFixed(3) + ' (' + (100 * rel(got, exp)).toFixed(3) + ' %)'); T('valid body', K.validate(r).ok);
  T('result is marked approximate', r.__vfillet && r.__vfillet.approx && r.__vfillet.tol > 0, JSON.stringify(r.__vfillet));
  const c = K.filletVariable(B(), e, 3, 3), ec = 30 * 9 * kk(PI / 2); T('constant radius agrees with the closed form', rel(V0 - K.volume(c), ec) < 5e-3, (V0 - K.volume(c)).toFixed(3) + ' vs ' + ec.toFixed(3));
  const ex = K.roundEdge(B(), { kind: 'line', p0: e.p0, p1: e.p1, nA: e.nA, nB: e.nB }, 'fillet', 3); T('constant radius agrees with the exact fillet', rel(K.volume(c), K.volume(ex)) < 1e-3, K.volume(c) + ' vs ' + K.volume(ex));
  const m = K.filletVariable(B(), e, 2, 2, { rm: 5, tm: 0.5 }), em = 2 * (15 * (4 + 10 + 25) / 3) * kk(PI / 2); T('middle radius 5 at mid edge', rel(V0 - K.volume(m), em) < 5e-3, (V0 - K.volume(m)).toFixed(3) + ' vs ' + em.toFixed(3));
  const Lb = K.fuse(K.box(40, 30, 10), K.box(10, 30, 30)), ce = { p0: [10, 0, 10], p1: [10, 30, 10], nA: [0, 0, 1], nB: [1, 0, 0] }, v1 = K.volume(Lb), cr = K.filletVariable(Lb, ce, 2, 5);
  const ecn = 30 * (4 + 10 + 25) / 3 * kk(PI / 2); T('concave edge adds material', rel(K.volume(cr) - v1, ecn) < 5e-3, (K.volume(cr) - v1).toFixed(3) + ' vs ' + ecn.toFixed(3)); T('concave: valid', K.validate(cr).ok && cr.__vfillet.concave === true);
  const W = K.common(B(), K.transform(K.translate(K.box(200, 200, 200), [-100, -100, -200]), [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]));
  const sl = K.trimPlane(B(), { point: [40, 0, 10], normal: [1, 0, 1] }, 'below'), g = 3 * PI / 4, oe = { p0: [30, 0, 20], p1: [30, 30, 20], nA: [0, 0, 1], nB: [Math.SQRT1_2, 0, Math.SQRT1_2] };
  const ob = K.filletVariable(sl, oe, 2, 4), eo = 30 * (4 + 8 + 16) / 3 * kk(g); T('obtuse (135 deg) edge', rel(K.volume(sl) - K.volume(ob), eo) < 8e-3, (K.volume(sl) - K.volume(ob)).toFixed(3) + ' vs ' + eo.toFixed(3));
  T('parallel faces refused', !!thr(() => K.filletVariable(B(), { p0: [0, 0, 0], p1: [0, 30, 0], nA: [0, 0, 1], nB: [0, 0, -1] }, 2, 3)));
  T('radius too large refused', !!thr(() => K.filletVariable(B(), e, 2, 60)));
  T('bad radius refused', !!thr(() => K.filletVariable(B(), e, 0, 3)));
  const s2 = K.stepExport(r); T('STEP export of the rounded body', /ADVANCED_FACE/.test(s2) || s2.length > 1000, s2.length + ' chars');
});
console.log('\n' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
