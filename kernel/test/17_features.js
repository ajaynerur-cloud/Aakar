// AakarKernel 1.11 features: mirror, split, patterns, hole wizard, interference (exact) + section, distance, closestPoint, raycast, faceArea, thickness, STL (tessellation queries).
require('./_earcut.js')(); require('../dist/aakar-kernel.js');
const K = globalThis.AakarKernel.kernel, PI = Math.PI;
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b)); let p = 0, f = 0;
const T = (n, ok, d) => { ok ? p++ : f++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (d ? '  ' + d : '')); };
const run = (n, fn) => { try { fn(); } catch (e) { T(n, false, 'threw: ' + e.message); } };
const box = (w, d, h) => K.box(w, d, h), tr = K.translate;

run('mirror', () => {
  const L = K.cut(box(20, 10, 6), tr(box(8, 12, 8), [12, -1, -1])), M = K.mirror(L, { point: [0, 0, 0], normal: [1, 0, 0] }), a = K.massProps(L), b = K.massProps(M);
  T('mirror: volume kept', rel(b.volume, a.volume) < 1e-12, a.volume + ' ' + b.volume); T('mirror: centroid reflected', Math.abs(b.centroid[0] + a.centroid[0]) < 1e-9 && Math.abs(b.centroid[1] - a.centroid[1]) < 1e-9);
  T('mirror: valid body', K.validate(M).ok); const S = K.mirror(L, { point: [3, 4, 5], normal: [1, 1, 1] }); T('mirror: slanted plane keeps volume', rel(K.volume(S), a.volume) < 1e-9);
  const back = K.mirror(M, { point: [0, 0, 0], normal: [1, 0, 0] }); T('mirror twice = original', Math.abs(K.massProps(back).centroid[0] - a.centroid[0]) < 1e-9);
});
run('split', () => {
  const B = box(40, 30, 20), r = K.split(B, { point: [0, 0, 7], normal: [0, 0, 1] });
  T('split z=7: above', rel(r.volumes[0], 40 * 30 * 13) < 1e-9, r.volumes[0]); T('split z=7: below', rel(r.volumes[1], 40 * 30 * 7) < 1e-9, r.volumes[1]);
  const s = K.split(B, { point: [20, 15, 10], normal: [1, 1, 0] }); T('split slanted through centre: halves equal and sum', rel(s.volumes[0], s.volumes[1]) < 1e-9 && rel(s.volumes[0] + s.volumes[1], 24000) < 1e-9, s.volumes.join(' '));
  const C = K.cylinder(8, 20), c = K.split(C, { point: [0, 0, 5], normal: [0, 0, 1] }); T('split cylinder', rel(c.volumes[1], PI * 64 * 5) < 1e-9 && rel(c.volumes[0], PI * 64 * 15) < 1e-9, c.volumes.join(' '));
  T('split: both parts valid', K.validate(r.above).ok && K.validate(r.below).ok);
  const t = K.trimPlane(B, { point: [0, 0, 7], normal: [0, 0, 1] }, 'below'); T('trimPlane keeps below', rel(K.volume(t), 8400) < 1e-9);
});
run('patterns', () => {
  const b = box(10, 10, 5), sep = K.patternLinear(b, [1, 0, 0], 4, 15); T('linear x4 separated', rel(K.volume(sep), 2000) < 1e-9, K.volume(sep));
  const ov = K.patternLinear(b, [1, 0, 0], 3, 6); T('linear x3 overlapping (union width 22)', rel(K.volume(ov), 22 * 10 * 5) < 1e-9, K.volume(ov)); T('linear: valid', K.validate(ov).ok);
  T('linear: copies option', K.patternLinear(b, [0, 1, 0], 3, 12, { copies: true }).length === 3);
  const cyl = tr(K.cylinder(2, 6), [10, 0, 0]), cp = K.patternCircular(cyl, [0, 0, 0], [0, 0, 1], 6); T('circular x6 full turn', rel(K.volume(cp), 6 * PI * 4 * 6) < 1e-9, K.volume(cp));
  const arc = K.patternCircular(cyl, [0, 0, 0], [0, 0, 1], 3, PI / 2); T('circular x3 over 90 degrees', rel(K.volume(arc), 3 * PI * 4 * 6) < 1e-9);
  T('pattern: bad count rejected', (() => { try { K.patternLinear(b, [1, 0, 0], 0, 5); return false; } catch (e) { return true; } })());
});
run('hole', () => {
  const B = box(40, 30, 20), V0 = 24000, r = 3;
  const thru = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6 }); T('through hole', rel(K.volume(thru), V0 - PI * r * r * 20) < 1e-9, K.volume(thru));
  const blind = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, depth: 8 }); T('blind hole', rel(K.volume(blind), V0 - PI * r * r * 8) < 1e-9);
  const cb = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, cbore: { d: 10, depth: 4 } }); T('counterbore through', rel(K.volume(cb), V0 - PI * 25 * 4 - PI * 9 * 16) < 1e-9, K.volume(cb));
  const cs = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, csink: { d: 12, angle: 90 } }); const hh = 3, frus = PI * hh / 3 * (36 + 18 + 9);
  T('countersink 90deg through', rel(K.volume(cs), V0 - frus - PI * 9 * (20 - hh)) < 1e-9, K.volume(cs));
  const tip = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, depth: 10, tip: true }), th = 3 / Math.tan(59 * PI / 180); T('blind hole with 118 deg tip', rel(K.volume(tip), V0 - PI * 9 * 10 - PI * 9 * th / 3) < 1e-9, K.volume(tip));
  const side = K.hole(B, { point: [0, 15, 10], dir: [1, 0, 0], d: 6 }); T('hole from a side face', rel(K.volume(side), V0 - PI * 9 * 40) < 1e-9);
  const sl = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, depth: 8 }); T('hole valid', K.validate(sl).ok);
  T('countersink deeper than hole rejected', (() => { try { K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6, depth: 1, csink: { d: 20 } }); return false; } catch (e) { return true; } })());
});
run('interference', () => {
  const a = box(10, 10, 10), b = tr(box(10, 10, 10), [6, 7, 8]), r = K.interference(a, b); T('interference of two boxes', rel(r.volume, 4 * 3 * 2) < 1e-9 && r.intersects, r.volume);
  const c = K.interference(a, tr(box(5, 5, 5), [30, 0, 0])); T('no interference when apart', !c.intersects && c.volume === 0);
  const R = 5, rr = 4, d = 6, lens = PI * (R + rr - d) ** 2 * (d * d + 2 * d * rr - 3 * rr * rr + 2 * d * R + 6 * rr * R - 3 * R * R) / (12 * d), s = K.interference(K.sphere(R), tr(K.sphere(rr), [d, 0, 0]));
  T('sphere-sphere lens volume', rel(s.volume, lens) < 1e-6, s.volume + ' vs ' + lens);
});
run('section', () => {
  const B = box(40, 30, 20), s = K.section(B, { point: [0, 0, 5], normal: [0, 0, 1] }); T('box section area', rel(s.area, 1200) < 1e-9 && s.loops.length === 1 && s.exact, s.area);
  const H = K.hole(B, { point: [20, 15, 20], dir: [0, 0, -1], d: 6 }), h = K.section(H, { point: [0, 0, 5], normal: [0, 0, 1] }); T('section with hole: two loops, area = rect - circle', h.loops.length === 2 && rel(h.area, 1200 - PI * 9) < 2e-3, h.area + ' loops ' + h.loops.length);
  T('hole loop is negative', h.loops.some((l) => l.area < 0));
  const C = K.cylinder(8, 20), c = K.section(C, { point: [0, 0, 10], normal: [0, 0, 1] }, 2e-4); T('cylinder section area', rel(c.area, PI * 64) < 1e-3 && !c.exact, c.area + ' tol ' + c.tolerance);
  const d = K.section(B, { point: [20, 15, 10], normal: [1, 1, 0] }); T('slanted section area = 30*sqrt2*... (box 40x30x20)', d.area > 0 && d.loops.length === 1, d.area);
  T('plane outside the body: no loops', K.section(B, { point: [0, 0, 99], normal: [0, 0, 1] }).loops.length === 0);
});
run('distance / closest point / ray', () => {
  const a = box(10, 10, 10), b = tr(box(10, 10, 10), [15, 0, 0]); T('distance box-box face gap', Math.abs(K.distance(a, b).distance - 5) < 1e-9, K.distance(a, b).distance);
  const e = tr(box(10, 10, 10), [15, 15, 0]), de = K.distance(a, e).distance; T('distance box-box edge to edge', Math.abs(de - Math.hypot(5, 5)) < 1e-9, de);
  const o = tr(box(10, 10, 10), [5, 5, 5]); const dd = K.distance(a, o); T('overlapping bodies: distance 0', dd.distance === 0 && dd.overlap);
  const s1 = K.sphere(3), s2 = tr(K.sphere(4), [20, 0, 0]), ds = K.distance(s1, s2); T('sphere-sphere (curved: within chord tolerance)', ds.distance >= 13 - 1e-9 && ds.distance - 13 <= ds.tolerance && !ds.exact, ds.distance + ' tol ' + ds.tolerance);
  const cpt = K.closestPoint(a, [14, 5, 5]); T('closest point outside', Math.abs(cpt.distance - 4) < 1e-9 && !cpt.inside && Math.abs(cpt.point[0] - 10) < 1e-9, JSON.stringify(cpt.point));
  const ci = K.closestPoint(a, [5, 5, 8]); T('closest point inside', ci.inside && Math.abs(ci.distance - 2) < 1e-9);
  const hits = K.raycast(a, [-5, 5, 5], [1, 0, 0]); T('ray through a box: two hits at 5 and 15', hits.length === 2 && Math.abs(hits[0].t - 5) < 1e-9 && Math.abs(hits[1].t - 15) < 1e-9 && Math.abs(hits[0].normal[0] + 1) < 1e-9, hits.map((h) => h.t).join(','));
  T('ray that misses', K.raycast(a, [-5, 50, 5], [1, 0, 0]).length === 0);
  const cy = K.cylinder(5, 10), ch = K.raycast(cy, [-10, 0, 5], [1, 0, 0]); T('ray through a cylinder (within chord tolerance)', ch.length === 2 && Math.abs(ch[1].t - ch[0].t - 10) < 0.05, ch.map((h) => h.t.toFixed(4)).join(','));
});
run('face area / thickness', () => {
  const B = box(40, 30, 20), A = K.faceAreas(B); T('box face areas (exact)', A.length === 6 && rel(A.reduce((x, y) => x + y, 0), K.area(B)) < 1e-12 && [1200, 800, 600].every((v) => A.filter((x) => Math.abs(x - v) < 1e-9).length === 2), A.join(','));
  const C = K.cylinder(8, 20), ca = K.faceAreas(C); T('cylinder lateral area', ca.some((x) => rel(x, 2 * PI * 8 * 20) < 1e-3) && ca.some((x) => rel(x, PI * 64) < 1e-3), ca.join(','));
  T('faceArea(i) agrees', rel(K.faceArea(B, 0), A[0]) < 1e-12);
  const P = box(40, 30, 2), t = K.thickness(P); T('plate thickness', Math.abs(t.min - 2) < 1e-6, t.min);
  const S = K.shell(box(40, 30, 20), [], 2), ts = K.thickness(S); T('shelled box wall about 2', Math.abs(ts.min - 2) < 0.05, ts.min);
});
run('stl', () => {
  const B = K.cut(box(20, 20, 10), tr(K.cylinder(4, 20), [10, 10, -5])), vol = K.volume(B), txt = K.stlExport(B), bin = K.stlExport(B, { binary: true });
  const facets = (txt.match(/facet normal/g) || []).length; T('ascii stl structure', txt.startsWith('solid ') && txt.trimEnd().split('\n').pop().startsWith('endsolid') && facets > 100, facets + ' facets');
  const dv = new DataView(bin.buffer), n = dv.getUint32(80, true); T('binary stl size', bin.length === 84 + 50 * n && n === facets, n);
  let v = 0, o = 84; for (let i = 0; i < n; i++) { o += 12; const t = []; for (let k = 0; k < 3; k++) { t.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)]); o += 12; } o += 2;
    v += (t[0][0] * (t[1][1] * t[2][2] - t[1][2] * t[2][1]) - t[0][1] * (t[1][0] * t[2][2] - t[1][2] * t[2][0]) + t[0][2] * (t[1][0] * t[2][1] - t[1][1] * t[2][0])) / 6; }
  T('stl volume matches the body', rel(v, vol) < 2e-3, v + ' vs ' + vol);
});
console.log('\n' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
