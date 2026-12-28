// Builds the interface shell (Simple refinements + Touch skin) and the pen / touch input layer into app/index.html.
// Usage: node tools/apply-akp.js [path-to-html]      (safe to run again: it replaces its own block and skips patches already applied)
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const file = path.resolve(process.argv[2] || path.join(root, 'app', 'index.html'));
let html = fs.readFileSync(file, 'utf8');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const log = [];

function patch(name, from, to, done) {
  if (done && html.includes(done)) { log.push('= ' + name + ' (already applied)'); return; }
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error('patch "' + name + '": expected the original text once, found it ' + n + ' times');
  html = html.replace(from, () => to); log.push('+ ' + name);
}

// 1) Touch skin in the interface picker, and the default on Android / touch-only devices
patch('skin list: Touch',
  "    { id: 'bench', name: 'Workbench',",
  "    { id: 'touch', name: 'Touch', tag: 'TABLET + PHONE', desc: 'For Android tablets and phones: full-screen model, tool rail (bottom bar on a phone), slide-over Browser and Properties, big buttons, pen-friendly.', c: ['#2A2E35', '#1D2025', '#3B82F6', '#A9B1BB'], r1: '#1D2025', r2: '#1D2025', ic: '#A9B1BB', big: true },\n    { id: 'bench', name: 'Workbench',",
  "{ id: 'touch', name: 'Touch'");
patch('skin view colours: Touch',
  "  VIEW.simplelight = Object.assign({}, VIEW.graphite,",
  "  VIEW.touch = VIEW.simple;\n  VIEW.simplelight = Object.assign({}, VIEW.graphite,",
  'VIEW.touch = VIEW.simple;');
patch('skin apply: Touch builds on Simple',
  "    if (id === 'palette' || id === 'simple' || id === 'simplelight') document.body.classList.add('sk-bench');",
  "    if (id === 'palette' || id === 'simple' || id === 'simplelight' || id === 'touch') document.body.classList.add('sk-bench');\n    if (id === 'touch') document.body.classList.add('sk-simple');",
  "if (id === 'touch') document.body.classList.add('sk-simple');");
patch('skin default: Touch on Android / touch-only screens (once; a later choice is kept)',
  "    apply(saved || 'simple');",
  "    try { var tOnly = /Android/i.test(navigator.userAgent) || (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches);\n      if (tOnly && localStorage.getItem('aakar.uiSkinT') !== '1') { localStorage.setItem('aakar.uiSkinT', '1'); saved = 'touch'; } } catch (e) { /* storage blocked */ }\n    apply(saved || 'simple');",
  "aakar.uiSkinT");

// 2) Direct drag: pen and finger only drag a face / edge that is already selected (a bare drag orbits, like Onshape)
patch('direct drag: target() takes the mode',
  "    function target(x, y) {\n      const M = R.matrices(), ray = R.ray(x, y, M), top = P.pickAt(x, y);",
  "    function target(x, y, dm) {\n      dm = dm || cfg.dMode;\n      const M = R.matrices(), ray = R.ray(x, y, M), top = P.pickAt(x, y);",
  'function target(x, y, dm) {');
patch('direct drag: edge rule uses the mode',
  "if (eh && eh.body && eh.le) { if (cfg.dMode === 'sel' && !selHasEdge(eh.body, eh.le)) return null;",
  "if (eh && eh.body && eh.le) { if (dm === 'sel' && !selHasEdge(eh.body, eh.le)) return null;",
  "if (dm === 'sel' && !selHasEdge");
patch('direct drag: face rule uses the mode',
  "if (cfg.dMode === 'sel' && !selHasFace(fh.body, fh.fi)) return null; return { kind: 'face', h: fh }; }",
  "if (dm === 'sel' && !selHasFace(fh.body, fh.fi)) return null; return { kind: 'face', h: fh }; }",
  "if (dm === 'sel' && !selHasFace");
patch('direct drag: pen / touch use "selected only"',
  "        const t = target(x, y); if (t && e.shiftKey && t.kind !== 'edge')",
  "        const t = target(x, y, (e.pointerType === 'pen' || e.pointerType === 'touch') && cfg.dMode === 'any' && !window.__aakDDAnyTouch ? 'sel' : cfg.dMode); if (t && e.shiftKey && t.kind !== 'edge')",
  "!window.__aakDDAnyTouch ? 'sel'");

// 2b) measuring tool readings inside the 2D sketcher (draw lines / rectangles / circles and set dimensions from readings)
{
  const A = "    window.addEventListener('keydown', keyH, true);\n    const shiftH", S = '/*AKP-SKM-START*/', E = '/*AKP-SKM-END*/';
  const hook = S + '\n' + read('src/ui/akp-sketch-hook.js') + '    ' + E + '\n';
  const a = html.indexOf(S), b = html.indexOf(E);
  if (a >= 0 && b > a) { const lineStart = html.lastIndexOf('\n', a) + 1; html = html.slice(0, lineStart) + hook + html.slice(html.indexOf('\n', b) + 1); log.push('+ sketcher measuring hook (replaced)'); }
  else { const n = html.split(A).length - 1; if (n !== 1) throw new Error('sketcher hook: anchor found ' + n + ' times'); html = html.replace(A, () => hook + A); log.push('+ sketcher measuring hook'); }
}

