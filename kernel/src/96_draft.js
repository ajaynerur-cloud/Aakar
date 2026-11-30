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
  K.filletVariableFaceted = (h, spec, r0, r1, opts) => {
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

  // ------------------------------------------------------------ EXACT variable fillet (rolling ball)
  // A ball of linearly changing radius rolling between two planes along a straight edge has its centre on a straight line, so the envelope is a RIGHT circular cone
  // (a cylinder when the radius is constant) - an exact kernel surface. The tool is built like the constant-radius round: the corner is cut flat along the two tangent lines
  // (a plane, exact), then the cap between that plane and the cone is added back (convex), or the flat fill is made and the cap is taken out of it (concave). The tool is
  // extended past the edge ends and trimmed by the body itself, so edges that end at slanted faces work. A middle radius gives two cones.
  // circumferential facets of the rolling-ball cone: only a small arc of it is used, so it is tessellated finely (several counts are tried: the boolean can be unlucky with one)
  const filletVariableExact = (h, spec, r0, r1, opts, SEGS, clip) => {
    opts = opts || {}; need(spec && spec.p0 && spec.p1 && spec.nA && spec.nB, 'needs { p0, p1, nA, nB }'); need(r0 > 0 && r1 > 0, 'radii must be positive');
    const P0 = spec.p0, P1 = spec.p1, ed = sub(P1, P0), L = len(ed), dn = mul(ed, 1 / L), nA = unit(spec.nA), nB = unit(spec.nB), dg = diag(h), HS = K._hs; need(HS, 'kernel features missing');
    need(Math.abs(dot(nA, nB)) < 1 - 1e-4, 'the faces are parallel'); let concave = spec.concave;
    if (concave === undefined) {
      const M = mul(add(P0, P1), 0.5), dl = 1e-4 * dg; let inA, inB; try { inA = K.contains(h, add(M, mul(sub(nA, nB), dl))); inB = K.contains(h, add(M, mul(sub(nB, nA), dl))); } catch (e) { throw new Error('cannot tell whether the edge is convex'); }
      need(inA === inB, 'the edge is not a plain edge between two faces'); concave = !!inA;
    }
    let tA = unit(cross(nA, dn)), tB = unit(cross(nB, dn));
    if (concave) { if (dot(tA, nB) < 0) tA = mul(tA, -1); if (dot(tB, nA) < 0) tB = mul(tB, -1); } else { if (dot(tA, nB) > 0) tA = mul(tA, -1); if (dot(tB, nA) > 0) tB = mul(tB, -1); }
    const gam = Math.acos(Math.max(-1, Math.min(1, dot(tA, tB)))); need(gam > 0.02 && gam < Math.PI - 0.02, 'the faces meet at too sharp or too flat an angle to round');
    const bis = unit(add(tA, tB)), sh = Math.sin(gam / 2), th = Math.tan(gam / 2), tm = opts.tm === undefined ? 0.5 : opts.tm;
    const hasMid = opts.rm !== undefined && opts.rm > 0 && tm > 0.02 && tm < 0.98, kn = hasMid ? [0, tm, 1] : [0, 1], rad = hasMid ? [r0, opts.rm, r1] : [r0, r1], np = kn.length - 1, rmax = Math.max.apply(null, rad), rmin = Math.min.apply(null, rad);
    const slope = (k) => (rad[k + 1] - rad[k]) / (kn[k + 1] - kn[k]);
    const Rk = (k, s) => rad[k] + slope(k) * (s - kn[k]);              // radius on piece k (extrapolated outside it)
    const Pt = (s) => add(P0, mul(ed, s)), cen = (k, s) => add(Pt(s), mul(bis, Rk(k, s) / sh)), T1 = (k, s) => add(Pt(s), mul(tA, Rk(k, s) / th)), T2 = (k, s) => add(Pt(s), mul(tB, Rk(k, s) / th));
    // extension of the tool past the edge ends (in s units), keeping the radius positive
    let mS = 0.5 * rmax / L; const s0 = slope(0), s1 = slope(np - 1); if (s0 > 1e-12) mS = Math.min(mS, 0.5 * rad[0] / s0); if (s1 < -1e-12) mS = Math.min(mS, 0.5 * rad[np] / -s1);
    const slo = -mS, shi = 1 + mS, ext = (rmax / th) * 0.6 + rmax, ue = unit(add(nA, nB));
    // ---- flat corner tool (convex: pushed outwards past the edge; concave: pushed into the material), stations at the radius knots
    const st = [slo].concat(kn.slice(1, -1), [shi]), sgn = concave ? -1 : 1, verts = [], faces = [], pk = (i) => (i === 0 ? 0 : Math.min(i, np) - 1 >= 0 ? Math.min(i - 1, np - 1) : 0);
    const stationPts = st.map((s, i) => { const k = i === 0 ? 0 : (i === st.length - 1 ? np - 1 : i - 1); return [add(Pt(s), mul(ue, sgn * ext)), T1(k, s), T2(k, s)]; });
    // interior stations need the two pieces' points to agree (continuous radius): use the left piece for both, they are equal there
    stationPts.forEach((q) => q.forEach((p) => verts.push(p)));
    const tri = (a, b, c, hint) => { const n0 = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), l = len(n0); if (l < 1e-14) return; let n = mul(n0, 1 / l); if (hint && dot(n, hint) < 0) n = mul(n, -1); faces.push({ loops: [[a, b, c]], n }); };
    const lastS = st.length - 1, nw = stationPts[0].reduce((acc, p, i) => add(acc, cross(p, stationPts[0][(i + 1) % 3])), [0, 0, 0]), og = dot(nw, dn) >= 0 ? 1 : -1;
    tri(0, 1, 2, mul(dn, -1)); tri(3 * lastS, 3 * lastS + 1, 3 * lastS + 2, dn);
    for (let k = 0; k < lastS; k++) for (let i = 0; i < 3; i++) { const i2 = (i + 1) % 3, a = 3 * k + i, b = 3 * k + i2, c = 3 * (k + 1) + i2, d = 3 * (k + 1) + i, hint = mul(cross(sub(verts[b], verts[a]), dn), og); tri(a, b, c, hint); tri(a, c, d, hint); }
    const Tri0 = K.polyhedron(verts, faces); need(K.volume(Tri0) > 0, 'could not build the flat corner tool');
    // ---- end planes (concave rounds need them; found from the faces at the edge ends)
    let endHS = null;
    if (concave) {
      const FL = K.faceLoops(h), pick = (P) => {
        const c = FL.filter((f) => f.kind === 'plane' && f.loops.some((l) => l.some((ce) => len(sub(ce.p0, P)) < 1e-6 * dg + 1e-9)) && !(Math.abs(dot(f.n, nA)) > 1 - 1e-6 || Math.abs(dot(f.n, nB)) > 1 - 1e-6));
        need(c.length === 1, 'a concave round needs exactly one flat end face at each end of the edge'); return c[0]; };
      const e0 = pick(P0), e1 = pick(P1); endHS = (node) => K.common(K.common(node, HS(h, e0.loops[0][0].p0, e0.n, -1)), HS(h, e1.loops[0][0].p0, e1.n, -1));
    }
    // ---- cap pieces: cone (or cylinder) section on the edge side of the chord plane
    // two neighbouring cones are both tangent to the ball at their common knot: they meet along a planar conic in the plane through the two tangent points
    // whose normal bisects the two centre-line directions, so the joint is cut there (not square to the edge) and the surfaces fit without a gap
    const cdir = (k) => unit(add(ed, mul(bis, slope(k) / sh)));
    const knotPlane = (j) => ({ q: T1(j, kn[j]), n: unit(add(cdir(j - 1), cdir(j))) });
    const caps = [];
    for (let k = 0; k < np; k++) {
      const sa = k === 0 ? slo : kn[k], sb = k === np - 1 ? shi : kn[k + 1], rho = slope(k);
      let body;
      if (Math.abs(rho) * L < 1e-9 * rmax) {
        const R = rad[k], len0 = (sb - sa) * L + 2 * R; body = K.transform(K.cylinder(R, len0, SEGS), frameOf(dn), sub(cen(k, sa), mul(dn, R)));
      } else {
        const dcds = add(ed, mul(bis, rho / sh)), nd = len(dcds), sAlpha = Math.abs(rho) / nd, a = mul(unit(dcds), Math.sign(rho)), sApex = kn[k] - rad[k] / rho, Ap = Pt(sApex);
        const tAlpha = sAlpha / Math.sqrt(1 - sAlpha * sAlpha), fT = Math.sign(rho), sinTau = Math.sqrt(Math.max(0, 1 - dot(a, dn) ** 2)), farT = (fT > 0 ? sb : sa) * L, farS = fT > 0 ? sb : sa, lFar = Math.abs(farS - sApex) * nd; need(lFar > 0, 'the radius reaches zero inside the edge');
        let del = rmax, ok = false; for (let it = 0; it < 40; it++) { const lc = lFar + del, rc = lc * tAlpha, cc = add(Ap, mul(a, lc)); if (fT * (dot(sub(cc, P0), dn) - farT) - rc * sinTau >= 0.5 * rmax) { ok = true; break; } del *= 1.6; if (del > 60 * dg) break; }
        need(ok, 'the radius changes too fast along this edge'); const H = lFar + del, rb = H * tAlpha; body = K.transform(K.cone(rb, 0, H, SEGS), frameOf(mul(a, -1)), add(Ap, mul(a, H)));
      }
      // chord plane through the tangent lines of this piece, normal towards the edge
      const q0 = T1(k, sa), q1 = T2(k, sa), q2 = T1(k, sb); let nc = unit(cross(sub(q1, q0), sub(q2, q0))); if (dot(nc, sub(Pt(0.5 * (sa + sb)), q0)) < 0) nc = mul(nc, -1);
      let cap = K.common(body, HS(h, q0, nc, +1));
      if (k > 0) { const kp = knotPlane(k); cap = K.common(cap, HS(h, kp.q, kp.n, +1)); } if (k < np - 1) { const kp = knotPlane(k + 1); cap = K.common(cap, HS(h, kp.q, kp.n, -1)); }
      caps.push(cap);
    }
    let seg = caps[0]; for (let k = 1; k < caps.length; k++) seg = K.fuse(seg, caps[k]);
    const F0 = K.faceLoops(h).length; let node, Tri0u = Tri0;
    if (clip) { const ce = (opts.clipEps === undefined ? 1e-4 : opts.clipEps) * dg, slab = (x) => K.common(K.common(x, HS(h, sub(P0, mul(dn, ce)), dn, +1)), HS(h, add(P1, mul(dn, ce)), dn, -1)); Tri0u = slab(Tri0); seg = slab(seg); }   // edge ends at a slanted/other face: the round stops at the edge's own end planes
    if (!concave) node = K.fuse(K.cut(h, Tri0u), K.common(seg, h)); else node = K.cut(K.fuse(h, endHS(Tri0u)), seg);
    node = healSlivers(node); const v0 = K.volume(h), v1 = K.volume(node); need(concave ? v1 > v0 : v1 < v0, 'the rounding changed nothing'); need(K.validate(node).ok, 'the rounded body failed validation');
    const F1 = K.faceLoops(node); {
      let okTopo = F1.length === F0 + np;
      if (!okTopo && clip && F1.length <= F0 + np + 2) {   // end walls are legitimate where the edge stops at a slanted face: then trust the volume instead of the face count
        let est = 0; for (let k = 0; k < np; k++) est += (rad[k] * rad[k] + rad[k] * rad[k + 1] + rad[k + 1] * rad[k + 1]) / 3 * (kn[k + 1] - kn[k]);
        est *= L * (1 / Math.tan(gam / 2) - (Math.PI - gam) / 2); okTopo = Math.abs(Math.abs(v1 - v0) - est) <= 0.02 * est;
      }
      need(okTopo, 'the round changes more than the edge (the edge ends inside another face, or the radius is too large for the faces)');
    }
    const rk = F1.filter((f) => f.kind === 'cone' || f.kind === 'cylinder').length; need(rk >= np, 'the rolled surface was not created');
    node.__vfillet = { exact: true, approx: false, pieces: np, concave, surface: Math.abs(slope(0)) * L < 1e-9 * rmax ? 'cylinder' : 'cone' };
    return node;
  };
  /** Exact rolling-ball round (cone / cylinder surface). A middle radius joins two cones, whose tessellated joint curves do not weld in the boolean step;
   *  if that (or anything else) fails, the faceted construction is used and the node says so (__vfillet.approx = true, with the reason). */
  K.filletVariable = (h, spec, r0, r1, opts) => {
    let e0 = null;
    for (const [sg, cl] of [[160, false], [144, false], [176, false], [128, false], [112, false], [0, false], [160, true], [144, true], [176, true], [128, true]]) { try { return filletVariableExact(h, spec, r0, r1, opts, sg, cl); } catch (e) { if (!e0) e0 = e; if (/parallel|positive|needs \{|too sharp|too flat|kernel features|changes too fast|reaches zero|not a plain edge|convex/i.test(String(e.message))) break; } }
    { const e = e0;
      if (opts && opts.exactOnly) throw e;
      let n; try { n = K.filletVariableFaceted(h, spec, r0, r1, opts); } catch (e2) { throw e; }
      n.__vfillet = Object.assign({}, n.__vfillet, { exact: false, approx: true, reason: String(e.message || e) }); return n;
    }
  };
  // A rolled surface that is tangent to a flat face leaves a zero-width strip face (coincident long edges, two vanishing end edges) after the booleans.
  // Remove it: weld its end vertices and let the two faces it separated share one edge.
  function healSlivers(node) {
    const T = AK._t, ev = T.evaluate(node, T.RES_EXACT), body = ev.body, eps = 1e-7 * diag(node), hit = new Set((ev.soup || []).map((t) => t.tag));
    const bad = body.faces.filter((f) => !hit.has(f) && f.loops.every((l) => l.length === 4));
    if (!bad.length) return node;
    let faces = body.faces.slice(), did = false;
    for (const f of bad) {
      const parts = f.loops.map((ces) => { const sh = ces.filter((c) => len(sub(c.edge.v0.p, c.edge.v1.p)) < eps), lg = ces.filter((c) => !sh.includes(c)); return { sh, lg }; });
      if (!parts.every((q) => q.sh.length === 2 && q.lg.length === 2 && q.lg[0].edge !== q.lg[1].edge)) continue;
      const rep = new Map(), shortE = new Set(), keepOf = new Map();
      parts.forEach((q) => { q.sh.forEach((c) => { shortE.add(c.edge); if (c.edge.v1 !== c.edge.v0) rep.set(c.edge.v1, c.edge.v0); }); keepOf.set(q.lg[1].edge, q.lg[0].edge); });
      faces = faces.filter((g) => g !== f);
      faces.forEach((g) => g.loops.forEach((l) => l.forEach((c) => { const e = c.edge; if (rep.has(e.v0)) e.v0 = rep.get(e.v0); if (rep.has(e.v1)) e.v1 = rep.get(e.v1); })));
      faces.forEach((g) => { g.loops = g.loops.map((l) => l.filter((c) => !shortE.has(c.edge)).map((c) => { const keep = keepOf.get(c.edge); return !keep ? c : { edge: keep, fwd: (c.fwd ? c.edge.v0 : c.edge.v1) === keep.v0 }; })); });
      did = true;
    }
    if (!did) return node;
    const nb = new AK.Body(faces), out = new T.Node('brep', { body: nb }); out.soupFixed = ev.soup;
    return out;
  }
  function frameOf(w) { return K._frame(w).R; }
  K.features = (K.features || []).concat(['draft', 'variable-fillet', 'variable-fillet-exact']);
  K.version = AK.version = '1.12.0';
})(window.AakarKernel);
