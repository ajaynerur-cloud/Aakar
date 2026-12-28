/* Aakar · interface shell
 *  - Simple / Simple light (desktop): title-bar menus, compact two-size ribbon, viewport navigation bar
 *  - Touch (Android tablet + phone): full-screen model, tool rail (tablet) or bottom bar (phone),
 *    Browser / Properties as slide-over sheets, floating Multi-select, Navigation lock, Fit and History buttons
 * Every control here drives the app's own buttons (by id or selector), so tools behave exactly as before.
 */
(function () {
  'use strict';
  if (window.__akpShell) return; window.__akpShell = 1;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var body = document.body;
  var mode = function () { return body.classList.contains('sk-touch') ? 'touch' : (body.classList.contains('sk-simple') || body.classList.contains('sk-simplelight')) ? 'simple' : ''; };
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var IC = {
    menu: 'M4 7h16M4 12h16M4 17h16', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
    search: 'M4 10a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5 5', gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
    tree: 'M4 5h6M4 12h6M4 19h6M14 5h6M14 12h6M14 19h6', props: 'M4 6h16M4 12h10M4 18h13', hist: 'M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4',
    multi: 'M4 4h7v7H4zM13 13h7v7h-7zM16 4h4v4h-4zM4 16h4v4H4z', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    home: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', persp: 'M3 7l6-3 12 3-6 3zM3 7v10l12 3V10M21 7v10l-6 3', views: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    section: 'M4 8l8-4 8 4v8l-8 4-8-4zM3 12h18', measure: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2', wheel: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    focus: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z', stairs: 'M3 20h5v-4h4v-4h4V8h5M3 20V4', chev: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', orbit: 'M4 12a8 3.5 0 1 0 16 0a8 3.5 0 1 0-16 0M12 4v16'
  };
  var svg = function (k, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; };

  /* ---------- driving the app's own controls ---------- */
  function find(t) { if (!t) return null; if (t.charAt(0) === '#' || t.charAt(0) === '.' || t.indexOf('[') >= 0) return $(t); return document.getElementById(t); }
  function press(t, anchor) {
    var el = typeof t === 'string' ? find(t) : t; if (!el) return false;
    window.__popAnchor = anchor || null;
    try { el.click(); } catch (e) { console.error(e); }
    setTimeout(function () { if (window.__popAnchor === anchor) window.__popAnchor = null; }, 400);
    if (anchor) setTimeout(function () { placePop(anchor); }, 0);
    return true;
  }
  // put a ribbon dropdown next to the control that opened it (a hidden original has no position of its own)
  function placePop(anchor) {
    var p = $('.uni-pop'); if (!p || !anchor) return;
    var r = anchor.getBoundingClientRect(), w = p.offsetWidth, hh = p.offsetHeight;
    var x, y;
    if (anchor.closest && anchor.closest('#aktFly')) {   // a tool in a group's list: its options open beside the list
      var fr = anchor.closest('#aktFly').getBoundingClientRect();
      x = fr.right + 6 + w <= innerWidth - 6 ? fr.right + 6 : Math.max(6, fr.left - w - 6);
      y = Math.max(8, Math.min(r.top, innerHeight - hh - 8));
    } else if (body.classList.contains('akt-phone') && mode() === 'touch') { x = Math.max(8, Math.min(r.left, innerWidth - w - 8)); y = Math.max(8, r.top - hh - 6); }
    else if (mode() === 'touch') { x = r.right + 6; y = Math.max(8, Math.min(r.top, innerHeight - hh - 8)); }
    else { x = Math.max(8, Math.min(r.left, innerWidth - w - 8)); y = r.bottom + 4; }
    p.style.left = x + 'px'; p.style.top = y + 'px';
  }
  var byTitle = function (sel, re) { var r = null; $$(sel).some(function (b) { if (re.test(b.title || '') || re.test(b.textContent || '')) { r = b; return true; } return false; }); return r; };
  var vb = function (re) { return function () { return byTitle('#aakVC .vb button', re); }; };
  var x855 = function (re) { return function () { return byTitle('#x855bar button', re); }; };
  function toggleTimeline() {
    var on = !body.classList.contains('x81-tl');
    body.classList.toggle('x81-tl', on);
    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30);
    return on;
  }

  /* Designers (Stair Studio, cabinets, jigs, templates, drives, linkages, CNC paths): open it directly, so it works
     even when the app's own top-bar button was never made (it is only added next to a visible Preferences button) */
  function designers() {
    var D = window.AAKAR_DESIGNERS;
    if (D && typeof D.open === 'function') return { click: function () { D.open(); } };
    return find('aakDsgBtn');
  }
  function openDesigners() { var d = designers(); if (d) d.click(); }

  /* ---------- one menu model for the desktop title bar and the touch drawer ---------- */
  var MENUS = [
    ['File', [['New', 'tb-new'], ['Open…', 'tb-open'], ['Save', 'tb-save'], ['Save as…', 'tb-x85saveas'], null, ['Import ▸', 'tb-fold_Import'], ['Export ▸', 'tb-fold_Export'], null,
      ['Auto-save', 'tb-x10save'], ['Versions', 'tb-ver'], ['Link file', 'tb-link'], null, ['Start page', 'akHome']]],
    ['Edit', [['Undo', 'tb-undo'], ['Redo', 'tb-redo'], null, ['Copy', 'tb-bcopy'], ['Paste', 'tb-bpaste'], ['Duplicate', 'tb-dup'], ['Delete', 'tb-del'], null,
      ['Select all', 'tb-x85all'], ['Invert selection', 'tb-x85inv'], ['Selection mode', 'tb-x85mode']]],
    ['View', [['Browser', 'akBrowBtn', 'tog'], ['Properties', 'akPropBtn', 'tog'], ['Timeline', toggleTimeline, 'tl'], ['4 windows', 'akQuadBtn', 'tog'], null,
      ['Home view', vb(/^Home/)], ['Fit all', vb(/^Fit all/)], ['Perspective / orthographic', vb(/^Ortho/)], null,
      ['Sketches on / off', 'tb-sk3dvis'], ['Construction lines on / off', 'tb-sk3dcon'], ['Sketch aids', 'tb-aids'], ['Navigation wheel', 'nwLaunch'], null,
      ['Interface style…', 'skBtn']]],
    ['Tools', [['Search commands', x855(/^Search/)], ['All tools…', x855(/^All other tools/)], null,
      ['Measurements table…', function () { return window.AAKAR_MTABLE ? { click: window.AAKAR_MTABLE.open } : null; }],
      ['Measuring tool (REEKON, keyboard mode)…', function () { return window.AAKAR_MEASURE ? { click: window.AAKAR_MEASURE.panel } : null; }], ['Measure', 'tb-x10meas'], ['Section', 'tb-x10sec'], ['Parameters', 'tb-x10par'], null,
      ['Calculator', function () { var c = window.AAKAR_CALC; return c && c.toggle ? { click: c.toggle } : find('aakCalcBtn'); }], ['Designers (Stair Studio, cabinets, jigs…)', designers], ['Model scale', 'akScaleMenu'], ['Macros', 'tb-ikmacro'], ['Render', 'tb-v8render'], null, ['Record an issue', 'aakRecBtn']]],
    ['Help', [['Help', 'tb-help'], ['Tutorials and lessons', function () { return $('#wsPills button[data-ws="learn"]'); }], ['Examples ▸', 'tb-uni_Examples'], ['Demos ▸', 'tb-fold_Demos'], null, ['Preferences', 'aakar-pref-safe-btn']]]
  ];
  function resolve(t) { return typeof t === 'function' ? t : function () { return find(t); }; }
  function menuItems(list, anchorFor, after) {
    var frag = document.createDocumentFragment(), lastSep = true;
    list.forEach(function (it) {
      if (!it) { if (!lastSep) { frag.appendChild(h('div', 'akp-sep')); lastSep = true; } return; }
      var get = resolve(it[1]), isFn = typeof it[1] === 'function' && it[2] === 'tl';
      var el = isFn ? null : get(); if (!isFn && !el) return;
      var b = h('button', 'akp-mi'); b.type = 'button';
      var on = it[2] === 'tog' ? el.classList.contains('on') : it[2] === 'tl' ? body.classList.contains('x81-tl') : null;
      b.innerHTML = '<span>' + it[0] + '</span>' + (on === null ? '' : '<i class="' + (on ? 'on' : '') + '"></i>');
      b.addEventListener('click', function () {
        if (after) after();
        if (isFn) { it[1](); return; }
        var target = get(); if (target) press(target, /▸/.test(it[0]) ? anchorFor() : null);
      });
      frag.appendChild(b); lastSep = false;
    });
    return frag;
  }

  /* ---------- Simple (desktop) ---------- */
  var dd = null;
  function closeDD() { if (dd) { dd.remove(); dd = null; } $$('#akpMenus button.on').forEach(function (b) { b.classList.remove('on'); }); }
  function openDD(btn, list) {
    closeDD(); btn.classList.add('on');
    dd = h('div', 'akp-dd'); dd.appendChild(menuItems(list, function () { return btn; }, closeDD));
    body.appendChild(dd);
    var r = btn.getBoundingClientRect(); dd.style.left = Math.min(r.left, innerWidth - dd.offsetWidth - 8) + 'px'; dd.style.top = (r.bottom + 2) + 'px';
  }
  document.addEventListener('pointerdown', function (e) { if (dd && !dd.contains(e.target) && !e.target.closest('#akpMenus')) closeDD(); }, true);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDD(); closeSheet(); } }, true);

  function buildSimple() {
    var row1 = $('#top .row1'); if (!row1 || $('#akpMenus')) return;
    var m = h('nav', '', ''); m.id = 'akpMenus'; m.setAttribute('aria-label', 'Menus');
    MENUS.forEach(function (M) {
      var b = h('button', '', M[0]); b.type = 'button';
      b.addEventListener('click', function () { if (b.classList.contains('on')) closeDD(); else openDD(b, M[1]); });
      b.addEventListener('pointerenter', function () { if (dd && !b.classList.contains('on')) openDD(b, M[1]); });
      m.appendChild(b);
    });
    var brand = $('.brand', row1); if (brand && brand.nextSibling) row1.insertBefore(m, brand.nextSibling); else row1.appendChild(m);
    var q = h('div', '', ''); q.id = 'akpQuick';
    [['undo', 'tb-undo', 'Undo'], ['redo', 'tb-redo', 'Redo']].forEach(function (x) { var b = h('button', 'akp-ib', svg(x[0], 16)); b.type = 'button'; b.title = x[2]; b.setAttribute('aria-label', x[2]); b.addEventListener('click', function () { press(x[1]); }); q.appendChild(b); });
    m.after(q);
    var ds = h('button', '', svg('stairs', 15) + '<span>Designers</span>'); ds.id = 'akpDesigners'; ds.type = 'button';
    ds.title = 'Designers: Stair Studio, cabinets, jigs, templates, drives, linkages, CNC paths (Alt+D)'; ds.addEventListener('click', openDesigners);
    var s = h('button', '', svg('search', 14) + '<span>Search commands</span><kbd>Ctrl K</kbd>'); s.id = 'akpSearch'; s.type = 'button';
    s.addEventListener('click', function () { var t = x855(/^Search/)(); if (t) press(t, s); });
    var g = h('button', 'akp-ib', svg('gear', 16)); g.id = 'akpGear'; g.type = 'button'; g.title = 'Preferences'; g.setAttribute('aria-label', 'Preferences');
    g.addEventListener('click', function () { press('aakar-pref-safe-btn'); });
    var sk = $('#skBtn', row1); if (sk) { row1.insertBefore(ds, sk); row1.insertBefore(s, sk); row1.insertBefore(g, sk.nextSibling); } else { row1.appendChild(ds); row1.appendChild(s); row1.appendChild(g); }
    buildNav();
  }
  function buildNav() {
    var vp = $('#viewport'); if (!vp || $('#akpNav')) return;
    var n = h('div', '', ''); n.id = 'akpNav';
    var items = [['home', 'Home view (0)', vb(/^Home/)], ['fit', 'Fit all (F)', vb(/^Fit all/)], ['persp', 'Perspective / orthographic', vb(/^Ortho/)], ['orbit', 'Free orbit / turntable', vb(/^Free orbit/)], null,
      ['section', 'Section', function () { return find('tb-x10sec'); }], ['measure', 'Measure', function () { return find('tb-x10meas'); }], null,
      ['views', 'More view buttons', function () { body.classList.toggle('akp-vb'); return null; }], ['wheel', 'Navigation wheel (N)', function () { return find('nwLaunch'); }]];
    items.forEach(function (it) {
      if (!it) { n.appendChild(h('span', 'akp-nsep')); return; }
      var b = h('button', 'akp-ib', svg(it[0], 16)); b.type = 'button'; b.title = it[1]; b.setAttribute('aria-label', it[1]);
      b.addEventListener('click', function () { var t = it[2](); if (t) press(t); });
      n.appendChild(b);
    });
    vp.appendChild(n);
  }

  /* ---------- Touch (tablet + phone) ---------- */
  var sheet = null;
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function openSheet(title, fill, side) {
    closeSheet();
    sheet = h('div', 'akt-sheet ' + (side || 'left'));
    var bd = h('div', 'akt-bd'), pn = h('div', 'akt-pn');
    pn.innerHTML = '<header><b>' + title + '</b><button type="button" class="akt-x" aria-label="Close">' + svg('close', 18) + '</button></header><div class="akt-sc"></div>';
    bd.addEventListener('click', closeSheet); pn.querySelector('.akt-x').addEventListener('click', closeSheet);
    fill(pn.querySelector('.akt-sc')); sheet.appendChild(bd); sheet.appendChild(pn); body.appendChild(sheet);
  }
  function drawer() {
    openSheet('Aakar', function (sc) {
      var ws = h('section', 'akt-sec', '<h4>Workspace</h4>'), wrap = h('div', 'akt-chips');
      $$('#wsPills button[data-ws]').forEach(function (b) { var c = h('button', 'akt-chip' + (b.classList.contains('on') ? ' on' : ''), b.textContent.trim()); c.type = 'button'; c.addEventListener('click', function () { closeSheet(); press(b); }); wrap.appendChild(c); });
      ws.appendChild(wrap); sc.appendChild(ws);
      MENUS.forEach(function (M) { var s = h('section', 'akt-sec', '<h4>' + M[0] + '</h4>'); s.appendChild(menuItems(M[1], function () { return $('#aktMenuBtn'); }, closeSheet)); sc.appendChild(s); });
      var t = h('section', 'akt-sec', '<h4>Touch</h4>');
      [['Navigation lock: one finger only orbits', 'lock'], ['Multi-select: taps add to the selection', 'multi']].forEach(function (x) {
        var b = h('button', 'akp-mi', '<span>' + x[0] + '</span><i class="' + (flags[x[1]] ? 'on' : '') + '"></i>'); b.type = 'button';
        b.addEventListener('click', function () { setFlag(x[1], !flags[x[1]]); b.querySelector('i').className = flags[x[1]] ? 'on' : ''; });
        t.appendChild(b);
      });
      sc.appendChild(t);
    }, 'left');
  }
  function docs() {
    openSheet('Projects', function (sc) {
      $$('#x8tabs .x8t').forEach(function (t) {
        var nm = ($('.nm', t) || t).textContent.trim(), b = h('button', 'akp-mi', '<span>' + nm + '</span>' + (t.classList.contains('on') ? '<i class="on"></i>' : '')); b.type = 'button';
        b.addEventListener('click', function () { closeSheet(); t.click(); }); sc.appendChild(b);
      });
      var add = $('#x8tabs .x8add'); if (add) { var b = h('button', 'akp-mi', '<span>＋ New project window</span>'); b.type = 'button'; b.addEventListener('click', function () { closeSheet(); add.click(); }); sc.appendChild(b); }
    }, 'left');
  }
  var flags = { lock: false, multi: false };
  try { flags.lock = localStorage.getItem('aakar.touch.lock') === '1'; } catch (e) { /* ignore */ }
  function setFlag(k, v) {
    flags[k] = v;
    if (k === 'multi') window.__aakMulti = v;
    if (k === 'lock') { try { localStorage.setItem('aakar.touch.lock', v ? '1' : '0'); } catch (e) { /* ignore */ } }
    var b = $('#aktFab [data-k="' + k + '"]'); if (b) b.classList.toggle('on', v);
    if (window.PRISM && window.PRISM.toast) try { window.PRISM.toast(k === 'lock' ? (v ? 'Navigation lock on: one finger orbits, taps do nothing' : 'Navigation lock off') : (v ? 'Multi-select on: each tap adds to the selection' : 'Multi-select off')); } catch (e) { /* ignore */ }
  }
  // navigation lock: a finger tap on the 3D view does not select (the pen still does)
  (function () {
    var d = null;
    window.addEventListener('pointerdown', function (e) { if (flags.lock && mode() === 'touch' && e.pointerType === 'touch' && e.isTrusted && e.target === $('#cv')) d = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; }, true);
    window.addEventListener('pointermove', function (e) { if (d && e.pointerId === d.id && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.moved = true; }, true);
    window.addEventListener('pointerup', function (e) {
      if (!d || e.pointerId !== d.id) return; var g = d; d = null; if (g.moved) return;
      e.stopImmediatePropagation();
      $('#cv').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: e.pointerId, pointerType: 'touch', button: -1, buttons: 0, clientX: e.clientX, clientY: e.clientY }));
    }, true);
  })();

  function buildTouch() {
    if ($('#aktTop')) return;
    var top = h('div', '', ''); top.id = 'aktTop';
    top.innerHTML =
      '<button type="button" id="aktMenuBtn" class="akt-ib" aria-label="Menu">' + svg('menu', 22) + '</button>' +
      '<button type="button" id="aktDoc"><span class="nm">Untitled</span>' + svg('chev', 14) + '</button>' +
      '<button type="button" id="aktWs"><span>Design</span>' + svg('chev', 14) + '</button>' +
      '<div id="aktSub" role="tablist"></div><span class="akt-sp"></span>' +
      '<button type="button" class="akt-ib" data-p="tb-undo" aria-label="Undo">' + svg('undo', 20) + '</button>' +
      '<button type="button" class="akt-ib" data-p="tb-redo" aria-label="Redo">' + svg('redo', 20) + '</button>' +
      '<button type="button" class="akt-ib akt-dsg" id="aktDesigners" aria-label="Designers" title="Designers: Stair Studio, cabinets, jigs, templates…">' + svg('stairs', 20) + '<span>Designers</span></button>' +
      '<button type="button" class="akt-ib" id="aktSearch" aria-label="Search commands">' + svg('search', 20) + '</button>' +
      '<button type="button" class="akt-ib" id="aktFocus" aria-label="Focus: hide the tools">' + svg('focus', 20) + '</button>';
    body.appendChild(top);
    $('#aktMenuBtn').addEventListener('click', drawer);
    $('#aktDoc').addEventListener('click', docs);
    $('#aktWs').addEventListener('click', function () {
      openSheet('Workspace', function (sc) { $$('#wsPills button[data-ws]').forEach(function (b) { var c = h('button', 'akp-mi', '<span>' + b.textContent.trim() + '</span>' + (b.classList.contains('on') ? '<i class="on"></i>' : '')); c.type = 'button'; c.addEventListener('click', function () { closeSheet(); press(b); }); sc.appendChild(c); }); }, 'left');
    });
    $$('#aktTop [data-p]').forEach(function (b) { b.addEventListener('click', function () { press(b.dataset.p); }); });
    $('#aktDesigners', top).addEventListener('click', openDesigners);
    $('#aktSearch').addEventListener('click', function () { var t = x855(/^Search/)(); if (t) press(t, $('#aktSearch')); });
    $('#aktFocus').addEventListener('click', function () { body.classList.toggle('akt-focus'); setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30); });

    var rail = h('nav', '', ''); rail.id = 'aktRail'; rail.setAttribute('aria-label', 'Tools'); body.appendChild(rail);
    var subP = h('div', '', ''); subP.id = 'aktSubP'; body.appendChild(subP);   // phone: workspace + sub-tabs above the bottom bar

    var fab = h('div', '', ''); fab.id = 'aktFab';
    fab.innerHTML =
      '<button type="button" class="akt-fb" data-k="multi" aria-label="Multi-select">' + svg('multi', 20) + '<span>Multi</span></button>' +
      '<button type="button" class="akt-fb" data-k="lock" aria-label="Navigation lock">' + svg('lock', 20) + '<span>Lock</span></button>' +
      '<button type="button" class="akt-fb" data-v="fit" aria-label="Fit all">' + svg('fit', 20) + '<span>Fit</span></button>' +
      '<button type="button" class="akt-fb" data-v="home" aria-label="Home view">' + svg('home', 20) + '<span>Home</span></button>';
    var left = h('div', '', ''); left.id = 'aktFabL';
    left.innerHTML =
      '<button type="button" class="akt-fb" data-s="tree" aria-label="Browser">' + svg('tree', 20) + '<span>Browser</span></button>' +
      '<button type="button" class="akt-fb" data-s="hist" aria-label="History timeline">' + svg('hist', 20) + '<span>History</span></button>' +
      '<button type="button" class="akt-fb" data-s="props" aria-label="Properties">' + svg('props', 20) + '<span>Properties</span></button>';
    var vp = $('#viewport'); (vp || body).appendChild(fab); (vp || body).appendChild(left);
    $$('[data-k]', fab).forEach(function (b) { b.addEventListener('click', function () { setFlag(b.dataset.k, !flags[b.dataset.k]); }); });
    $('[data-v="fit"]', fab).addEventListener('click', function () { var t = vb(/^Fit all/)(); if (t) press(t); });
    $('[data-v="home"]', fab).addEventListener('click', function () { var t = vb(/^Home/)(); if (t) press(t); });
    $('[data-s="tree"]', left).addEventListener('click', function () { panel('left'); });
    $('[data-s="props"]', left).addEventListener('click', function () { panel('right'); });
    $('[data-s="hist"]', left).addEventListener('click', function () { var on = toggleTimeline(); this.classList.toggle('on', on); });
    if (flags.lock) setFlag('lock', true);
    // tapping the model closes an open sheet panel on a phone, so the model is never trapped behind it
    window.addEventListener('pointerdown', function (e) { if (mode() === 'touch' && body.classList.contains('akt-phone') && e.target === $('#cv')) { body.classList.remove('akt-lo', 'akt-ro'); syncFab(); } }, true);
  }
  function panel(side) {
    var cls = side === 'left' ? 'akt-lo' : 'akt-ro', other = side === 'left' ? 'akt-ro' : 'akt-lo';
    var on = !body.classList.contains(cls); body.classList.toggle(cls, on);
    if (on && (body.classList.contains('akt-phone') || innerWidth < 940)) body.classList.remove(other);   // narrow screens: one panel at a time, so the model and the controls keep room
    syncFab(); setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30);
  }
  function syncFab() {
    var a = $('#aktFabL [data-s="tree"]'), b = $('#aktFabL [data-s="props"]'), c = $('#aktFabL [data-s="hist"]');
    if (a) a.classList.toggle('on', body.classList.contains('akt-lo'));
    if (b) b.classList.toggle('on', body.classList.contains('akt-ro'));
    if (c) c.classList.toggle('on', body.classList.contains('x81-tl'));
  }

  // tool rail: a mirror of the ribbon groups of the current workspace + sub-tab
  var railSig = '';
  function renderRail() {
    var rail = $('#aktRail'); if (!rail) return;
    var shown = function (el) { return getComputedStyle(el).display !== 'none' && !el.hidden; };   // the ribbon's own hiding (folded groups, menus)
    var groups = $$('#toolbar .grp').filter(shown).map(function (g) {
      var lab = ($('.glabel', g) || {}).textContent || '';
      var btns = $$('.gbody > .tbtn', g).filter(function (b) { return b.id && shown(b); });
      return { lab: lab.trim(), btns: btns };
    }).filter(function (g) { return g.btns.length; });
    var sig = groups.map(function (g) { return g.lab + ':' + g.btns.map(function (b) { return b.id + (b.classList.contains('on') ? '*' : ''); }).join(','); }).join('|');
    if (sig === railSig) return; railSig = sig;
    rail.innerHTML = ''; closeFly();
    /* one button per group; a group opens its tools beside the rail, and a tool with ▸ opens its own options
       beside that (a dropdown within a dropdown), so the rail never has to scroll */
    groups.forEach(function (g) {
      if (g.btns.length === 1) { rail.appendChild(toolBtn(g.btns[0], 'akt-tb')); return; }
      var act = g.btns.filter(function (s) { return s.classList.contains('on'); })[0];
      var b = h('button', 'akt-tb akt-grpb' + (act ? ' on' : ''));
      b.type = 'button'; b.title = g.lab; b.dataset.grp = g.lab; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
      var ic = $('svg', act || g.btns[0]);
      b.innerHTML = (ic ? ic.outerHTML : '') + '<span>' + cap(g.lab) + ' <i class="akt-more">▸</i></span>';
      b.addEventListener('click', function () { if (fly && fly.dataset.grp === g.lab) closeFly(); else openFly(g, b); });
      rail.appendChild(b);
    });
  }
  function cap(s) { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function toolBtn(src, cls) {
    var label = (($('span', src) || {}).textContent || src.title || '').trim(), more = /▾\s*$/.test(label);
    var b = h('button', cls + (src.classList.contains('on') ? ' on' : ''));
    b.type = 'button'; b.title = src.title || label; b.dataset.src = src.id;
    var ic = $('svg', src); b.innerHTML = (ic ? ic.outerHTML : '') + '<span>' + label.replace(/\s*▾\s*$/, '') + (more ? ' <i class="akt-more">' + (cls === 'akt-tb' ? '▾' : '▸') + '</i>' : '') + '</span>';
    b.addEventListener('click', function () {
      if (more) { $$('.akt-ft.open', fly || document).forEach(function (x) { x.classList.remove('open'); }); b.classList.add('open'); press(src, b); }
      else { closeFly(); press(src, b); }
    });
    return b;
  }
  var fly = null;
  function closeFly() {
    if (!fly) return; var gb = $('#aktRail .akt-grpb[aria-expanded="true"]'); if (gb) gb.setAttribute('aria-expanded', 'false');
    fly.remove(); fly = null;
  }
  function openFly(g, anchor) {
    closeFly(); try { var up = $('.uni-pop'); if (up && up.offsetWidth) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) { /* ignore */ }
    fly = h('div', 'akt-fly'); fly.id = 'aktFly'; fly.dataset.grp = g.lab; fly.setAttribute('role', 'menu');
    fly.appendChild(h('div', 'akt-fly-h', cap(g.lab)));
    g.btns.forEach(function (src) { fly.appendChild(toolBtn(src, 'akt-ft')); });
    body.appendChild(fly); anchor.setAttribute('aria-expanded', 'true');
    var r = anchor.getBoundingClientRect(), w = fly.offsetWidth, hh = fly.offsetHeight;
    if (body.classList.contains('akt-phone')) { fly.style.left = Math.max(6, Math.min(r.left, innerWidth - w - 6)) + 'px'; fly.style.bottom = (innerHeight - r.top + 6) + 'px'; fly.style.maxHeight = (r.top - 12) + 'px'; }
    else { var top = Math.max(8, Math.min(r.top - 8, innerHeight - hh - 8)); fly.style.left = (r.right + 6) + 'px'; fly.style.top = top + 'px'; fly.style.maxHeight = (innerHeight - top - 8) + 'px'; }
  }
  /* close the tool list on a tap elsewhere, or once a choice in its options was made */
  document.addEventListener('pointerdown', function (e) {
    if (!fly) return; var t = e.target;
    if (fly.contains(t) || (t.closest && (t.closest('.uni-pop') || t.closest('#aktRail .akt-grpb')))) return;
    closeFly();
  }, true);
  document.addEventListener('click', function (e) { if (fly && e.target.closest && e.target.closest('.uni-pop') && e.target.closest('button,[role="menuitem"],.it,li')) setTimeout(closeFly, 0); }, true);
  document.addEventListener('keydown', function (e) { if (fly && e.key === 'Escape') closeFly(); }, true);
  function renderTop() {
    var on = $('#wsPills button.on'), ws = $('#aktWs span'); if (ws && on) ws.textContent = on.textContent.trim();
    var nm = $('#x8tabs .x8t.on .nm'), d = $('#aktDoc .nm'); if (d && nm) d.textContent = nm.textContent.trim();
    var subs = $$('#wsCtx .s button[data-sub]');
    var sig = subs.map(function (b) { return b.dataset.sub + (b.classList.contains('on') ? '*' : ''); }).join(',') + '|' + (on ? on.dataset.ws : '');
    [$('#aktSub'), $('#aktSubP')].forEach(function (box, i) {
      if (!box || box.dataset.sig === sig) return; box.dataset.sig = sig; box.innerHTML = '';
      if (i === 1) { var w = h('button', 'akt-chip ws', (on ? on.textContent.trim() : 'Design') + ' ▾'); w.type = 'button'; w.addEventListener('click', function () { $('#aktWs').click(); }); box.appendChild(w); }
      subs.forEach(function (b) { var c = h('button', 'akt-chip' + (b.classList.contains('on') ? ' on' : ''), b.textContent.trim()); c.type = 'button'; c.setAttribute('role', 'tab'); c.addEventListener('click', function () { press(b); }); box.appendChild(c); });
    });
  }

  /* ---------- keeping in step with the app ---------- */
  var pend = 0;
  function sync() {
    pend = 0;
    var m = mode();
    body.classList.toggle('akp', m === 'simple');
    if (m === 'simple') buildSimple();
    if (m === 'touch') {
      buildTouch(); renderTop(); renderRail(); syncFab();
      var phone = innerWidth < 700;                       // portrait phone: bottom bar; landscape phone keeps the side rail
      body.classList.toggle('akt-short', !phone && innerHeight < 520);
      if (body.classList.contains('akt-phone') !== phone) { body.classList.toggle('akt-phone', phone); railSig = ''; renderRail(); setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30); }
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);          // a page panned by a focus jump snaps back
      var skt = !!(window.PRISM && window.PRISM.st && window.PRISM.st.sketching);
      if (body.classList.contains('akt-sk') !== skt) { body.classList.toggle('akt-sk', skt); setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30); }
    }
  }
  var later = function () { if (!pend) pend = requestAnimationFrame(sync); };
  function start() {
    new MutationObserver(later).observe(body, { attributes: true, attributeFilter: ['class'] });
    var top = $('#top'); if (top) new MutationObserver(later).observe(top, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', later);
    setInterval(later, 1000);
    sync();
  }
  if (document.readyState === 'complete') setTimeout(start, 0); else window.addEventListener('load', function () { setTimeout(start, 0); });
  window.AAKAR_SHELL = { press: press, menus: MENUS, flags: flags, setFlag: setFlag, panel: panel };
})();