// 2c) app bug: typing 320 in the sketch's dimension picker gave 20 (each digit replaced the box instead of adding to it)
patch('sketch dimension picker: digits add up',
  "      inp.focus(); inp.value = ch; try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e0) { /* ignore */ } return true;",
  "      const tNow = Date.now(), ae = document.activeElement, typed = dm._ty && dm._ty.i === dm.act && tNow - dm._ty.t < 2500 ? (ae && ae.matches && ae.matches('.sk-dm input.vi') ? ae.value : dm._ty.s) : '';\n" +
  "      dm._ty = { i: dm.act, s: typed + ch, t: tNow }; inp.focus(); inp.value = dm._ty.s; try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e0) { /* ignore */ } return true;",
  "dm._ty = { i: dm.act, s: typed + ch, t: tNow };");

patch('sketch dimension picker: no select-all while typing',
  "dm.act = +inp.dataset.i; dmMark(); setTimeout(() => { try { inp.select(); } catch (e0) { /* ignore */ } }, 0); } });",
  "dm.act = +inp.dataset.i; dmMark(); if (dm._ty && Date.now() - dm._ty.t < 300) return; setTimeout(() => { try { inp.select(); } catch (e0) { /* ignore */ } }, 0); } });",
  "if (dm._ty && Date.now() - dm._ty.t < 300) return; setTimeout");

patch('Android app: no "sent to your Downloads" card when the file was saved natively',
  "    if (touch) {\n      try {\n        const old = document.getElementById('aakDlCard');",
  "    if (touch && !(window.AAKAR_SAVE && window.AAKAR_SAVE.native)) {\n      try {\n        const old = document.getElementById('aakDlCard');",
  "if (touch && !(window.AAKAR_SAVE && window.AAKAR_SAVE.native))");

patch('touch hit area: never larger than its button (Preferences tabs pressed OK)',
  "if(a&&a.content&&a.content!=='none'&&a.content!=='normal')continue;b.classList.add('aakhit');}}",
  "if(a&&a.content&&a.content!=='none'&&a.content!=='normal')continue;b.classList.add('aakhit');if(getComputedStyle(b).position==='static')b.style.setProperty('position','relative','important');}}",
  "b.classList.add('aakhit');if(getComputedStyle(b).position==='static')");

patch('Calculator: open it from menus even when its top-bar button was never made',
  "  window.addEventListener('keydown', function (e) { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC') { e.preventDefault(); toggle(); } }, true);",
  "  window.AAKAR_CALC = { toggle: toggle, open: open };\n  window.addEventListener('keydown', function (e) { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC') { e.preventDefault(); toggle(); } }, true);",
  "window.AAKAR_CALC = { toggle: toggle, open: open };");

patch('kernel version: keep the real one (an old add-on stamped 1.5.0 over 1.12.0)',
  "      AK.version = '1.5.0'; if (AK.kernel) AK.kernel.version = '1.5.0';",
  "      if (!AK.version) AK.version = '1.5.0'; if (AK.kernel && !AK.kernel.version) AK.kernel.version = AK.version;   // keep the kernel's own version (it was overwritten with 1.5.0)",
  "if (!AK.version) AK.version = '1.5.0';");

// one app version everywhere: titles, Preferences and export headers read <meta name="aakar-version">
function every(name, from, to) {
  const n = html.split(from).length - 1;
  if (!n) { if (html.includes(to)) { log.push('= ' + name + ' (already applied)'); return; } throw new Error('version "' + name + '": text not found'); }
  html = html.split(from).join(to); log.push('+ ' + name + ' (' + n + ')');
}
const VER = "(window.AAKAR_VER ? window.AAKAR_VER() : '')";
every('title after a window change', "' — Aakar 8';", "' — Aakar ' + " + VER + ";");
every('title after saving', "document.title = base + ' — Aakar 8.5';", "document.title = base + ' — Aakar ' + " + VER + ";");
every('old start-up title', "document.title = 'Aakar 5 — Parametric · NURBS · SubD · BIM · Analysis · Drawings';", "document.title = 'Aakar ' + " + VER + " + ' — Parametric · NURBS · SubD · BIM · Analysis · Drawings';");
every('Preferences ▸ About', "color:#fff;padding:0 6px\">1.0.0</span>", "color:#fff;padding:0 6px\">' + " + VER + " + '</span>");
every('status: Aakar 3', "status('Aakar 3 — parametric demo loaded.", "status('Parametric demo loaded.");
every('status: Aakar 5', "P.status('Aakar 5 add-on loaded — new tools", "P.status('New tools");
every('status: Aakar 7', "P.status('Aakar 7 — drag a group header", "P.status('Drag a group header");
every('status: Aakar 8', "P.status('Aakar 8 — every project opens", "P.status('Every project opens");
every('STEP / IFC header', "(''),'Aakar 1.0','Aakar','');`", "(''),'Aakar ${" + VER + "}','Aakar','');`");
every('glTF generator', "generator: 'Aakar 1.0' }", "generator: 'Aakar ' + " + VER + " }");
every('OBJ header', "let o = '# Aakar 8.1 OBJ (millimetres, Z up)\\nmtllib model.mtl\\n', mtl = '# Aakar 8.1 materials\\n'", "let o = '# Aakar ' + " + VER + " + ' OBJ (millimetres, Z up)\\nmtllib model.mtl\\n', mtl = '# Aakar ' + " + VER + " + ' materials\\n'");

