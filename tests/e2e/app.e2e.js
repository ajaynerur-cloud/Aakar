// End-to-end regression tests of the Aakar app in a real browser.   npm i playwright && npx playwright install chromium && node tests/e2e/app.e2e.js
// AAKAR_HTML=/path/to/index.html overrides the default ../../app/index.html
const path = require('path'); const { chromium } = require('playwright'); const { boot } = require('./lib.js');
const FILE = process.env.AAKAR_HTML || path.join(__dirname, '..', '..', 'app', 'index.html');
let pass = 0, fail = 0; const T = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (d ? '  ' + d : '')); };
const fresh = async () => { const r = await boot(chromium, FILE); await r.p.setViewportSize({ width: 1440, height: 900 }); await r.p.waitForTimeout(2500); return r; };
(async () => {
  // 1. nested rectangles: the ring is its own region and Pull gives exactly ring x depth
  { const { b, p, errs } = await fresh();
    await p.evaluate(() => { PRISM.st.doc.features.length = 0; PRISM.regenerate(); const K = CAD.sketch, d = K.newSketch(); let n = 0; const pt = (x, y) => { const id = 'p' + (n++); d.pts.push({ id, x, y }); return id; };
      const rect = (x0, y0, x1, y1) => { const a = pt(x0, y0), b2 = pt(x1, y0), c = pt(x1, y1), e = pt(x0, y1); d.ents.push({ id: 'l' + n + 'a', type: 'line', p1: a, p2: b2 }, { id: 'l' + n + 'b', type: 'line', p1: b2, p2: c }, { id: 'l' + n + 'c', type: 'line', p1: c, p2: e }, { id: 'l' + n + 'd', type: 'line', p1: e, p2: a }); };
      rect(-50, -25, 50, 25); rect(-40, -15, 40, 15); PRISM.commitFeature({ type: 'sketch', name: 'Base sketch', params: { plane: { kind: 'std', name: 'XY', offset: 0 }, data: d } }, true); PRISM.regenerate(); PRISM.st.sel = null; });
    await p.waitForTimeout(600);
    const grid = await p.evaluate(() => { const cv = document.querySelector('#cv'), r = cv.getBoundingClientRect(), o = {}; for (let y = 0; y < r.height; y += 8) for (let x = 0; x < r.width; x += 8) { const pc = AAKAR_FORM.pieceAt(x, y); if (pc) (o[pc.key] = o[pc.key] || []).push([x + r.left, y + r.top]); } return o; });
    const ringK = Object.keys(grid).find((k) => k.includes('~r')); T('ring region is pickable', !!ringK && Object.keys(grid).length === 3, Object.keys(grid).join(','));
    if (ringK) { const q = grid[ringK][grid[ringK].length >> 1]; await p.mouse.click(q[0], q[1]); await p.waitForTimeout(400); await p.evaluate(() => AAKAR_FORM.pullSmart()); await p.waitForTimeout(700); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
      const v = await p.evaluate(() => PRISM.st.bodies.map((x) => x.solid.volume())); T('Pull of the ring = 100x50 - 80x30 times 10', v.length === 1 && Math.abs(v[0] - 26000) < 1, JSON.stringify(v)); }
    T('no page errors (ring)', errs.length === 0, errs.join('|')); await b.close(); }
  // 2. selection helpers
  { const { b, p, errs } = await fresh();
    const grid = await p.evaluate(() => { const cv = document.querySelector('#cv'), r = cv.getBoundingClientRect(), o = {}; for (let y = 0; y < r.height; y += 6) for (let x = 0; x < r.width; x += 6) { const h = PRISM.pickAt(x, y); if (h) (o[h.kind] = o[h.kind] || []).push([x + r.left, y + r.top]); } return o; });
    const mid = (k) => grid[k][grid[k].length >> 1], tag = () => p.evaluate(() => document.getElementById('pickTag').textContent + '|' + document.getElementById('pickTag').style.display), selT = () => p.evaluate(() => PRISM.st.sel && PRISM.st.sel.type);
    for (const [k, w] of [['vertex', 'Vertex'], ['edge', 'Edge'], ['face', 'Face']]) { const q = mid(k); await p.mouse.move(q[0] - 3, q[1]); await p.mouse.move(q[0], q[1]); await p.waitForTimeout(250); const t = await tag(); T('pick tag shows ' + w, t.startsWith(w) && t.endsWith('block'), t); }
    const f = mid('face'); await p.mouse.move(f[0], f[1]); await p.keyboard.press('Tab'); await p.waitForTimeout(150); await p.keyboard.press('Tab'); await p.waitForTimeout(250);
    T('Tab cycles to Body', (await tag()).startsWith('Body'), await tag()); await p.mouse.click(f[0], f[1]); await p.waitForTimeout(300); T('click after Tab selects the body, cycle resets', (await selT()) === 'body' && (await p.evaluate(() => PRISM.st.cycle)) == null);
    await p.keyboard.press('Escape'); const n = await p.evaluate(([x, y]) => { const r = document.querySelector('#cv').getBoundingClientRect(), h = PRISM.pickAt(x - r.left, y - r.top); return h && h.kind === 'face' ? AAKAR_SELX.edgesOfFace(h.body, h.fi) : -1; }, f); T('"all edges of this face" selects edges', n > 0 && (await selT()) === 'edge', String(n));
    await p.keyboard.press('Escape'); await p.getByText('Select:').first().click(); await p.waitForTimeout(300); await p.click('#segFilter [data-f=edge]'); const e = mid('edge'); await p.mouse.click(e[0], e[1]); await p.waitForTimeout(300);
    T('Edge mode is one-shot: back to Auto after a pick', (await p.evaluate(() => PRISM.st.filter)) === 'auto' && (await selT()) === 'edge');
    T('no page errors (selection)', errs.length === 0, errs.join('|')); await b.close(); }
  // 3. 3D name chips do not get rewritten while the mouse moves
  { const { b, p, errs } = await fresh();
    await p.evaluate(() => { PRISM.st.doc.features.length = 0; PRISM.regenerate(); const K = CAD.sketch, d = K.newSketch(); let n = 0; const pt = (x, y) => { const id = 'p' + (n++); d.pts.push({ id, x, y }); return id; }; const a = pt(-50, -25), b2 = pt(50, -25), c = pt(50, 25), e = pt(-50, 25);
      d.ents.push({ id: 'la', type: 'line', p1: a, p2: b2 }, { id: 'lb', type: 'line', p1: b2, p2: c }, { id: 'lc', type: 'line', p1: c, p2: e }, { id: 'ld', type: 'line', p1: e, p2: a }); for (let i = 0; i < 4; i++) { const q = JSON.parse(JSON.stringify(d.ents[i])); q.id = 'dup' + i; q.constr = true; q.prj = true; d.ents.push(q); }
      const f = PRISM.commitFeature({ type: 'sketch', name: 'Sketch', params: { plane: { kind: 'std', name: 'XY', offset: 0 }, data: d } }, true); PRISM.regenerate(); PRISM.st.selFeature = f.id; PRISM.redraw(); });
    await p.waitForTimeout(800); await p.evaluate(() => { window.__sty = 0; new MutationObserver((r) => { r.forEach((x) => { if (x.attributeName === 'style') window.__sty++; }); }).observe(document.getElementById('aakLn'), { subtree: true, attributes: true }); });
    for (let i = 0; i < 25; i++) { await p.mouse.move(500 + i * 12, 400 + (i % 5) * 9); await p.waitForTimeout(40); }
    const sty = await p.evaluate(() => window.__sty); T('name chips are not restyled on mouse move', sty <= 2, String(sty)); await b.close(); }
  // 4. version and converter defaults
  { const { b, p, errs } = await fresh(); const txt = await p.evaluate(() => document.body.innerText); T('no 9.7.x version text on screen', !/9\.7\.\d+/.test(txt));
    await p.getByText('Preferences', { exact: true }).first().click(); await p.waitForTimeout(600); await p.getByText('General', { exact: true }).first().click(); await p.waitForTimeout(300);
    T('Preferences shows version 1.0.0', (await p.evaluate(() => document.querySelector('span#aakVer') && document.querySelector('span#aakVer').textContent)) === '1.0.0');
    T('unit converter pop-up is off by default', (await p.evaluate(() => AakarCalc.enabled())) === false); await b.close(); }
  // 5. save / load: a saved project reloads to the same model; an older file without newer fields still opens
  { const { b, p, errs } = await fresh(); const r = await p.evaluate(() => { try { const F = CAD.feat, v0 = PRISM.st.bodies.map((x) => x.solid.volume());
        const json = F.serialize ? F.serialize(PRISM.st.doc) : JSON.stringify(PRISM.st.doc), d1 = F.deserialize(json), v1 = F.regen(d1).bodies.size ? [...F.regen(d1).bodies.values()].map((x) => x.solid.volume()) : [];
        const old = JSON.parse(typeof json === 'string' ? json : JSON.stringify(json)); delete old.meta; (old.features || []).forEach((f) => { delete f.suppressed; }); const d2 = F.deserialize(JSON.stringify(old)), v2 = [...F.regen(d2).bodies.values()].map((x) => x.solid.volume());
        return { v0, v1, v2 }; } catch (e) { return { err: String(e.message || e) }; } });
    const same = (a, c) => a && c && a.length === c.length && a.every((x, i) => Math.abs(x - c[i]) < 1e-6 * Math.max(1, x));
    T('project round-trips (save then load = same volumes)', !r.err && same(r.v0, r.v1), JSON.stringify(r)); T('older file without meta / flags still opens', !r.err && same(r.v0, r.v2), r.err || ''); await b.close(); }
  // 6. modelled thread: "full length" really runs from one end of the shaft to the other
  { const { b, p, errs } = await fresh(); const r = await p.evaluate(async () => { PRISM.st.doc.features.length = 0; PRISM.regenerate(); PRISM.commitFeature({ type: 'primitive', name: 'Cyl', params: { kind: 'cyl', x: 0, y: 0, z: 0, r: 5, h: 60 } }, true); PRISM.regenerate();
      const bd = PRISM.st.bodies[0], s = bd.solid, fi = s.F.findIndex((f) => f.group), ref = CAD.feat.faceRef(s, fi);
      PRISM.commitFeature({ type: 'ptThread', name: 'Thread', params: { body: bd.key, ref, size: 'M10', mode: 'modeled', len: 'full', from: 'max', hand: 'right' } }, true); PRISM.regenerate(); await new Promise((r) => setTimeout(r, 12000));
      const zs = []; PRISM.st.bodies[0].solid.V.forEach((v) => { if (Math.hypot(v[0], v[1]) < 4.7) zs.push(v[2]); }); return [Math.min(...zs), Math.max(...zs)]; });
    T('thread groove runs the full 0..60 mm of the shaft', r[0] <= 0.5 && r[1] >= 59.5, JSON.stringify(r)); await b.close(); }
  // 7. helix dialog: the guide helix follows the typed numbers live
  { const { b, p, errs } = await fresh(); await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(500); await p.evaluate(() => { PRISM.st.doc.features.length = 0; PRISM.regenerate(); });
    const orange = async () => { const buf = await p.screenshot({ clip: { x: 300, y: 150, width: 600, height: 500 } }); require('fs').writeFileSync(path.join(require('os').tmpdir(), 'hx.png'), buf); return +require('child_process').execSync('python3 -c "from PIL import Image;im=Image.open(r\'' + path.join(require('os').tmpdir(), 'hx.png') + '\').convert(\'RGB\');print(sum(1 for r,g,bb in im.getdata() if r>230 and 130<g<190 and bb<90))" 2>/dev/null').toString().trim(); };
    const a0 = await orange(); await p.evaluate(() => { window.__aakarPrev = { type: 'ptHelix', id: 'tmp', params: { axis: '+z', px: 0, py: 0, pz: 0, R: 12, pitch: 4, turns: 10, taper: 0, hand: 'right', phi0: 0 } }; PRISM.redraw(); }); await p.waitForTimeout(500); const a1 = await orange();
    await p.evaluate(() => { window.__aakarPrev.params.R = 24; window.__aakarPrev.params.turns = 20; PRISM.redraw(); }); await p.waitForTimeout(500); const a2 = await orange();
    T('helix is drawn from the typed numbers and updates live', a1 > a0 + 200 && a2 > a1, [a0, a1, a2].join(' / ')); await b.close(); }
  // 8. feature dialogs are a narrow side panel: the model stays visible, OK is always reachable
  { const { b, p, errs } = await fresh(); await p.evaluate(() => { PRISM.createViaFUI('ptHelix', 'Helix', { axis: '+z', px: 0, py: 0, pz: 0, R: 10, pitch: 6, turns: 6, taper: 0, hand: 'right', phi0: 0 }); }); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => { const d = document.querySelector('#modal .dlg').getBoundingClientRect(), ok = document.getElementById('dlgOk').getBoundingClientRect(); return { w: d.width, left: d.left, iw: innerWidth, okIn: ok.bottom <= innerHeight && ok.top >= 0, bg: getComputedStyle(document.getElementById('modal')).backgroundColor }; });
    T('dialog is narrow (<=360 px), at the right, OK visible, no dimming', r.w <= 361 && r.left > r.iw * 0.6 && r.okIn && /rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), JSON.stringify(r)); await b.close(); }
  // 8. feature dialogs: narrow side panel (model visible, OK reachable) with beginner help and a labelled picture
  { const { b, p, errs } = await fresh(); await p.evaluate(() => { PRISM.createViaFUI('ptHelix', 'Helix', { axis: '+z', px: 0, py: 0, pz: 0, R: 10, pitch: 6, turns: 6, taper: 0, hand: 'right', phi0: 0 }); }); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => { const d = document.querySelector('#modal .dlg').getBoundingClientRect(), ok = document.getElementById('dlgOk').getBoundingClientRect(); return { w: d.width, left: d.left, iw: innerWidth, okIn: ok.bottom <= innerHeight && ok.top >= 0, bg: getComputedStyle(document.getElementById('modal')).backgroundColor, hints: document.querySelectorAll('#dlgForm .aak-hint').length, diag: !!document.querySelector('#modal .aak-diag svg') }; });
    T('dialog is narrow, at the right, OK visible, no dimming', r.w <= 361 && r.left > r.iw * 0.6 && r.okIn && /rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), JSON.stringify(r)); T('beginner hints and the labelled picture are shown', r.hints >= 7 && r.diag, JSON.stringify(r)); await b.close(); }
  // 9. field help window: focus an input -> separate help window with picture, off the dialog; part is marked
  for (const vp of [[1280, 800], [390, 800]]) { const { b, p, errs } = await fresh(); await p.setViewportSize({ width: vp[0], height: vp[1] }); await p.waitForTimeout(400);
    await p.evaluate(() => { PRISM.createViaFUI('ptHelix', 'Helix', { axis: '+z', px: 0, py: 0, pz: 0, R: 10, pitch: 6, turns: 6, taper: 0, hand: 'right', phi0: 0 }, null).catch(() => {}); }); await p.waitForTimeout(700);
    const inp = await p.$('#dlgForm input[type=number],#dlgForm input[type=text]'); await inp.focus(); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const h = document.getElementById('aakFH'), d = document.querySelector('#modal .dlg').getBoundingClientRect(); if (!h || h.style.display === 'none') return { shown: false }; const a = h.getBoundingClientRect(); const ov = Math.min(a.right, d.right) - Math.max(a.left, d.left) > 2 && Math.min(a.bottom, d.bottom) - Math.max(a.top, d.top) > 2; return { shown: true, svg: !!h.querySelector('svg'), overlapDialog: ov, inView: a.left >= 0 && a.right <= innerWidth + 1 }; });
    T('field help window opens beside the dialog with a picture (' + vp[0] + 'px)', r.shown && r.svg && !r.overlapDialog && r.inView, JSON.stringify(r)); await b.close(); }
  // 10. strength test (beam method) matches the cantilever formula P*L^3/(3*E*I) on a real C-channel section
  { const { b, p, errs } = await fresh(); await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(500);
    const r = await p.evaluate(async () => { const P = PRISM, h = 100, bw = 50, tw = 6, tf = 8.5, prof = [[0, 0], [bw, 0], [bw, tf], [tw, tf], [tw, h - tf], [bw, h - tf], [bw, h], [0, h]].map(([x, y]) => [x - bw / 2, y - h / 2]);
      const bd = P.st.bodies[0]; bd.solid = CAD.solid.prism2D(prof, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }, 0, 3000);
      await AakarLoadCheck.strength({ method: 'beam', mat: 'Steel S355', sup: '0:fixed', hold: 'fixed', pin: '+z', loads: 'end:200:+x', pick: false, pickS: false, force: 0, ldir: 'into', motion: 'static', drop: 0, gravity: false, sf: 2, fast: 2000 });
      const t = document.getElementById('aakLC').innerText, m = t.match(/Bends ([\d.]+) mm/), sec = t.match(/axes ([\d.]+) and/); const I = (+sec[1]) * 1e4; return { got: +m[1], exp: 200 * Math.pow(3000, 3) / (3 * 210000 * I), I }; });
    T('strength test: cantilever deflection matches P*L^3/(3EI) within 3%', Math.abs(r.got - r.exp) / r.exp < 0.03, JSON.stringify(r)); await b.close(); }
  // 11. motion: linkages keep every link rigid; screw advances by pitch; a door's hinge load is found
  { const { b, p, errs } = await fresh(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const M = AakarMotion, v3 = CAD.math.v3, ap = (T, q) => [0, 1, 2].map((i) => T.R[i][0] * q[0] + T.R[i][1] * q[1] + T.R[i][2] * q[2] + T.t[i]); let worst = 0;
      const it = { kind: 'crank', axis: [0, 1, 0], o: [0, 0, 0], A: [50, 0, 0], B: [250, 0, 0], dir: [1, 0, 0], crank: ['c'], rod: ['r'], slider: ['s'] };
      for (const th of [0, 37, 90, 150, 200, 290]) { it.val = th; const [c, rd, s] = M.solve(it); const A2 = ap(rd.T, it.A), B2 = ap(rd.T, it.B), Bs = ap(s.T, it.B); worst = Math.max(worst, Math.abs(v3.dist(A2, B2) - 200), v3.dist(A2, ap(c.T, it.A)), v3.dist(B2, Bs)); }
      const f4 = { kind: 'fourbar', axis: [0, 1, 0], o: [0, 0, 0], A: [0, 0, 60], o2: [200, 0, 0], B: [180, 0, 90], crank: ['c'], coupler: ['k'], rocker: ['q'] };
      for (const th of [0, 10, 25, -15]) { f4.val = th; const [c, k, q] = M.solve(f4); const Ac = ap(k.T, f4.A), Bc = ap(k.T, f4.B), Bq = ap(q.T, f4.B); worst = Math.max(worst, Math.abs(v3.dist(Ac, Bc) - v3.dist(f4.A, f4.B)), v3.dist(Bc, Bq), Math.abs(v3.dist(Bq, f4.o2) - v3.dist(f4.B, f4.o2)), v3.dist(Ac, ap(c.T, f4.A))); }
      const sc = M.solve({ kind: 'screw', axis: [0, 0, 1], o: [0, 0, 0], pitch: 5, bodies: ['x'], val: 720 })[0].T; return { worst, adv: ap(sc, [10, 0, 0])[2] }; });
    T('motion: crank-slider and four-bar stay rigid (error < 1e-6 mm), screw advances pitch x turns', r.worst < 1e-6 && Math.abs(r.adv - 10) < 1e-9, JSON.stringify(r)); await b.close(); }
  // 12. motion physics: lid hold torque ~ m*g*arm; friction stops a let-go; linkage pin-load torque agrees with the Lagrangian effort
  { const { b, p, errs } = await fresh(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const P = PRISM, M = AakarMotion; P.commitFeature({ type: 'primitive', name: 'Lid', params: { kind: 'box', w: 600, d: 300, h: 18, pos: [300, 0, 0] } }); const lid = P.st.bodies.find((x) => x.name === 'Lid');
      M._add({ id: 'l1', name: 'Lid', kind: 'hinge', bodies: [lid.key], val: 0, on: true, unit: '°', lo: 0, hi: 90, o: [0, 0, 9], axis: [0, 1, 0], phy: {} });
      const e = M._effort(0), exp = e.mass * 9.81 * 0.3; M.items()[0].phy = { fr: 200 }; const stuck = M._letgo(0);
      P.commitFeature({ type: 'primitive', name: 'Crank', params: { kind: 'box', w: 70, d: 10, h: 10, pos: [25, 0, -5] } }); P.commitFeature({ type: 'primitive', name: 'Rod', params: { kind: 'box', w: 210, d: 10, h: 10, pos: [145, 0, -5] } }); P.commitFeature({ type: 'primitive', name: 'Slider', params: { kind: 'box', w: 50, d: 20, h: 20, pos: [265, 0, -10] } });
      const k = (n) => P.st.bodies.find((x) => x.name === n).key; M._add({ id: 'c1', name: 'CS', kind: 'crank', axis: [0, 1, 0], o: [0, 0, 0], A: [50, 0, 0], B: [245, 0, 0], dir: [1, 0, 0], crank: [k('Crank')], rod: [k('Rod')], slider: [k('Slider')], bodies: [k('Crank'), k('Rod'), k('Slider')], val: 0, on: true, unit: '°', lo: 10, hi: 170, phy: {} });
      const ef = M._effort(1), lk = M._link(1); return { hold: Math.abs(e.peak.F), exp, stuckMoved: stuck.moved, ef: Math.abs(ef.peak.F), tau: lk.peak && lk.peak.tau, err: lk.err }; });
    T('physics: hold torque within 5% of m*g*arm; heavy friction keeps lid put', Math.abs(r.hold - r.exp) / r.exp < 0.05 && !r.stuckMoved, JSON.stringify(r));
    T('linkage: pin loads computed and crank torque within 6% of the Lagrangian effort', !r.err && r.tau > 0 && Math.abs(r.tau - r.ef) / Math.max(r.ef, 1e-6) < 0.06, JSON.stringify(r)); await b.close(); }
  // 13. multi-direction motion: chained axes (XY table + turntable) carry each other; waypoints and one-after-another playback
  { const { b, p, errs } = await fresh(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const P = PRISM, M = AakarMotion, add = (n, w, d, h, x, y, z) => P.commitFeature({ type: 'primitive', name: n, params: { kind: 'box', w, d, h, pos: [x, y, z] } });
      add('YCar', 260, 60, 15, 0, 0, 20); add('XCar', 60, 260, 15, 0, 0, 35); add('Plate', 90, 90, 10, 0, 0, 50); const k = (n) => P.st.bodies.find((x) => x.name === n).key, cen = (n) => { const x = P.st.bodies.find((q) => q.name === n).solid.bbox(); return [0, 1, 2].map((i) => (x.min[i] + x.max[i]) / 2); };
      const ax = (kk, axis, bodies, o) => ({ k: kk, axis, o: o || [0, 0, 0], bodies, val: 0, lo: -60, hi: 60, unit: kk === 'slide' ? 'mm' : '°', name: 'a' });
      const it = { id: 'mm', name: 'Multi', kind: 'multi', on: true, val: 0, lo: 0, hi: 1, unit: '', mmode: 'together', way: [], axes: [ax('slide', [0, 1, 0], [k('YCar')]), ax('slide', [1, 0, 0], [k('XCar')]), ax('hinge', [0, 0, 1], [k('Plate')], [0, 0, 57])], bodies: [k('YCar'), k('XCar'), k('Plate')] };
      M._add(it); it.axes[0].val = 30; it.axes[1].val = 20; it.axes[2].val = 0; M._apply(); const c1 = cen('XCar'), c2 = cen('Plate');
      it.mmode = 'way'; it.way = [[0, 0, 0], [40, 0, 0], [40, 40, 0]]; M._run.ease = false; M.setT(0.5, false); const w = cen('Plate'); it.mmode = 'seq'; M.setT(1 / 3, true); const sq = [it.axes[0].val, it.axes[1].val];
      return { c1, c2, w, sq }; });
    T('multi-direction: X carriage rides on Y; plate carries both; waypoints and sequence play right', Math.abs(r.c1[0] - 20) < 1e-6 && Math.abs(r.c1[1] - 30) < 1e-6 && Math.abs(r.c2[0] - 20) < 1e-6 && Math.abs(r.c2[1] - 30) < 1e-6 && Math.abs(r.w[1] - 40) < 1e-6 && Math.abs(r.w[0]) < 1e-6 && r.sq[0] === 60 && r.sq[1] === -60, JSON.stringify(r)); await b.close(); }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL harness', e.stack); process.exit(1); });
