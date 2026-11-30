// AakarKernel 1.12 - assemblies: joints (fixed, revolute, slider, cylindrical, planar, ball), connector alignment and motion study.
//   K.jointTransform(joint, q)        -> { R (row-major 3x3), t }  rigid motion of the moving body for joint value(s) q
//   K.alignFrames(from, to)           -> { R, t } rigid motion that carries connector frame `from` onto `to` ({o, z, x})
//   K.moveBody(h, joint, q)           -> body moved by the joint at q (limits enforced)
//   K.motionStudy(moving, fixed[], joint, {from,to,steps}) -> [{q, collides, volume}] ; stops reporting first contact
// Joint: { type, o:[x,y,z] origin, axis:[x,y,z] (unit), x:[..] optional reference, min, max (limits, deg for angles / mm for travel) }.
(function (AK) {
  'use strict';
  const K = AK && AK.kernel; if (!K || K.jointTransform) return;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); if (!(l > 1e-14)) throw new Error('zero-length axis'); return mul(a, 1 / l); };
  const ap = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
  const mm = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], D2R = Math.PI / 180;
  const rot = (ax, a) => { const k = unit(ax), c = Math.cos(a), s = Math.sin(a), C = 1 - c, x = k[0], y = k[1], z = k[2];
    return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C]; };
  const about = (R, o) => ({ R, t: sub(o, ap(R, o)) });                     // rotation R about the point o
  const frameOf = (f) => { const z = unit(f.z || [0, 0, 1]); let x = f.x ? sub(f.x, mul(z, dot(f.x, z))) : (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]); x = unit(f.x ? x : sub(x, mul(z, dot(x, z)))); const y = cross(z, x); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
  const tr = (R) => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  const TYPES = { fixed: 0, revolute: 1, slider: 1, cylindrical: 2, planar: 3, ball: 3 };

  K.jointTypes = Object.keys(TYPES);
  K.jointDof = (type) => { if (!(type in TYPES)) throw new Error('unknown joint type ' + type); return TYPES[type]; };
  K.jointTransform = (j, q) => {
    const type = j.type, o = j.o || [0, 0, 0], q0 = Array.isArray(q) ? q : [q || 0], z = unit(j.axis || [0, 0, 1]);
    if (!(type in TYPES)) throw new Error('unknown joint type ' + type);
    const lim = (v, a, b, what) => { if (a != null && v < a - 1e-9) throw new Error(what + ' ' + v + ' is below the limit ' + a); if (b != null && v > b + 1e-9) throw new Error(what + ' ' + v + ' is above the limit ' + b); return v; };
    if (type === 'fixed') return { R: I3.slice(), t: [0, 0, 0] };
    if (type === 'revolute') return about(rot(z, lim(q0[0], j.min, j.max, 'angle') * D2R), o);
    if (type === 'slider') return { R: I3.slice(), t: mul(z, lim(q0[0], j.min, j.max, 'travel')) };
    if (type === 'cylindrical') { const r = about(rot(z, lim(q0[0], j.min, j.max, 'angle') * D2R), o); return { R: r.R, t: add(r.t, mul(z, q0[1] || 0)) }; }
    const F = frameOf({ z, x: j.x });
    if (type === 'planar') { const dx = q0[0] || 0, dy = q0[1] || 0, a = (q0[2] || 0) * D2R, r = about(rot(z, a), o); const ex = [F[0], F[3], F[6]], ey = [F[1], F[4], F[7]]; return { R: r.R, t: add(r.t, add(mul(ex, dx), mul(ey, dy))) }; }
    // ball: rotations about the frame x, y, z (degrees), applied in that order
    const ex = [F[0], F[3], F[6]], ey = [F[1], F[4], F[7]];
    return about(mm(rot(z, (q0[2] || 0) * D2R), mm(rot(ey, (q0[1] || 0) * D2R), rot(ex, (q0[0] || 0) * D2R))), o);
  };
  /** rigid motion taking connector `a` (origin, z axis, optional x) onto connector `b`, with the axes opposed when opts.opposed (face-to-face mate) */
  K.alignFrames = (a, b, opts) => {
    const Fa = frameOf(a), zb = unit(b.z), zt = opts && opts.opposed ? mul(zb, -1) : zb;
    const Fb = frameOf({ z: zt, x: b.x ? (opts && opts.opposed ? b.x : b.x) : null });
    const R = mm(Fb, tr(Fa)); return { R, t: sub(b.o, ap(R, a.o)) };
  };
  /** mate = alignFrames plus a gap along the target normal (opts.gap, mm; positive opens a gap) and a spin about the target axis (opts.angle, deg) */
  K.mate = (a, b, opts) => {
    opts = opts || {}; const m = K.alignFrames(a, b, { opposed: opts.opposed !== false }), zb = unit(b.z); let R = m.R, t = m.t;
    if (opts.angle) { const r = about(rot(zb, opts.angle * D2R), b.o); t = add(ap(r.R, t), r.t); R = mm(r.R, R); }
    if (opts.gap) t = add(t, mul(zb, opts.gap)); return { R, t };
  };

  // ---------------------------------------------------------------- closed kinematic loops
  // Chain ground -> link1 -> ... -> linkN with one joint per link, all joints described in the home pose (product of exponentials: the motion of link i is J1*J2*...*Ji).
  // A loop is closed by markers: points of the last link (home coordinates) that must land on fixed target points of the ground.
  const compose = (A, B) => ({ R: mm(A.R, B.R), t: add(ap(A.R, B.t), A.t) });
  const chainPose = (joints, q) => { let T = { R: I3.slice(), t: [0, 0, 0] }; const poses = []; for (let i = 0; i < joints.length; i++) { const dof = TYPES[joints[i].type], qi = dof === 1 ? q[i0(joints, i)] : joints[i].type === 'fixed' ? 0 : q.slice(i0(joints, i), i0(joints, i) + dof); T = compose(T, K.jointTransform(Object.assign({}, joints[i], { min: null, max: null }), qi)); poses.push(T); } return poses; };
  const i0 = (joints, i) => { let n = 0; for (let k = 0; k < i; k++) n += TYPES[joints[k].type]; return n; };
  const solveLin = (A, b, n) => { const M = A.map((r, i) => r.concat([b[i]])); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[n] / r[i]); };
  /** joints: [{type,o,axis,min,max}], loop: { markers:[[x,y,z],..] (last link, home), targets:[[x,y,z],..] }, q0: start values, opts: { fixed: {index: value} (driven joint values), tol, maxIter }
   *  returns { q, poses, residual, converged, iterations, limits } */
  K.solveLoop = (joints, loop, q0, opts) => {
    opts = opts || {}; const nq = joints.reduce((n, j) => n + TYPES[j.type], 0), q = (q0 || new Array(nq).fill(0)).slice(); const fixed = opts.fixed || {}; Object.keys(fixed).forEach((k) => { q[+k] = fixed[k]; });
    const free = []; for (let i = 0; i < nq; i++) if (!(i in fixed)) free.push(i); need0(free.length > 0, 'every joint value is fixed: nothing to solve');
    const res = (qq) => { const last = chainPose(joints, qq).pop(), r = []; loop.markers.forEach((m, k) => { const w = add(ap(last.R, m), last.t); for (let a = 0; a < 3; a++) r.push(w[a] - loop.targets[k][a]); }); return r; };
    const nr = (r) => Math.sqrt(r.reduce((s, x) => s + x * x, 0)), tol = opts.tol || 1e-9, maxIter = opts.maxIter || 200; let lam = 1e-3, r = res(q), it = 0;
    for (; it < maxIter && nr(r) > tol; it++) {
      const J = r.map(() => new Array(free.length).fill(0)); free.forEach((fi, c) => { const h = 1e-6, qq = q.slice(); qq[fi] += h; const r2 = res(qq); for (let k = 0; k < r.length; k++) J[k][c] = (r2[k] - r[k]) / h; });
      const n = free.length, JtJ = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0))), Jtr = Array.from({ length: n }, (_, a) => -J.reduce((s, row, k) => s + row[a] * r[k], 0));
      let ok = false; for (let tr = 0; tr < 12 && !ok; tr++) { const A = JtJ.map((row, i) => row.map((v, j) => v + (i === j ? lam * (1 + v) : 0))), d = solveLin(A, Jtr, n); if (!d) { lam *= 10; continue; }
        const qq = q.slice(); free.forEach((fi, c) => { qq[fi] += d[c]; }); const r2 = res(qq); if (nr(r2) < nr(r)) { for (let c = 0; c < n; c++) q[free[c]] = qq[free[c]]; r = r2; lam = Math.max(1e-12, lam / 5); ok = true; } else lam *= 5; }
      if (!ok) break;
    }
    const limits = []; let k = 0; joints.forEach((j, i) => { const dof = TYPES[j.type]; if (dof === 1 || j.type === 'cylindrical') { const v = q[k]; if ((j.min != null && v < j.min - 1e-6) || (j.max != null && v > j.max + 1e-6)) limits.push({ joint: i, value: v }); } k += dof; });
    return { q, poses: chainPose(joints, q), residual: nr(r), converged: nr(r) <= Math.max(tol, 1e-7), iterations: it, limits };
  };
  const need0 = (c, m) => { if (!c) throw new Error(m); };
  /** sweep a driven joint through a range and solve the rest of the loop at every step (each step starts from the previous solution) */
  K.driveLoop = (joints, loop, drive, o) => { o = o || {}; const steps = Math.max(1, o.steps || 24), out = []; let q = o.q0; for (let i = 0; i <= steps; i++) { const v = o.from + (o.to - o.from) * i / steps, r = K.solveLoop(joints, loop, q, { fixed: { [drive]: v } }); q = r.q; out.push({ driven: v, q: r.q, converged: r.converged, residual: r.residual, poses: r.poses, limits: r.limits }); } return out; };
  K.moveBody = (h, j, q) => { const m = K.jointTransform(j, q); return K.transform(h, m.R, m.t); };
  K.motionStudy = (moving, fixed, j, o) => {
    o = o || {}; const steps = Math.max(1, o.steps || 24), a = o.from != null ? o.from : (j.min != null ? j.min : 0), b = o.to != null ? o.to : (j.max != null ? j.max : 360), out = []; let first = null;
    for (let i = 0; i <= steps; i++) {
      const q = a + (b - a) * i / steps, m = K.moveBody(moving, j, q); let vol = 0;
      for (const f of fixed) { try { vol += K.interference(m, f).volume; } catch (e) { /* treat as no overlap */ } }
      const hit = vol > (o.tol || 1e-6); out.push({ q, collides: hit, volume: vol }); if (hit && first == null) first = q;
    }
    out.firstContact = first; return out;
  };
})(window.AakarKernel);
