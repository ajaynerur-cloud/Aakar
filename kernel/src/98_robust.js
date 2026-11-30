// AakarKernel 1.12 - corner blends, full round, tolerant booleans and mesh / import repair.
//   K.roundCorner(h, {v, to:[p,q,r], normals:[n1,n2,n3]}, r)   exact sphere corner where three constant-radius rounds of mutually perpendicular faces meet
//   K.fullRound(h, {p0, p1, nA, nT, w}, opts)                  exact semicircular round across a wall of thickness w (two parallel faces, one top face)
//   K.tolerant(op, a, b)                                       exact boolean; on failure retry with a micro-shifted tool, then signed-distance-field boolean (flagged approximate)
//   K.heal(meshOrSoup, opts)                                   weld, drop degenerate / duplicate triangles, orient, fill holes, make a body; returns { body, report }
(function (AK) {
  'use strict';
  const K = AK && AK.kernel; if (!K || K.heal) return;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a); if (!(l > 1e-14)) throw new Error('degenerate direction'); return mul(a, 1 / l); };
  const need = (c, m) => { if (!c) throw new Error(m); };
  const diag = (h) => { const b = K.bbox(h); return len(sub(b.max, b.min)); };
  const place = (node, ex, ey, ez, o) => K.transform(node, [ex[0], ey[0], ez[0], ex[1], ey[1], ez[1], ex[2], ey[2], ez[2]], o);

  // ---------------------------------------------------------------- sphere corner
  K.roundCorner = (h, spec, r) => {
    need(r > 0, 'radius must be positive'); need(spec && spec.v && spec.to && spec.to.length === 3 && spec.normals && spec.normals.length === 3, 'corner needs v, three edge end points and three face normals');
    const N = spec.normals.map(unit), v = spec.v;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) need(Math.abs(dot(N[i], N[j])) < 1e-6, 'the three faces at the corner must be mutually perpendicular for a sphere corner');
    const c = sub(v, mul(add(add(N[0], N[1]), N[2]), r)), eps = 0.25 * r, size = r + eps;
    const edgeLen = spec.to.map((p) => len(sub(p, v))); edgeLen.forEach((l) => need(l > r * 1.0001, 'each edge must be longer than the radius'));
    // cube [c, v+eps] minus the ball, in the frame of the face normals (right-handed)
    let ex = N[0], ey = N[1], ez = N[2]; if (dot(cross(ex, ey), ez) < 0) { const t = ey; ey = ez; ez = t; }   // cube is symmetric: swap two axes to keep the frame right-handed
    const cube = place(K.box(size, size, size), ex, ey, ez, c), corner = K.cut(cube, K.translate(K.sphere(r), c));
    let res = K.cut(h, corner);
    for (let i = 0; i < 3; i++) {
      const d = unit(sub(spec.to[i], v)), two = N.filter((n) => Math.abs(dot(n, d)) < 0.5); need(two.length === 2, 'each edge must run along one of the three face normals');   // the two faces the edge lies between
      res = K.cut(res, K.roundCutter({ kind: 'line', p0: add(v, mul(d, r)), p1: spec.to[i], nA: two[0], nB: two[1] }, 'fillet', r));
    }
    need(K.validate(res).ok, 'the corner round failed validation'); need(K.volume(res) < K.volume(h), 'the corner round changed nothing');
    return res;
  };

  // ---------------------------------------------------------------- full round
  K.fullRound = (h, spec, opts) => {
    need(spec && spec.p0 && spec.p1 && spec.nA && spec.nT && spec.w > 0, 'full round needs p0, p1 (top edge of one wall face), nA, nT and the wall thickness w');
    const w = spec.w, d = unit(sub(spec.p1, spec.p0)), L = len(sub(spec.p1, spec.p0)), ex = unit(mul(spec.nA, -1)), ez = unit(spec.nT), e = 0.2 * w;
    need(Math.abs(dot(ex, ez)) < 1e-6 && Math.abs(dot(d, ex)) < 1e-6 && Math.abs(dot(d, ez)) < 1e-6, 'the wall faces, top face and edge must be mutually perpendicular');
    let ey = d; if (dot(cross(ex, ey), ez) < 0) ey = mul(ey, -1);
    const o = sub(spec.p0, mul(ey, e)), Ly = L + 2 * e;      // local frame: x across the wall (from face A), y along the edge, z up; origin on the top edge
    const box = K.translate(K.box(w + 2 * e, Ly, w / 2 + e), [-e, 0, -w / 2]);
    const cyl = K.transform(K.cylinder(w / 2, Ly), K._frame([0, 1, 0]).R, [w / 2, 0, -w / 2]);
    const tool = place(K.cut(box, cyl), ex, ey, ez, o), res = K.cut(h, tool);
    need(K.validate(res).ok, 'the full round failed validation'); need(K.volume(res) < K.volume(h), 'the full round changed nothing');
    return res;
  };

  // ---------------------------------------------------------------- tolerant boolean
  const trial = (op, a, b) => { const r = K[op](a, b); const v = K.volume(r); need(isFinite(v) && K.validate(r).ok, 'invalid result'); return r; };
  K.tolerant = (op, a, b) => {
    need(op === 'cut' || op === 'fuse' || op === 'common', 'op must be cut, fuse or common');
    try { const r = trial(op, a, b); r.__tolerant = { mode: 'exact' }; return r; } catch (e0) {
      const s = 1e-6 * Math.max(diag(a), diag(b)), dirs = [[1, 0.37, 0.21], [-0.29, 1, 0.43], [0.31, -0.47, 1], [-1, -0.23, -0.41]];
      for (const dv of dirs) { try { const r = trial(op, a, K.translate(b, mul(unit(dv), s))); r.__tolerant = { mode: 'shifted', shift: s }; return r; } catch (e1) { /* next */ } }
      need(K.meshops && K.meshops.fieldBoolean, 'exact boolean failed: ' + e0.message);
      const r = K.meshops.fieldBoolean(op, a, b); r.__tolerant = { mode: 'field', note: 'signed-distance-field boolean (approximate, about one grid cell)', exactError: String(e0.message).slice(0, 120) }; return r;
    }
  };

  // ---------------------------------------------------------------- mesh / import repair
  /** input: { V:[[x,y,z]], T:[[a,b,c]] } or { positions, indices } (as K.mesh returns) */
  K.heal = (input, opts) => {
    opts = opts || {};
    let V, T;
    if (input.V) { V = input.V.map((p) => p.slice()); T = input.T.map((t) => t.slice()); } else { const P = input.positions, I = input.indices; V = []; for (let i = 0; i < P.length; i += 3) V.push([P[i], P[i + 1], P[i + 2]]); T = []; for (let i = 0; i < I.length; i += 3) T.push([I[i], I[i + 1], I[i + 2]]); }
    const rep = { inputTriangles: T.length, welded: 0, degenerate: 0, duplicate: 0, flipped: 0, holesFilled: 0, holeTriangles: 0, componentsDropped: 0, nonManifoldEdgesRemoved: 0 };
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; V.forEach((p) => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); } });
    const dg = len(sub(mx, mn)) || 1, tol = (opts.tol || 1e-6) * dg;
    // 1. weld: snap to a grid of the tolerance (neighbour cells checked so points that straddle a cell boundary still join)
    const cell = (p) => p.map((x) => Math.floor(x / tol)), grid = new Map(), map = new Array(V.length), NV = [];
    V.forEach((p, i) => { const c = cell(p); let hit = -1; outer: for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const l = grid.get((c[0] + dx) + ',' + (c[1] + dy) + ',' + (c[2] + dz)); if (l) for (const j of l) if (len(sub(NV[j], p)) <= tol) { hit = j; break outer; } } if (hit < 0) { hit = NV.length; NV.push(p); const k = c.join(','); (grid.get(k) || grid.set(k, []).get(k)).push(hit); } else rep.welded++; map[i] = hit; });
    V = NV; T = T.map((t) => t.map((i) => map[i]));
    // 2. degenerate (repeated vertex or ~zero area) and duplicate triangles
    const seen = new Set(), T2 = [];
    T.forEach((t) => { const [a, b, c] = t; if (a === b || b === c || a === c || len(cross(sub(V[b], V[a]), sub(V[c], V[a]))) < 1e-12 * dg * dg) { rep.degenerate++; return; } const k = [a, b, c].sort((x, y) => x - y).join(','); if (seen.has(k)) { rep.duplicate++; return; } seen.add(k); T2.push(t); });
    T = T2;
    // 3. consistent orientation by flood fill over shared edges (non-manifold edges, shared by more than two triangles, are removed triangle by triangle)
    const ekey = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    for (let guard = 0; guard < 5; guard++) { const cnt = new Map(); T.forEach((t, i) => { for (let q = 0; q < 3; q++) { const k = ekey(t[q], t[(q + 1) % 3]); (cnt.get(k) || cnt.set(k, []).get(k)).push(i); } }); const drop = new Set(); cnt.forEach((l) => { if (l.length > 2) { l.slice(2).forEach((i) => drop.add(i)); } }); if (!drop.size) break; rep.nonManifoldEdgesRemoved += drop.size; T = T.filter((_, i) => !drop.has(i)); }
    const adj = new Map(); T.forEach((t, i) => { for (let q = 0; q < 3; q++) { const k = ekey(t[q], t[(q + 1) % 3]); (adj.get(k) || adj.set(k, []).get(k)).push(i); } });
    const comp = new Array(T.length).fill(-1); let nc = 0;
    for (let s = 0; s < T.length; s++) { if (comp[s] >= 0) continue; comp[s] = nc; const st = [s]; while (st.length) { const i = st.pop(), t = T[i]; for (let q = 0; q < 3; q++) { const a = t[q], b = t[(q + 1) % 3]; for (const j of adj.get(ekey(a, b)) || []) { if (j === i) continue; const u = T[j]; let same = false; for (let r = 0; r < 3; r++) if (u[r] === a && u[(r + 1) % 3] === b) same = true; if (comp[j] < 0) { comp[j] = nc; if (same) { T[j] = [u[0], u[2], u[1]]; rep.flipped++; } st.push(j); } } } } nc++; }
    // 4. keep the largest component (by triangle count) unless asked to keep all
    if (nc > 1 && !opts.keepAll) { const n = new Array(nc).fill(0); comp.forEach((c) => n[c]++); const big = n.indexOf(Math.max(...n)); rep.componentsDropped = nc - 1; T = T.filter((_, i) => comp[i] === big); }
    // 5. fill holes: boundary edges chained into loops, each closed with a fan around its centroid
    const dir = new Map(); T.forEach((t) => { for (let q = 0; q < 3; q++) dir.set(t[q] + '>' + t[(q + 1) % 3], true); });
    const bnd = new Map(); T.forEach((t) => { for (let q = 0; q < 3; q++) { const a = t[q], b = t[(q + 1) % 3]; if (!dir.has(b + '>' + a)) { (bnd.get(a) || bnd.set(a, []).get(a)).push(b); } } });
    const maxHole = opts.maxHoleEdges || 400, used = new Set();
    bnd.forEach((outs, a0) => { outs.forEach((b0) => { const k0 = a0 + '>' + b0; if (used.has(k0)) return; const loop = [a0]; let a = a0, b = b0; used.add(k0); let ok = true; while (b !== a0) { loop.push(b); const nx = (bnd.get(b) || []).find((x) => !used.has(b + '>' + x)); if (nx === undefined || loop.length > maxHole) { ok = false; break; } used.add(b + '>' + nx); a = b; b = nx; } if (!ok || loop.length < 3) return;
      // loop runs along existing half-edges a>b, so the cap must run the other way: b>a
      if (loop.length === 3) { T.push([loop[0], loop[2], loop[1]]); rep.holeTriangles++; } else { let c = [0, 0, 0]; loop.forEach((i) => { c = add(c, V[i]); }); c = mul(c, 1 / loop.length); const ci = V.length; V.push(c); for (let i = 0; i < loop.length; i++) { T.push([loop[(i + 1) % loop.length], loop[i], ci]); rep.holeTriangles++; } }
      rep.holesFilled++; }); });
    // 6. outward orientation: negative volume -> flip all
    let vol = 0; T.forEach(([a, b, c]) => { vol += dot(V[a], cross(V[b], V[c])) / 6; }); if (vol < 0) { T = T.map(([a, b, c]) => [a, c, b]); vol = -vol; rep.flippedAll = true; }
    need(T.length >= 4, 'nothing left to build a solid from'); rep.outputTriangles = T.length; rep.volume = vol;
    const faces = T.map((t) => { const n = cross(sub(V[t[1]], V[t[0]]), sub(V[t[2]], V[t[0]])); return { loops: [t], n: unit(n) }; });
    const body = K.polyhedron(V, faces); rep.closed = K.validate(body).ok; return { body, report: rep };
  };
})(window.AakarKernel);
