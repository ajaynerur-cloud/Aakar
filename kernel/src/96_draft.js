// AakarKernel 1.12 - draft angle and variable-radius fillet.
// DRAFT (exact): a flat face is tilted about the hinge line where it meets the neutral plane. The material between the old and the new plane is removed (angle > 0, the
//   wall narrows along the pull direction) or added (angle < 0). The wedge is clipped by the flat neighbours of the face, so the result is made of booleans of planes only:
//   volumes match closed forms to 1e-9. Limits: the face and all its neighbours must be flat, and the face must not face along the pull direction.
// VARIABLE FILLET: a straight edge between two flat faces, radius changing linearly (optionally through a middle radius). The rolled surface is an oblique circular cone, which
//   the kernel has no exact surface for yet, so the round is a faceted strip whose chord error is bounded by `tol` (default 0.2 % of the largest radius). The flat faces,
//   the tangent lines and the end sections are exact. The result says so: node.__vfillet = { approx: true, tol, segments }.
(function (AK) {
  'use strict';
  const K = AK && AK.kernel; if (!K || K.draft) return;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a); if (!(l > 0)) throw new Error('zero-length direction'); return mul(a, 1 / l); };
  const PI_ = Math.PI, need = (c, m) => { if (!c) throw new Error(m); };
  const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a); return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))); };
  const diag = (h) => { const b = K.bbox(h); return Math.max(1e-9, len(sub(b.max, b.min))); };

  // ------------------------------------------------------------ draft angle
  function planeRef(L, sel) {
    let fl = null;
    if (typeof sel === 'number') fl = L[sel];
    else if (sel && sel.point && sel.normal) { const n = unit(sel.normal); fl = L.find((f) => f.kind === 'plane' && dot(f.n, n) > 1 - 1e-9 && Math.abs(dot(sub(sel.point, f.loops[0][0].p0), n)) < 1e-6); }
    need(fl, 'face not found'); need(fl.kind === 'plane', 'draft needs a flat face');
    const vs = []; fl.loops.forEach((l) => l.forEach((ce) => vs.push(ce.p0))); const c = mul(vs.reduce((a, v) => add(a, v), [0, 0, 0]), 1 / vs.length);
    return { n: fl.n.slice(), o: fl.loops[0][0].p0.slice(), c, verts: vs };
  }
  function draftOne(cur, pl, ang, d, neutral) {
    const L = K.faceLoops(cur), sc = diag(cur);
    // the same plane again (indices changed after the previous face): nearest centre among the flat faces that lie on it
    const cand = L.map((f, i) => ({ f, i })).filter((x) => x.f.kind === 'plane' && dot(x.f.n, pl.n) > 1 - 1e-9 && Math.abs(dot(sub(x.f.loops[0][0].p0, pl.o), pl.n)) < 1e-6 * sc + 1e-9);
    need(cand.length, 'the face is no longer there'); const cen = (f) => { const vs = []; f.loops.forEach((l) => l.forEach((ce) => vs.push(ce.p0))); return mul(vs.reduce((a, v) => add(a, v), [0, 0, 0]), 1 / vs.length); };
    cand.sort((a, b) => len(sub(cen(a.f), pl.c)) - len(sub(cen(b.f), pl.c))); const { f: fl, i } = cand[0];
    const n = pl.n, t0 = cross(n, d); need(len(t0) > 1e-6, 'this face faces along the pull direction and cannot be drafted'); const t = unit(t0);
    // hinge: face plane x neutral plane (neutral = the face corner farthest against the pull direction unless given)
    const vs = []; fl.loops.forEach((l) => l.forEach((ce) => vs.push(ce.p0)));
    let np = neutral; if (!np) { np = vs[0]; vs.forEach((v) => { if (dot(v, d) < dot(np, d)) np = v; }); }
    const c = dot(n, d), no = dot(n, pl.o), dn = dot(d, np), det = 1 - c * c, a = (no - c * dn) / det, b = (dn - c * no) / det, q = add(mul(n, a), mul(d, b));
    const A = Math.abs(ang); let n1 = rot(n, t, A), n2 = rot(n, t, -A); const np1 = (dot(n1, d) > dot(n2, d)) === (ang > 0) ? n1 : n2;    // angle > 0 leans toward the pull direction (narrows), angle < 0 leans away (widens)
    const remove = ang > 0, nA = np1;
    // neighbours (faces sharing an edge) must be flat
    const ids = new Set(); fl.loops.forEach((l) => l.forEach((ce) => ids.add(ce.id))); const nb = [];
    L.forEach((f, j) => { if (j === i) return; if (f.loops.some((l) => l.some((ce) => ids.has(ce.id)))) nb.push(f); });
    nb.forEach((f) => need(f.kind === 'plane', 'draft needs flat neighbour faces (found a ' + f.kind + ')'));
    const HS = K._hs; need(HS, 'kernel features missing');
    let W = remove ? K.common(HS(cur, q, nA, +1), HS(cur, q, n, -1)) : K.common(HS(cur, q, n, +1), HS(cur, q, nA, -1));
    nb.forEach((f) => { W = K.common(W, HS(cur, f.loops[0][0].p0, f.n, -1)); });
    const res = remove ? K.cut(cur, W) : K.fuse(cur, W);
    const v0 = K.volume(cur), v1 = K.volume(res); need(remove ? v1 < v0 - 1e-12 * v0 : v1 > v0 + 1e-12 * v0, 'the draft changed nothing (angle too small, or the face has no extent on the pull side)');
    need(K.validate(res).ok, 'the drafted body failed validation'); const L2 = K.faceLoops(res);
    const split = vs.some((v) => dot(v, d) < dot(np, d) - 1e-7 * sc);    // a neutral plane through the middle of the face leaves its lower part flat: the face splits in two
    need(L2.length === L.length || (split && L2.length === L.length + 1), 'the draft changes the topology (the neighbours of the face are not simple flat sides)');
    need(L2.some((f) => f.kind === 'plane' && dot(f.n, nA) > 1 - 1e-7), 'the drafted face was not found in the result');
    return res;
  }
  /** spec: { faces: [index | {point, normal}], angle (degrees, > 0 narrows along the pull direction), pull: [x, y, z], neutral?: [x, y, z] } */
  K.draft = (h, spec) => {
    need(spec && Array.isArray(spec.faces) && spec.faces.length, 'draft needs { faces, angle, pull }'); need(Math.abs(spec.angle) > 1e-6 && Math.abs(spec.angle) < 45, 'angle must be 0 < |angle| < 45 degrees');
    const d = unit(spec.pull || [0, 0, 1]), L = K.faceLoops(h), refs = spec.faces.map((s) => planeRef(L, s)); let cur = h;
    refs.forEach((r) => { cur = draftOne(cur, r, spec.angle * Math.PI / 180, d, spec.neutral); });
    return cur;
  };

  // ------------------------------------------------------------ variable-radius fillet on a straight edge between two flat faces
  /** spec: { p0, p1, nA, nB (outward normals of the two faces), concave? (detected when omitted) }; radii r0 -> r1, optional middle radius opts.rm at opts.tm (0..1) */
  K.filletVariable = (h, spec, r0, r1, opts) => {
    opts = opts || {}; need(spec && spec.p0 && spec.p1 && spec.nA && spec.nB, 'needs { p0, p1, nA, nB }'); need(r0 > 0 && r1 > 0, 'radii must be positive');
    const P0 = spec.p0, P1 = spec.p1, ed = sub(P1, P0), L = len(ed), dn = mul(ed, 1 / L), nA = unit(spec.nA), nB = unit(spec.nB), dg = diag(h);
    need(Math.abs(dot(nA, nB)) < 1 - 1e-4, 'the faces are parallel'); let concave = spec.concave;
    if (concave === undefined) {
      const M = mul(add(P0, P1), 0.5), dl = 1e-4 * dg; let inA, inB; try { inA = K.contains(h, add(M, mul(sub(nA, nB), dl))); inB = K.contains(h, add(M, mul(sub(nB, nA), dl))); } catch (e) { throw new Error('cannot tell whether the edge is convex'); }
      need(inA === inB, 'the edge is not a plain edge between two faces'); concave = !!inA;
    }
    let tA = unit(cross(nA, dn)), tB = unit(cross(nB, dn));
    if (concave) { if (dot(tA, nB) < 0) tA = mul(tA, -1); if (dot(tB, nA) < 0) tB = mul(tB, -1); } else { if (dot(tA, nB) > 0) tA = mul(tA, -1); if (dot(tB, nA) > 0) tB = mul(tB, -1); }
    const cg = dot(tA, tB), gam = Math.acos(Math.max(-1, Math.min(1, cg))); need(gam > 0.02 && gam < Math.PI - 0.02, 'the faces meet at too sharp or too flat an angle to round');
    const bis = unit(add(tA, tB)), sweep = Math.PI - gam, rmax = Math.max(r0, r1, opts.rm || 0), tol = opts.tol || 0.002 * rmax, m = Math.max(6, Math.ceil(sweep / (2 * Math.acos(Math.max(0, 1 - tol / rmax))))), tm = opts.tm === undefined ? 0.5 : opts.tm;
    const hasMid = opts.rm !== undefined && opts.rm > 0 && tm > 0.02 && tm < 0.98, st = hasMid ? [0, tm, 1] : [0, 1], R = (s) => hasMid ? (s <= tm ? r0 + (opts.rm - r0) * s / tm : opts.rm + (r1 - opts.rm) * (s - tm) / (1 - tm)) : r0 + (r1 - r0) * s;
    const tlMax = rmax / Math.tan(gam / 2), ext = tlMax * 0.6 + rmax;
    function section(s) {
      const P = add(P0, mul(ed, s)), r = R(s), tl = r / Math.tan(gam / 2), cd = r / Math.sin(gam / 2), T1 = add(P, mul(tA, tl)), T2 = add(P, mul(tB, tl)), C = add(P, mul(bis, cd));
      const u1 = mul(sub(T1, C), 1 / r), u2 = mul(sub(T2, C), 1 / r), sg = dot(cross(u1, u2), dn) > 0 ? 1 : -1, arc = [], dl = sweep / m, rho = Math.sqrt(dl / Math.sin(dl));
      for (let j = 0; j <= m; j++) arc.push(add(C, mul(rot(u1, dn, sg * sweep * j / m), r * (j > 0 && j < m ? rho : 1))));     // interior points scaled so that the facets keep the area of the true arc
      arc[0] = T1; arc[m] = T2;     // the end points are the exact tangent points
      const apex = concave ? sub(P, mul(unit(add(nA, nB)), ext)) : add(P, mul(unit(add(nA, nB)), ext));
      return { apex, arc };
    }
    const S = st.map(section), verts = [], idx = (k, j) => k * (m + 2) + j, faces = [];     // per station: apex + arc points (m + 1)
    S.forEach((s) => { verts.push(s.apex); s.arc.forEach((p) => verts.push(p)); });
    const tri = (a, b, c, hint) => { const n0 = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), l = len(n0); if (l < 1e-14) return; let n = mul(n0, 1 / l); if (hint && dot(n, hint) < 0) n = mul(n, -1); faces.push({ loops: [[a, b, c]], n }); };
    // end caps: fans from the apex
    const last = S.length - 1;
    for (let j = 0; j < m; j++) { tri(idx(0, 0), idx(0, 1 + j), idx(0, 2 + j), mul(dn, -1)); tri(idx(last, 0), idx(last, 1 + j), idx(last, 2 + j), dn); }
    // sides: the polygon is apex, arc[0..m] (closed back to the apex); outward = e x dn with the orientation of the polygon
    const poly0 = [S[0].apex].concat(S[0].arc), nw = poly0.reduce((acc, p, i) => add(acc, cross(p, poly0[(i + 1) % poly0.length])), [0, 0, 0]), og = dot(nw, dn) >= 0 ? 1 : -1;
    for (let k = 0; k < last; k++) for (let i = 0; i <= m + 1; i++) {
      const i2 = (i + 1) % (m + 2), a = idx(k, i), b = idx(k, i2), c = idx(k + 1, i2), d = idx(k + 1, i), e = sub(verts[b], verts[a]), hint = mul(cross(e, dn), og);
      tri(a, b, c, hint); tri(a, c, d, hint);
    }
    const tool = K.polyhedron(verts, faces); need(K.volume(tool) > 0, 'could not build the rounding tool');
    const node = concave ? K.fuse(h, tool) : K.cut(h, tool); const v0 = K.volume(h), v1 = K.volume(node);
    need(concave ? v1 > v0 : v1 < v0, 'the rounding changed nothing'); need(K.validate(node).ok, 'the rounded body failed validation');
    const kq = 1 / Math.tan(gam / 2) - (PI_ - gam) / 2; let expV = 0; for (let k = 0; k + 1 < st.length; k++) { const a0 = R(st[k]), b0 = R(st[k + 1]); expV += L * (st[k + 1] - st[k]) * (a0 * a0 + a0 * b0 + b0 * b0) / 3 * kq; }
    need(Math.abs(Math.abs(v1 - v0) - expV) <= 0.03 * expV, 'the round does not fit: the radius is too large for these faces, or other geometry meets the edge ends');
    node.__vfillet = { approx: true, tol, segments: m, concave, stations: st.length, gamma: gam };
    return node;
  };
  K.features = (K.features || []).concat(['draft', 'variable-fillet']);
  K.version = AK.version = '1.12.0';
})(window.AakarKernel);
