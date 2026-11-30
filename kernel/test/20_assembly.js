// AakarKernel 1.12: assemblies - joints, mates, motion study.
require('./_earcut.js')(); require('../dist/aakar-kernel.js');
const K = globalThis.AakarKernel.kernel, PI = Math.PI;
let p = 0, f = 0; const T = (n, ok, d) => { ok ? p++ : f++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (d ? '  ' + d : '')); };
const run = (n, fn) => { try { fn(); } catch (e) { T(n, false, 'threw: ' + e.message); } };
const thr = (fn) => { try { fn(); return false; } catch (e) { return e.message; } };
const near = (a, b, t) => Math.abs(a - b) < (t || 1e-9), nv = (a, b, t) => a.every((x, i) => near(x, b[i], t));
const ctr = (h) => { const b = K.bbox(h); return [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2); };
run('revolute', () => {
  const bar = K.translate(K.box(40, 10, 10), [0, -5, -5]), j = { type: 'revolute', o: [0, 0, 0], axis: [0, 0, 1], min: -90, max: 180 };
  const m = K.moveBody(bar, j, 90); T('bar rotated 90 deg about z: centre (20,0)->(0,20)', nv(ctr(m), [0, 20, 0], 1e-9), JSON.stringify(ctr(m)));
  T('volume preserved', near(K.volume(m), 4000, 1e-6));
  const off = K.moveBody(bar, { type: 'revolute', o: [20, 0, 0], axis: [0, 0, 1] }, 180); T('rotation about an offset pivot', nv(ctr(off), [20, 0, 0], 1e-9), JSON.stringify(ctr(off)));
  T('limit enforced', /above the limit/.test(thr(() => K.moveBody(bar, j, 200)) || ''));
});
run('slider / cylindrical / planar / ball / fixed', () => {
  const c = K.box(10, 10, 10);
  T('slider moves 25 along axis', nv(ctr(K.moveBody(c, { type: 'slider', axis: [1, 0, 0] }, 25)), [30, 5, 5]));
  const cy = K.moveBody(c, { type: 'cylindrical', o: [5, 5, 0], axis: [0, 0, 1] }, [90, 7]); T('cylindrical: spin about own axis plus slide', nv(ctr(cy), [5, 5, 12]));
  const pl = K.moveBody(c, { type: 'planar', axis: [0, 0, 1], x: [1, 0, 0] }, [3, 4, 0]); T('planar: in-plane offset', nv(ctr(pl), [8, 9, 5]));
  const b = K.moveBody(c, { type: 'ball', o: [5, 5, 5], axis: [0, 0, 1] }, [30, 40, 50]); T('ball about centre keeps the centre', nv(ctr(b), [5, 5, 5], 1e-6) && near(K.volume(b), 1000, 1e-6));
  T('fixed does nothing', nv(ctr(K.moveBody(c, { type: 'fixed' }, 0)), [5, 5, 5]));
  T('dof table', K.jointDof('revolute') === 1 && K.jointDof('cylindrical') === 2 && K.jointDof('ball') === 3 && K.jointDof('fixed') === 0);
  T('unknown type refused', !!thr(() => K.jointTransform({ type: 'hinge' }, 0)));
});
run('mate (alignFrames)', () => {
  const a = K.box(10, 10, 10), m = K.alignFrames({ o: [5, 5, 10], z: [0, 0, 1] }, { o: [30, 0, 0], z: [0, 0, 1] }, { opposed: true });   // top face of a onto a face pointing up at (30,0,0): faces touch
  const moved = K.transform(a, m.R, m.t); T('connector lands on target', nv([m.R[0] * 5 + m.R[1] * 5 + m.R[2] * 10 + m.t[0], m.R[3] * 5 + m.R[4] * 5 + m.R[5] * 10 + m.t[1], m.R[6] * 5 + m.R[7] * 5 + m.R[8] * 10 + m.t[2]], [30, 0, 0], 1e-9));
  T('opposed mate: body sits on the target face (z 0..10), touching it', near(K.bbox(moved).min[2], 0, 1e-9) && near(K.bbox(moved).max[2], 10, 1e-9), JSON.stringify(K.bbox(moved)));
  T('volume preserved', near(K.volume(moved), 1000, 1e-6));
});
run('mate with gap and spin', () => {
  const a = { o: [5, 5, 10], z: [0, 0, 1] }, b = { o: [30, 0, 0], z: [0, 0, 1] }, bx = K.box(10, 10, 10);
  const g = K.mate(a, b, { gap: 2 }), mg = K.transform(bx, g.R, g.t); T('gap of 2 along the target normal', near(K.bbox(mg).min[2], 2, 1e-9) && near(K.bbox(mg).max[2], 12, 1e-9), JSON.stringify(K.bbox(mg)));
  const sp = K.mate(a, b, { angle: 90 }), ms = K.transform(bx, sp.R, sp.t), c = ctr(ms); T('spin keeps the connector on the target axis', near(c[0], 30, 1e-6) && near(c[1], 0, 1e-6), JSON.stringify(c));
  T('spin preserves volume', near(K.volume(ms), 1000, 1e-6));
  const side = K.mate({ o: [10, 5, 5], z: [1, 0, 0] }, { o: [0, 0, 0], z: [0, 0, 1] }, {}), mside = K.transform(bx, side.R, side.t); T('side face onto a floor: body rests on it (z 0..10)', near(K.bbox(mside).min[2], 0, 1e-9) && near(K.bbox(mside).max[2], 10, 1e-9), JSON.stringify(K.bbox(mside)));
});
run('motion study', () => {
  const wall = K.translate(K.box(5, 40, 20), [30, -20, -10]), arm = K.translate(K.box(25, 6, 6), [0, -3, -3]), j = { type: 'revolute', o: [0, 0, 0], axis: [0, 0, 1], min: -90, max: 90 };
  const s = K.motionStudy(arm, [wall], j, { steps: 18 });
  T('free at 0 deg (arm ends at x=25, wall at 30)', s.find((x) => x.q === 0) && !s.find((x) => x.q === 0).collides);
  T('short arm clears the wall over the whole -90..90 swing', s.firstContact === null && s.every((x) => !x.collides));
  const s2 = K.motionStudy(K.translate(K.box(32, 6, 6), [0, -3, -3]), [wall], j, { steps: 18 });
  T('long arm hits the wall at 0 deg', s2.firstContact !== null && s2.find((x) => x.q === 0).collides, 'first contact q=' + s2.firstContact);
});
console.log(p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