// 3) pick tolerance for the pen (was mouse-sized)
patch('pick tolerance: pen',
  "tol = e.pointerType === 'touch' ? 26 : 15;",
  "tol = e.pointerType === 'touch' ? 26 : e.pointerType === 'pen' ? 20 : 15;",
  "e.pointerType === 'pen' ? 20 : 15");

// 4) calculator window: drag with pen / finger as well as the mouse
patch('calculator drag: pointer events',
  "    hd.addEventListener('mousedown', function (e) { if (e.target.closest('button')) return; drag = true; var r = pop.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; e.preventDefault(); });\n    document.addEventListener('mousemove', function (e) { if (!drag || !pop) return; pop.style.left = (e.clientX - dx) + 'px'; pop.style.top = (e.clientY - dy) + 'px'; pop.style.right = 'auto'; });\n    document.addEventListener('mouseup', function () { drag = false; });",
  "    hd.style.touchAction = 'none';\n    hd.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; drag = true; var r = pop.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; try { hd.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } e.preventDefault(); });\n    hd.addEventListener('pointermove', function (e) { if (!drag || !pop) return; pop.style.left = (e.clientX - dx) + 'px'; pop.style.top = (e.clientY - dy) + 'px'; pop.style.right = 'auto'; });\n    hd.addEventListener('pointerup', function () { drag = false; }); hd.addEventListener('pointercancel', function () { drag = false; });",
  "hd.style.touchAction = 'none';");

// 5) the shell and the input layer, as one block before </body>
const START = '<!--AAKAR-AKP-START-->', END = '<!--AAKAR-AKP-END-->';
const block = START + '\n<style id="akp-shell-css">\n' + read('src/ui/akp-shell.css') + '</style>\n' +
  '<script id="akp-shell">\n' + read('src/ui/akp-shell.js') + '</script>\n' +
  '<script id="akp-mtable">\n' + read('src/ui/akp-mtable.js') + '</script>\n' +
  '<script id="akp-float">\n' + read('src/ui/akp-float.js') + '</script>\n' + END;
const a = html.indexOf(START), b = html.indexOf(END);
if (a >= 0 && b > a) { html = html.slice(0, a) + block + html.slice(b + END.length); log.push('+ shell block (replaced)'); }
else { const i = html.lastIndexOf('</body>'); if (i < 0) throw new Error('no </body> in ' + file); html = html.slice(0, i) + block + '\n' + html.slice(i); log.push('+ shell block'); }

// 6) the pen layer goes first in <head>, so its listeners run before every other script's
const PS = '<!--AAKAR-PEN-START-->', PE = '<!--AAKAR-PEN-END-->';
const pen = PS + '\n<script id="akp-pen">\n' + read('src/ui/akp-pen.js') + '</script>\n' +
  '<script id="akp-version">\n' + read('src/ui/akp-version.js') + '</script>\n' +
  '<script id="akp-measure">\n' + read('src/ui/akp-measure.js') + '</script>\n' +
  '<script id="akp-android-save">\n' + read('src/ui/akp-android-save.js') + '</script>\n' + PE;
const c = html.indexOf(PS), d = html.indexOf(PE);
if (c >= 0 && d > c) { html = html.slice(0, c) + pen + html.slice(d + PE.length); log.push('+ pen layer (replaced)'); }
else {   // right after <meta charset> (which must stay in the first 1024 bytes), else right after <head>
  const m = html.match(/<meta\s+charset[^>]*>/i) || html.match(/<head[^>]*>/i); if (!m) throw new Error('no <head> in ' + file);
  const at = m.index + m[0].length; html = html.slice(0, at) + '\n' + pen + html.slice(at); log.push('+ pen layer'); }

fs.writeFileSync(file, html);
console.log(log.join('\n') + '\nwrote ' + path.relative(root, file));
