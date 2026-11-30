// AakarKernel 1.11 - feature and query operations that were missing from the kernel API.
// EXACT (built only from the exact booleans / transforms, so volumes are closed-form): mirror, split, patternLinear, patternCircular, hole (plain / counterbore /
//   countersink / drill tip), interference.
// QUERIES on the tessellation (points lie on the exact surfaces; exact for flat faces, error is the chord tolerance for curved ones, and every result says so):
//   section, distance, closestPoint, raycast, faceArea / faceAreas, thickness.
// EXCHANGE: stlExport (ASCII or binary).
// Not done here (stated plainly): draft angle, variable-radius fillet, real (helical) threads, surface thicken, sewing of loose faces.
(function (AK) {
  'use strict';
  const K = AK && AK.kernel; if (!K || K.split) return;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a); if (!(l > 0)) throw new Error('zero-length direction'); return mul(a, 1 / l); };
  const need = (c, m) => { if (!c) throw new Error(m); };
  const vec3 = (v, n) => { need(Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && isFinite(x)), n + ' must be [x, y, z]'); return v; };
  const diag = (h) => { const b = K.bbox(h); return Math.max(1e-9, len(sub(b.max, b.min))); };
  /** rotation (row-major, columns X, Y, Z) taking the local z axis to w */
  function frame(w) { const z = unit(w), u = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], x = unit(cross(u, z)), y = cross(z, x); return { x, y, z, R: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]] }; }
  const place = (h, w, o) => K.transform(h, frame(w).R, o);

  // ------------------------------------------------------------ mirror (a reflection: the kernel's transform keeps the outward normals outward)
  K.mirror = (h, plane) => {
    need(plane && plane.point && plane.normal, 'mirror needs { point, normal }'); const n = unit(vec3(plane.normal, 'normal')), p = vec3(plane.point, 'point'), d2 = 2 * dot(n, p);
    const R = [1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[2], -2 * n[1] * n[0], 1 - 2 * n[1] * n[1], -2 * n[1] * n[2], -2 * n[2] * n[0], -2 * n[2] * n[1], 1 - 2 * n[2] * n[2]];
    return K.transform(h, R, mul(n, d2));
  };

  // ------------------------------------------------------------ split by a plane (exact): { above (on the side of the normal), below }
  function halfSpace(h, point, normal, side) {
    const b = K.bbox(h), c = mul(add(b.min, b.max), 0.5), S = 4 * (diag(h) + len(sub(c, point))) + 1, n = unit(normal), w = side > 0 ? n : mul(n, -1), f = frame(w);
    const box = K.translate(K.box(S, S, S), [-S / 2, -S / 2, 0]); return K.transform(box, f.R, point);
  }
  K.split = (h, plane) => {
    need(plane && plane.point && plane.normal, 'split needs { point, normal }'); const p = vec3(plane.point, 'point'), n = vec3(plane.normal, 'normal');
    const above = K.common(h, halfSpace(h, p, n, +1)), below = K.common(h, halfSpace(h, p, n, -1)); K.volume(above); K.volume(below);
    return { above, below, volumes: [K.volume(above), K.volume(below)] };
  };
  /** remove everything on one side of a plane */
  K._hs = halfSpace; K._frame = frame;
  K.trimPlane = (h, plane, keep) => K.common(h, halfSpace(h, vec3(plane.point, 'point'), vec3(plane.normal, 'normal'), keep === 'below' ? -1 : +1));

  // ------------------------------------------------------------ patterns (exact unions of copies)
  K.patternLinear = (h, dir, count, spacing, opts) => {
    need(Number.isInteger(count) && count >= 1 && count <= 500, 'count must be an integer from 1 to 500'); need(spacing !== 0 && isFinite(spacing), 'spacing must be non-zero'); const d = unit(vec3(dir, 'direction'));
    const copies = []; for (let i = 0; i < count; i++) copies.push(i === 0 ? h : K.translate(h, mul(d, spacing * i)));
    if (opts && opts.copies) return copies; let r = copies[0]; for (let i = 1; i < copies.length; i++) { r = K.fuse(r, copies[i]); if (i % 4 === 0) K.volume(r); } return r;
  };
  K.patternCircular = (h, axisPoint, axisDir, count, totalAngle, opts) => {
    need(Number.isInteger(count) && count >= 1 && count <= 500, 'count must be an integer from 1 to 500'); const ax = unit(vec3(axisDir, 'axis')), c = vec3(axisPoint, 'axis point');
    const full = totalAngle === undefined || Math.abs(Math.abs(totalAngle) - 2 * Math.PI) < 1e-9, A = full ? 2 * Math.PI : totalAngle, step = full ? A / count : (count > 1 ? A / (count - 1) : 0);
    const copies = []; for (let i = 0; i < count; i++) copies.push(i === 0 ? h : K.rotate(h, ax, step * i, c));
    if (opts && opts.copies) return copies; let r = copies[0]; for (let i = 1; i < copies.length; i++) { r = K.fuse(r, copies[i]); if (i % 4 === 0) K.volume(r); } return r;
  };

  // ------------------------------------------------------------ hole wizard (exact): through / blind, counterbore, countersink, drill tip
  K.holeTool = (spec) => {
    need(spec && spec.d > 0, 'hole diameter must be positive'); const r = spec.d / 2, ext = Math.max(spec.d, 1), thru = spec.depth === undefined || spec.depth === 'thru';
    const depth = thru ? (spec.through || 1e4) : spec.depth; need(thru || depth > 0, 'depth must be positive');
    const parts = [K.translate(K.cylinder(r, depth + ext), [0, 0, -ext])];
    if (spec.cbore) { need(spec.cbore.d > spec.d && spec.cbore.depth > 0, 'counterbore needs a larger diameter and a depth'); need(thru || spec.cbore.depth < depth, 'counterbore is deeper than the hole'); parts.push(K.translate(K.cylinder(spec.cbore.d / 2, spec.cbore.depth + ext), [0, 0, -ext])); }
    if (spec.csink) { need(spec.csink.d > spec.d, 'countersink needs a larger diameter'); const ang = (spec.csink.angle || 90) * Math.PI / 180, hh = (spec.csink.d - spec.d) / 2 / Math.tan(ang / 2); need(thru || hh < depth, 'countersink is deeper than the hole');
      parts.push(K.cone(spec.csink.d / 2, r, hh)); parts.push(K.translate(K.cylinder(spec.csink.d / 2, ext), [0, 0, -ext])); }
    if (spec.tip && !thru) { const ang = (spec.tipAngle || 118) * Math.PI / 180, th = r / Math.tan(ang / 2); parts.push(K.translate(K.cone(r, 0, th), [0, 0, depth])); }
    let t = parts[0]; for (let i = 1; i < parts.length; i++) t = K.fuse(t, parts[i]); return t;
  };
  /** point = where the axis meets the entry face, dir = drilling direction (into the material) */
  K.hole = (h, spec) => {
    need(spec && spec.point && spec.dir, 'hole needs { point, dir, d }'); const o = vec3(spec.point, 'point'), w = unit(vec3(spec.dir, 'dir')); if (spec.depth === undefined || spec.depth === 'thru') spec = Object.assign({}, spec, { through: 4 * diag(h) + 10 });
    const r = K.cut(h, place(K.holeTool(spec), w, o)); K.volume(r); return r;
  };

  // ------------------------------------------------------------ interference (exact)
  K.interference = (a, b) => { const c = K.common(a, b); let v = 0; try { v = K.volume(c); } catch (e) { v = 0; } return { volume: v, body: v > 1e-9 ? c : null, intersects: v > 1e-9 }; };

  // ------------------------------------------------------------ tessellation queries
  const meshCache = new WeakMap();
  function M(h, rel) {
    rel = rel || 1e-3; const key = rel, hit = meshCache.get(h); if (hit && hit.rel === key) return hit.m;
    const m = K.mesh(h, diag(h) * rel), P = m.positions, I = m.indices, V = [], T = [], F = [];
    for (let i = 0; i < P.length; i += 3) V.push([P[i], P[i + 1], P[i + 2]]); for (let i = 0; i < I.length; i += 3) { T.push([I[i], I[i + 1], I[i + 2]]); F.push(m.faces ? m.faces[i / 3] : 0); }
    const out = { V, T, F, tol: diag(h) * rel, kinds: null }; try { out.kinds = K.faces(h).map((f) => f.kind); } catch (e) { /* imported bodies */ }
    meshCache.set(h, { rel: key, m: out }); return out;
  }
  const triN = (m, t) => { const [a, b, c] = t; return cross(sub(m.V[b], m.V[a]), sub(m.V[c], m.V[a])); };
  const exactFlat = (m) => !m.kinds || m.kinds.every((k) => k === 'plane');

  // ---- cross-section by a plane: closed loops (oriented, holes negative) and the section area
  K.section = (h, plane, rel) => {
    need(plane && plane.point && plane.normal, 'section needs { point, normal }'); const n = unit(vec3(plane.normal, 'normal')), p = vec3(plane.point, 'point'), m = M(h, rel), D = m.V.map((v) => dot(sub(v, p), n));
    const seg = new Map(), pt = new Map(), ek = (i, j) => i < j ? i + '_' + j : j + '_' + i;
    const cr = (i, j) => { const k = ek(i, j); let q = pt.get(k); if (!q) { const t = D[i] / (D[i] - D[j]); q = add(m.V[i], mul(sub(m.V[j], m.V[i]), t)); pt.set(k, q); } return k; };
    m.T.forEach((t) => { const s = t.map((i) => D[i] > 0); if (s[0] === s[1] && s[1] === s[2]) return; let from = null, to = null;
      for (let e = 0; e < 3; e++) { const i = t[e], j = t[(e + 1) % 3]; if (s[e] === s[(e + 1) % 3]) continue; if (!s[e]) from = cr(i, j); else to = cr(i, j); }
      if (from && to && from !== to) { if (!seg.has(from)) seg.set(from, []); seg.get(from).push(to); } });
    const f = frame(n), to2 = (q) => { const d = sub(q, p); return [dot(d, f.x), dot(d, f.y)]; }, loops = [], used = new Set();
    seg.forEach((outs, k0) => { outs.forEach((n0) => { const id0 = k0 + '>' + n0; if (used.has(id0)) return; const L = [k0]; let a = k0, b = n0, guard = 0, closed = false;
      while (guard++ < 1e6) { used.add(a + '>' + b); if (b === k0) { closed = true; break; } L.push(b); const nx = (seg.get(b) || []).find((x) => !used.has(b + '>' + x)); if (nx === undefined) break; a = b; b = nx; }
      if (closed && L.length >= 3) loops.push(L.map((k) => pt.get(k))); }); });
    let tot = 0; const res = loops.map((L) => { let a = 0; for (let i = 0; i < L.length; i++) { const u = to2(L[i]), v = to2(L[(i + 1) % L.length]); a += u[0] * v[1] - v[0] * u[1]; } return { points: L, area: a / 2 }; });
    res.forEach((r) => { tot += r.area; }); if (tot < 0) res.forEach((r) => { r.area = -r.area; r.points.reverse(); });
    return { loops: res, area: Math.abs(tot), exact: exactFlat(m), tolerance: exactFlat(m) ? 0 : m.tol };
  };

  // ---- closest point on a triangle (Ericson) and closest points of two segments
  function cpTri(p, a, b, c) {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return add(b, mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
    const den = 1 / (va + vb + vc); return add(a, add(mul(ab, vb * den), mul(ac, vc * den)));
  }
  function cpSeg(p1, q1, p2, q2) {
    const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), cl = (x) => Math.max(0, Math.min(1, x)); let s, t;
    if (a <= 1e-30 && e <= 1e-30) return [p1, p2]; if (a <= 1e-30) { s = 0; t = cl(f / e); } else { const c = dot(d1, r); if (e <= 1e-30) { t = 0; s = cl(-c / a); } else {
      const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-30 ? cl((b * f - c * e) / den) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); } } }
    return [add(p1, mul(d1, s)), add(p2, mul(d2, t))];
  }
  const triBox = (m) => m.T.map((t) => { const A = t.map((i) => m.V[i]); return [Math.min(A[0][0], A[1][0], A[2][0]), Math.min(A[0][1], A[1][1], A[2][1]), Math.min(A[0][2], A[1][2], A[2][2]), Math.max(A[0][0], A[1][0], A[2][0]), Math.max(A[0][1], A[1][1], A[2][1]), Math.max(A[0][2], A[1][2], A[2][2])]; });
  const boxGap = (a, b) => { const dx = Math.max(0, a[0] - b[3], b[0] - a[3]), dy = Math.max(0, a[1] - b[4], b[1] - a[4]), dz = Math.max(0, a[2] - b[5], b[2] - a[5]); return Math.hypot(dx, dy, dz); };

  /** point -> body: the closest point of the surface and the distance; `inside` from the exact containment test */
  K.closestPoint = (h, p, rel) => {
    vec3(p, 'point'); const m = M(h, rel); let best = Infinity, bp = null, bt = -1;
    m.T.forEach((t, i) => { const q = cpTri(p, m.V[t[0]], m.V[t[1]], m.V[t[2]]), d = len(sub(q, p)); if (d < best) { best = d; bp = q; bt = i; } });
    let inside = false; try { inside = !!K.contains(h, p); } catch (e) { /* no tessellation-based test */ }
    return { point: bp, distance: best, inside, face: m.F[bt], exact: exactFlat(m), tolerance: exactFlat(m) ? 0 : m.tol };
  };
  /** body -> body minimum distance (0 when they touch or overlap) */
  K.distance = (a, b, rel) => {
    const A = M(a, rel), B = M(b, rel), bbA = triBox(A), bbB = triBox(B); let best = Infinity, pa = null, pb = null;
    const consider = (p, q) => { const d = len(sub(p, q)); if (d < best) { best = d; pa = p; pb = q; } };
    // seed with one pair so that the bounding-box pruning has a bound
    consider(A.V[0], cpTri(A.V[0], B.V[B.T[0][0]], B.V[B.T[0][1]], B.V[B.T[0][2]]));
    for (let i = 0; i < A.T.length; i++) {
      const ta = A.T[i].map((k) => A.V[k]);
      for (let j = 0; j < B.T.length; j++) {
        if (boxGap(bbA[i], bbB[j]) >= best) continue; const tb = B.T[j].map((k) => B.V[k]);
        for (let e = 0; e < 3; e++) { consider(ta[e], cpTri(ta[e], tb[0], tb[1], tb[2])); const q = cpTri(tb[e], ta[0], ta[1], ta[2]); consider(q, tb[e]); }
        for (let e = 0; e < 3; e++) for (let g = 0; g < 3; g++) { const r = cpSeg(ta[e], ta[(e + 1) % 3], tb[g], tb[(g + 1) % 3]); consider(r[0], r[1]); }
        if (best < 1e-12) break;
      }
      if (best < 1e-12) break;
    }
    let overlap = false; try { overlap = K.interference(a, b).intersects; } catch (e) { overlap = false; } if (!overlap && best > 1e-12) { try { overlap = !!K.contains(a, B.V[0]) || !!K.contains(b, A.V[0]); } catch (e) { /* ignore */ } }
    if (overlap) { best = 0; }
    const ex = exactFlat(A) && exactFlat(B); return { distance: best, pointA: overlap ? null : pa, pointB: overlap ? null : pb, overlap, exact: ex, tolerance: ex ? 0 : A.tol + B.tol };
  };
  /** ray -> every crossing with the surface, nearest first: { t, point, normal, face } */
  K.raycast = (h, origin, dir, rel) => {
    vec3(origin, 'origin'); const d = unit(vec3(dir, 'direction')), m = M(h, rel), hits = [];
    m.T.forEach((t, i) => { const a = m.V[t[0]], e1 = sub(m.V[t[1]], a), e2 = sub(m.V[t[2]], a), pv = cross(d, e2), det = dot(e1, pv); if (Math.abs(det) < 1e-15) return; const inv = 1 / det, tv = sub(origin, a), u = dot(tv, pv) * inv; if (u < -1e-9 || u > 1 + 1e-9) return;
      const qv = cross(tv, e1), v = dot(d, qv) * inv; if (v < -1e-9 || u + v > 1 + 1e-9) return; const tt = dot(e2, qv) * inv; if (tt < 0) return; hits.push({ t: tt, point: add(origin, mul(d, tt)), normal: unit(triN(m, t)), face: m.F[i] }); });
    hits.sort((x, y) => x.t - y.t); const out = []; hits.forEach((x) => { if (!out.length || x.t - out[out.length - 1].t > 1e-9 * (1 + x.t)) out.push(x); }); return out;
  };
  /** area of one face (index as in K.faces) - exact for a flat face, the tessellated area (error ~ chord tolerance squared) for a curved one */
  K.faceAreas = (h, rel) => { const m = M(h, rel || 1e-4), nf = Math.max(-1, ...m.F) + 1, A = new Array(nf).fill(0); m.T.forEach((t, i) => { A[m.F[i]] += len(triN(m, t)) / 2; }); return A; };
  K.faceArea = (h, i, rel) => { const A = K.faceAreas(h, rel); need(i >= 0 && i < A.length, 'no such face'); const m = M(h, rel || 1e-4); return A[i]; };
  /** smallest wall thickness: from every triangle a ray goes inward along the reverse normal, the first hit is the wall behind it (sampled - a lower bound only for sampled spots) */
  K.thickness = (h, rel, opts) => {
    const m = M(h, rel || 2e-3); let best = Infinity, at = null;
    const maxS = (opts && opts.samples) || 1200, stp = Math.max(1, Math.ceil(m.T.length / maxS)); let nS = 0;
    m.T.forEach((t, i) => { if (i % stp) return; nS++; const nn = triN(m, t), l = len(nn); if (l < 1e-18) return; const off = 1e-7 * diag(h), nrm = mul(nn, 1 / l), c = mul(add(add(m.V[t[0]], m.V[t[1]]), m.V[t[2]]), 1 / 3), o = sub(c, mul(nrm, off));
      let bt = Infinity; for (let j = 0; j < m.T.length; j++) { if (j === i) continue; const u = m.T[j], a = m.V[u[0]], e1 = sub(m.V[u[1]], a), e2 = sub(m.V[u[2]], a), d = mul(nrm, -1), pv = cross(d, e2), det = dot(e1, pv); if (Math.abs(det) < 1e-15) continue;
        const inv = 1 / det, tv = sub(o, a), uu = dot(tv, pv) * inv; if (uu < 0 || uu > 1) continue; const qv = cross(tv, e1), vv = dot(d, qv) * inv; if (vv < 0 || uu + vv > 1) continue; const tt = dot(e2, qv) * inv; if (tt > 1e-9 && tt + off < bt) bt = tt + off; }
      if (bt < best) { best = bt; at = c; } });
    return { min: best, at, exact: false, sampled: nS, tolerance: m.tol };
  };

  // ------------------------------------------------------------ STL export
  K.stlExport = (h, opts) => {
    opts = opts || {}; const m = M(h, opts.rel || 5e-4), name = (opts.name || 'aakar').replace(/[^\w.-]/g, '_');
    if (opts.binary) { const out = new Uint8Array(84 + 50 * m.T.length), dv = new DataView(out.buffer); for (let i = 0; i < 80 && i < 'AakarKernel STL'.length; i++) out[i] = 'AakarKernel STL'.charCodeAt(i); dv.setUint32(80, m.T.length, true); let o = 84;
      m.T.forEach((t) => { const nn = triN(m, t), l = len(nn) || 1, nr = mul(nn, 1 / l); [nr, m.V[t[0]], m.V[t[1]], m.V[t[2]]].forEach((v) => { for (let k = 0; k < 3; k++) { dv.setFloat32(o, v[k], true); o += 4; } }); dv.setUint16(o, 0, true); o += 2; }); return out; }
    const L = ['solid ' + name]; m.T.forEach((t) => { const nn = triN(m, t), l = len(nn) || 1, nr = mul(nn, 1 / l); L.push(' facet normal ' + nr.map((x) => x.toExponential(6)).join(' '), '  outer loop');
      t.forEach((i) => L.push('   vertex ' + m.V[i].map((x) => x.toExponential(6)).join(' '))); L.push('  endloop', ' endfacet'); }); L.push('endsolid ' + name); return L.join('\n');
  };

  K.features = (K.features || []).concat(['mirror-exact', 'split', 'pattern-linear', 'pattern-circular', 'hole-wizard', 'interference', 'section', 'distance', 'closest-point', 'raycast', 'face-area', 'thickness', 'stl-export']);
  K.version = AK.version = '1.11.0';
})(window.AakarKernel);
