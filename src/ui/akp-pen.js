/* Aakar · pen and touch input (Android tablets and phones)
 *
 * One gesture grammar for pen and finger, after the native CAD apps on Android (Onshape, Materializr):
 *   tap = select                 drag = orbit (sketcher: draw / move as the tool says)
 *   double tap = double-click    long press = right-click menu
 *   pen barrel button: tap = right-click menu, drag = right-drag (orbit in 3D, pan in a sketch)
 *   eraser end: never draws; in a sketch a tap erases the item under it
 *   two fingers = pan / pinch (unchanged), palm rejection while the pen is near
 *
 * Why this file exists: on Android, Chrome sends the pen through the touch pipeline (no hover-driven
 * mouse events, no native right-click, no reliable dblclick), but Aakar's touch fixes were written for
 * pointerType === 'touch' only, so the pen fell between the two: it behaved like a mouse that could not
 * right-click, double-click or hold still.
 */
(function () {
  'use strict';
  if (window.__akpPen) return; window.__akpPen = 1;

  var LONG_MS = 500;            // Android long-press timeout
  var DBL_MS = 300, DBL_MIN = 40; // Android double-tap timeout / minimum
  var SLOP = 10;                // CSS px a press may wander and still be a tap
  var DBL_SLOP = 24;            // second tap must land this close to the first
  var PALM_MS = 900;            // fingers are ignored this long after the pen was seen

  // loaded at the top of <head>: its window listeners must run before the app's (which stop some pen events)
  var root = document.documentElement, lastPen = 0, seenPen = false;
  var now = function () { return performance.now(); };
  var cv3 = function () { return document.getElementById('cv'); };
  var skCanvas = function (el) { return el && el.closest ? el.closest('canvas.sk-cv') : null; };
  var isCanvas = function (el) { return el && (el === cv3() || !!skCanvas(el)); };
  var ours = new WeakSet();     // events this file dispatched
  function fire(target, type, o, Ctor) {
    var ev = new (Ctor || PointerEvent)(type, Object.assign({ bubbles: true, cancelable: true, composed: true, view: window }, o));
    ours.add(ev); target.dispatchEvent(ev); return ev;
  }
  function vibrate() { try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) { /* ignore */ } }
  function penSeen() {
    lastPen = now();
    if (!seenPen) { seenPen = true; root.classList.add('akp-pen'); }
  }

  /* ---- 0. pointer position for code that only listened to mousemove ---- */
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') return;
    window.__lastPtr = { x: e.clientX, y: e.clientY }; window.__lastMouse = [e.clientX, e.clientY];
    if (e.pointerType === 'pen') penSeen();
  }, true);

  /* ---- 1. palm rejection that does not depend on touch mode being detected ---- */
  var touches = new Map();      // active finger pointerId -> target
  var dead = new Set();         // finger pointers we cancelled: swallow the rest of their stream
  window.addEventListener('pointerdown', function (e) {
    if (!e.isTrusted || ours.has(e)) return;
    if (e.pointerType === 'pen') {
      penSeen();
      // a palm that landed just before the pen: cancel it so the app does not see two pointers (pinch)
      touches.forEach(function (t, id) {
        dead.add(id);
        fire(t, 'pointercancel', { pointerId: id, pointerType: 'touch', isPrimary: false, button: -1, buttons: 0 });
      });
      touches.clear();
      return;
    }
    if (e.pointerType !== 'touch') return;
    if (seenPen && now() - lastPen < PALM_MS && isCanvas(e.target)) { dead.add(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (isCanvas(e.target)) touches.set(e.pointerId, e.target);   // only fingers on the model / sketch count as a palm
  }, true);
  ['pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (ours.has(e) || e.pointerType !== 'touch') return;
      if (type !== 'pointermove') touches.delete(e.pointerId);
      if (dead.has(e.pointerId)) { if (type !== 'pointermove') dead.delete(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
  });
  // a finger long-press that started under the palm must not open a menu while the pen is drawing
  function penBusy() { return pen !== null || now() - lastPen < 250; }
  window.addEventListener('pointerdown', function (e) {
    if (e.isTrusted || ours.has(e) || e.pointerType !== 'mouse' || e.button !== 2 || !penBusy() || !isCanvas(e.target)) return;
    e.stopImmediatePropagation(); e.preventDefault(); swallowSynthUntil = now() + 60;
  }, true);
  var swallowSynthUntil = 0;
  ['pointerup', 'contextmenu'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (e.isTrusted || ours.has(e) || now() > swallowSynthUntil) return;
      e.stopImmediatePropagation(); e.preventDefault();
    }, true);
  });

  /* ---- 2. the pen itself ---- */
  var pen = null;               // the pen stroke in progress
  var lastTap = null;           // for double tap
  var nativeDbl = 0;
  window.addEventListener('dblclick', function (e) { if (e.isTrusted) nativeDbl = now(); }, true);
  function swallowClick() {
    var sw = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', sw, true); setTimeout(function () { window.removeEventListener('click', sw, true); }, 700);
  }

  function longPress(p) {
    p.lp = null; if (p.moved || p.done) return;
    var t = p.target, x = p.x, y = p.y, id = p.id;
    var sk = skCanvas(t), c = sk || (t === cv3() ? t : null);
    if (!c) {                                   // anywhere else (lists, the tree): the browser's own right-click
      p.done = true; vibrate(); fire(t, 'contextmenu', { clientX: x, clientY: y, button: 2, buttons: 0 }, MouseEvent); swallowClick(); return;
    }
    p.done = true; vibrate();
    var o = { clientX: x, clientY: y, pointerId: id, pointerType: 'mouse', isPrimary: true };
    if (sk) {
      // finish the press as a click first (selects what is under the pen), then right-click for its menu
      fire(c, 'pointerup', Object.assign({}, o, { pointerType: 'pen', button: 0, buttons: 0 }));
      rightClick(c, o);
    } else {
      // a whole right-click, as a mouse makes it (the 3D menu listens to mousedown / mouseup), then select what is under the pen
      window.__xfCtx = false;
      rightClick(c, o);
      if (!window.__xfCtx && !document.querySelector('.x81menu')) {
        fire(c, 'pointerdown', Object.assign({}, o, { button: 0, buttons: 1, shiftKey: true }));
        fire(c, 'pointerup', Object.assign({}, o, { button: 0, buttons: 0, shiftKey: true }));
      }
    }
    swallowClick();
  }

  // pointerdown, mousedown, pointerup, mouseup, contextmenu with the right button: what a real right-click sends
  function rightClick(c, o) {
    var d = Object.assign({}, o, { button: 2, buttons: 2 }), u = Object.assign({}, o, { button: 2, buttons: 0 });
    fire(c, 'pointerdown', d); fire(c, 'mousedown', d, MouseEvent);
    fire(c, 'pointerup', u); fire(c, 'mouseup', u, MouseEvent);
    fire(c, 'contextmenu', u, MouseEvent);
  }

  // a copy of a trusted pen event, re-sent with other buttons (barrel button = right button)
  function resend(e, type, button, buttons) {
    var o = { clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, pointerId: e.pointerId, pointerType: 'pen', isPrimary: true,
      pressure: e.pressure, tiltX: e.tiltX, tiltY: e.tiltY, button: button, buttons: buttons, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey };
    var t = (pen && pen.capture) || e.target;
    fire(t, type, o);
  }

  window.addEventListener('pointerdown', function (e) {
    if (!e.isTrusted || ours.has(e) || e.pointerType !== 'pen') return;
    var eraser = e.button === 5 || (e.buttons & 32) !== 0;
    var barrel = !eraser && e.button === 0 && (e.buttons & 2) !== 0;
    pen = { id: e.pointerId, target: e.target, x: e.clientX, y: e.clientY, t: now(), moved: false, done: false, eraser: eraser, barrel: barrel, lp: null, capture: null };
    if (eraser) {                                // the eraser never draws or orbits
      e.stopImmediatePropagation(); e.preventDefault();
      return;
    }
    if (barrel) { startBarrel(e); return; }      // Android reports the barrel button as buttons & 2 with button 0: make it a right press
    // long press = menu; in a sketch only with the Select tool, so a pause before drawing never opens a menu
    var skSel = !skCanvas(e.target) || !!document.querySelector('.sk-btn.on[data-tool="select"]');
    if (e.button === 0 && skSel) pen.lp = setTimeout(function () { if (pen) longPress(pen); }, LONG_MS);
  }, true);

  function startBarrel(e) {
    e.stopImmediatePropagation(); e.preventDefault();
    if (!pen) pen = { id: e.pointerId, target: e.target, x: e.clientX, y: e.clientY, t: now(), moved: false, done: false, eraser: false, barrel: true, lp: null, capture: null };
    pen.capture = isCanvas(e.target) ? e.target : null;
    resend(e, 'pointerdown', 2, 2);
  }
  window.addEventListener('pointermove', function (e) {
    // the tip touching while the barrel button is held can arrive as a chorded button change (a move with button 0)
    if (!pen && e.isTrusted && !ours.has(e) && e.pointerType === 'pen' && e.button === 0 && (e.buttons & 3) === 3) { startBarrel(e); return; }
    if (!e.isTrusted || ours.has(e) || e.pointerType !== 'pen' || !pen || e.pointerId !== pen.id) return;
    if (!pen.moved && Math.hypot(e.clientX - pen.x, e.clientY - pen.y) > SLOP) { pen.moved = true; if (pen.lp) { clearTimeout(pen.lp); pen.lp = null; } }
    if (pen.eraser) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (pen.done) { e.stopImmediatePropagation(); return; }         // after a long-press menu the pen only holds position
    if (pen.barrel) { e.stopImmediatePropagation(); resend(e, 'pointermove', -1, 2); }
  }, true);

  function endPen(e) {
    if (!e.isTrusted || ours.has(e) || e.pointerType !== 'pen' || !pen || e.pointerId !== pen.id) return;
    var p = pen; pen = null; if (p.lp) clearTimeout(p.lp);
    if (p.eraser) {
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.type === 'pointerup' && !p.moved) erase(p);
      return;
    }
    if (p.barrel) { e.stopImmediatePropagation(); resend(e, e.type, 2, 0); return; }
    if (p.done) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.type !== 'pointerup' || p.moved) { lastTap = null; return; }
    // double tap -> dblclick, unless the browser already sent one
    var t = now(), gap = lastTap ? p.t - lastTap.t : -1;   // Android: from the first lift to the second press
    if (lastTap && gap >= DBL_MIN && gap <= DBL_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) <= DBL_SLOP) {
      var x = p.x, y = p.y; lastTap = null;
      setTimeout(function () {
        if (now() - nativeDbl < 400) return;
        var el = document.elementFromPoint(x, y); if (!el) return;
        fire(el, 'dblclick', { clientX: x, clientY: y, button: 0, buttons: 0, detail: 2 }, MouseEvent);
      }, 60);
    } else lastTap = { t: t, x: p.x, y: p.y };
  }
  window.addEventListener('pointerup', endPen, true);
  window.addEventListener('pointercancel', endPen, true);

  // eraser tap: in a sketch select the item under it and delete it; elsewhere nothing
  function erase(p) {
    var sk = skCanvas(p.target); if (!sk) return;
    if (!document.querySelector('.sk-btn.on[data-tool="select"]')) return;   // with a drawing tool a tap would place a point
    var o = { clientX: p.x, clientY: p.y, pointerId: p.id, pointerType: 'pen', isPrimary: true };
    fire(sk, 'pointerdown', Object.assign({}, o, { button: 0, buttons: 1 }));
    fire(sk, 'pointerup', Object.assign({}, o, { button: 0, buttons: 0 }));
    setTimeout(function () {
      try { sk.focus(); } catch (e) { /* ignore */ }
      var k = { key: 'Delete', code: 'Delete', keyCode: 46, which: 46, bubbles: true, cancelable: true };
      fire(sk, 'keydown', k, KeyboardEvent); fire(sk, 'keyup', k, KeyboardEvent);
    }, 30);
    swallowClick();
  }

  /* ---- 3. a small hover ring: Android shows no cursor for a hovering pen ---- */
  var ring = document.createElement('div'); ring.id = 'akpPenRing';
  var css = document.createElement('style');
  css.textContent = '#akpPenRing{position:fixed;left:0;top:0;width:14px;height:14px;margin:-7px 0 0 -7px;border:1.5px solid #3B82F6;border-radius:50%;pointer-events:none;z-index:2147483000;display:none;box-shadow:0 0 0 1px rgba(255,255,255,.5)}' +
    '#akpPenRing.er{border-color:#ef4444;width:22px;height:22px;margin:-11px 0 0 -11px}' +
    '.akp-pen canvas{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}';
  document.head.appendChild(css);
  var addRing = function () { if (!ring.parentNode && document.body) document.body.appendChild(ring); };
  if (document.body) addRing(); else document.addEventListener('DOMContentLoaded', addRing);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'pen') { if (ring.style.display) ring.style.display = ''; return; }
    var hover = e.buttons === 0 || e.buttons === 32;
    if (hover && isCanvas(e.target)) {
      ring.style.display = 'block'; ring.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
      ring.classList.toggle('er', (e.buttons & 32) !== 0 || e.button === 5);
    } else ring.style.display = '';
  }, true);
  ['pointerleave', 'pointerout'].forEach(function (t) { window.addEventListener(t, function (e) { if (e.pointerType === 'pen' && isCanvas(e.target)) ring.style.display = ''; }, true); });

  window.AAKAR_PEN = { get seen() { return seenPen; }, LONG_MS: LONG_MS, DBL_MS: DBL_MS };
})();
