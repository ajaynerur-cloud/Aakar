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
run('variable fillet (exact rolling ball)', () => {
  const e = { p0: [40, 0, 20], p1: [40, 30, 20], nA: [1, 0, 0], nB: [0, 0, 1] }, ex1 = (o) => Object.assign({ exactOnly: true }, o || {});
  const kinds = (n) => K.faceLoops(n).reduce((m, f) => { m[f.kind] = (m[f.kind] || 0) + 1; return m; }, {});
  const inside = (n, c, u, d) => K.contains(n, [c[0] + u[0] * d, c[1] + u[1] * d, c[2] + u[2] * d]);
  const r = K.filletVariable(B(), e, 2, 6, ex1()), exp = 30 * (4 + 12 + 36) / 3 * kk(PI / 2), got = V0 - K.volume(r);
  T('convex 2 -> 6 mm: removed volume close to the perpendicular-section estimate', rel(got, exp) < 1e-2, got.toFixed(3) + ' vs ' + exp.toFixed(3) + ' (' + (100 * rel(got, exp)).toFixed(3) + ' %)');
  T('valid body, marked exact', K.validate(r).ok && r.__vfillet.exact === true && !r.__vfillet.approx);
  const kd = kinds(r); T('one true cone face and six flat faces', kd.cone === 1 && kd.plane === 6 && Object.keys(kd).length === 2, JSON.stringify(kd));
  const u = [Math.SQRT1_2, 0, Math.SQRT1_2];   // the rolling ball at mid edge has radius 4 and its centre sits 4 in from both faces
  const c = [36, 15, 16]; T('the rolling ball (radius 4) at mid edge touches the result surface exactly', inside(r, c, u, 3.99) && !inside(r, c, u, 4.01) && inside(r, c, u, 3.5), 'surface point at distance 4 from the ball centre');
  T('far from the edge nothing changed', K.contains(r, [30, 15, 19.9]) && K.contains(r, [10, 15, 19.9]));
  const cst = K.filletVariable(B(), e, 3, 3, ex1()), exr = K.roundEdge(B(), { kind: 'line', p0: e.p0, p1: e.p1, nA: e.nA, nB: e.nB }, 'fillet', 3);
  T('constant radius is a cylinder identical to the exact fillet', kinds(cst).cylinder === 1 && rel(K.volume(cst), K.volume(exr)) < 1e-6, K.volume(cst) + ' vs ' + K.volume(exr));
  const rv = K.filletVariable(B(), e, 6, 2, ex1()); T('reverse direction 6 -> 2 gives the mirror volume', rel(K.volume(rv), K.volume(r)) < 1e-4);
  const v1k = K.filletVariable(B(), { p0: [40, 30, 0], p1: [40, 30, 20], nA: [1, 0, 0], nB: [0, 1, 0] }, 1, 4, ex1()); T('vertical edge, 1 -> 4 mm', K.validate(v1k).ok && kinds(v1k).cone === 1 && rel(V0 - K.volume(v1k), 20 * (1 + 4 + 16) / 3 * kk(PI / 2)) < 1e-2, (V0 - K.volume(v1k)).toFixed(3));
  const m = K.filletVariable(B(), e, 2, 2, ex1({ rm: 5, tm: 0.5 })), em = 2 * (15 * (4 + 10 + 25) / 3) * kk(PI / 2);
  T('middle radius 5 at mid edge: exact (two cones sharing a planar joint)', K.validate(m).ok && m.__vfillet.exact === true && kinds(m).cone === 2 && rel(V0 - K.volume(m), em) < 2e-2, (V0 - K.volume(m)).toFixed(3) + ' vs ' + em.toFixed(3));
  const mc = K.filletVariable(B(), e, 2, 6, ex1({ rm: 3, tm: 0.5 })); T('2 -> 3 -> 6 with the middle radius off the straight line', K.validate(mc).ok && kinds(mc).cone === 2 && V0 - K.volume(mc) > 0, (V0 - K.volume(mc)).toFixed(3));
  const ml = K.filletVariable(B(), e, 2, 6, ex1({ rm: 4, tm: 0.5 })); T('middle radius on the straight line is one and the same cone', rel(V0 - K.volume(ml), V0 - K.volume(r)) < 1e-4);
  const mcy = K.filletVariable(B(), e, 2, 6, ex1({ rm: 2, tm: 0.7 })); T('constant then growing: a cylinder joined to a cone', K.validate(mcy).ok && kinds(mcy).cylinder === 1 && kinds(mcy).cone === 1, JSON.stringify(kinds(mcy)));
  const rcm = K.fuse(K.box(40, 30, 10), K.box(10, 30, 30)), cem = { p0: [10, 0, 10], p1: [10, 30, 10], nA: [0, 0, 1], nB: [1, 0, 0] };
  const cmm = K.filletVariable(rcm, cem, 2, 2, ex1({ rm: 5, tm: 0.5 })); T('concave middle radius adds material (two cones)', K.validate(cmm).ok && kinds(cmm).cone === 2 && rel(K.volume(cmm) - K.volume(rcm), em) < 2e-2, (K.volume(cmm) - K.volume(rcm)).toFixed(3));
  let rg = null; try { K.filletVariable(B(), e, 25, 25); } catch (x) { rg = x; } T('a radius that does not fit is refused and the largest fitting one is reported', !!rg && rg.maxRadius > 15 && rg.maxRadius < 20.01 && /largest/.test(rg.message), rg && rg.message);
  const Lb = K.fuse(K.box(40, 30, 10), K.box(10, 30, 30)), ce = { p0: [10, 0, 10], p1: [10, 30, 10], nA: [0, 0, 1], nB: [1, 0, 0] }, v1 = K.volume(Lb), cr = K.filletVariable(Lb, ce, 2, 5, ex1());
  const ecn = 30 * (4 + 10 + 25) / 3 * kk(PI / 2); T('concave edge adds material (true cone)', rel(K.volume(cr) - v1, ecn) < 1e-2 && kinds(cr).cone === 1 && cr.__vfillet.concave === true && K.validate(cr).ok, (K.volume(cr) - v1).toFixed(3) + ' vs ' + ecn.toFixed(3));
  const cc = K.filletVariable(Lb, ce, 3, 3, ex1()); T('concave constant radius is a cylinder', kinds(cc).cylinder === 1 && K.validate(cc).ok);
  const sl = K.trimPlane(B(), { point: [40, 0, 10], normal: [1, 0, 1] }, 'below'), g = 3 * PI / 4, oe = { p0: [30, 0, 20], p1: [30, 30, 20], nA: [0, 0, 1], nB: [Math.SQRT1_2, 0, Math.SQRT1_2] };
  const ob = K.filletVariable(sl, oe, 2, 4, ex1()), eo = 30 * (4 + 8 + 16) / 3 * kk(g); T('obtuse (135 deg) edge', rel(K.volume(sl) - K.volume(ob), eo) < 1e-2 && kinds(ob).cone === 1 && K.validate(ob).ok, (K.volume(sl) - K.volume(ob)).toFixed(3) + ' vs ' + eo.toFixed(3));
  const pk = K.cut(B(), K.translate(K.box(10, 10, 30), [30, 10, -5])), pe = K.filletVariable(pk, { p0: [40, 0, 20], p1: [40, 10, 20], nA: [1, 0, 0], nB: [0, 0, 1] }, 1, 3, ex1());
  T('edge that stops at a pocket wall', K.validate(pe).ok && kinds(pe).cone === 1, JSON.stringify(kinds(pe)));
  const sl2 = K.trimPlane(B(), { point: [40, 30, 10], normal: [0, 1, 1] }, 'below'), se = K.filletVariable(sl2, { p0: [40, 0, 20], p1: [40, 20, 20], nA: [1, 0, 0], nB: [0, 0, 1] }, 1, 3, ex1()), ese = 20 * (1 + 3 + 9) / 3 * kk(PI / 2);
  T('edge ending at a slanted face is exact (round stops at the edge end)', K.validate(se).ok && se.__vfillet.exact === true && kinds(se).cone === 1 && rel(K.volume(sl2) - K.volume(se), ese) < 1e-2, (K.volume(sl2) - K.volume(se)).toFixed(3) + ' vs ' + ese.toFixed(3));
  T('parallel faces refused', !!thr(() => K.filletVariable(B(), { p0: [0, 0, 0], p1: [0, 30, 0], nA: [0, 0, 1], nB: [0, 0, -1] }, 2, 3)));
  T('radius too large refused', !!thr(() => K.filletVariable(B(), e, 2, 60)));
  T('bad radius refused', !!thr(() => K.filletVariable(B(), e, 0, 3)));
  const s2 = K.stepExport(r); T('STEP export of the rounded body (cone surface)', /CONICAL_SURFACE/.test(s2) && /ADVANCED_FACE/.test(s2), s2.length + ' chars');
});
run('variable fillet (faceted construction kept as the fallback)', () => {
  const e = { p0: [40, 0, 20], p1: [40, 30, 20], nA: [1, 0, 0], nB: [0, 0, 1] };
  const r = K.filletVariableFaceted(B(), e, 2, 6), exp = 30 * (4 + 12 + 36) / 3 * kk(PI / 2), got = V0 - K.volume(r);
  T('faceted 2 -> 6 mm: removed volume', rel(got, exp) < 5e-3, got.toFixed(3) + ' vs ' + exp.toFixed(3)); T('valid and marked approximate', K.validate(r).ok && r.__vfillet.approx && r.__vfillet.tol > 0);
  const m = K.filletVariableFaceted(B(), e, 2, 2, { rm: 5, tm: 0.5 }), em = 2 * (15 * (4 + 10 + 25) / 3) * kk(PI / 2); T('faceted middle radius', rel(V0 - K.volume(m), em) < 5e-3);
});
console.log('\n' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
