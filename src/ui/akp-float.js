/* Aakar · touch skin: floating controls stay clear of open windows, and can be moved
 * The Orbit / Pan / Select pill and the two floating button stacks (Multi · Lock · Fit · Home and
 * Browser · History · Properties) used fixed places, so on a tablet the pill sat on top of the Properties
 * panel and tool cards. Now:
 *  - each control steps to the nearest free spot when a panel, tool card, table or help card covers it;
 *  - each control has a grip (⠿): drag it anywhere on the model; double-tap the grip to put it back.
 *    Places are remembered per orientation (portrait / landscape).
 * Only active in the Touch skin.
 */
(function () {
  'use strict';
  var body = document.body, $ = function (s, r) { return (r || document).querySelector(s); };
  var IDS = ['aakNavPill', 'aktFab', 'aktFabL'];
  var OBST = ['#left.panel', '#right.panel', '#modal:not(.hidden) .dlg', '#akmTable', '#aakFH', '#aakVC', '#akmChip', '#uxCoach', '#frmDirectPill', '.sk-dm'];
  var GAP = 8, KEY = 'aakar.akt.float.';
  var on = function () { return body.classList.contains('sk-touch') && body.classList.contains('sk-simple'); };
  var orient = function () { return innerWidth >= innerHeight ? 'land' : 'port'; };
  var user = {}, auto = {};
  function loadUser() { IDS.forEach(function (id) { try { user[id] = JSON.parse(localStorage.getItem(KEY + orient() + '.' + id) || 'null'); } catch (e) { user[id] = null; } }); }
  function saveUser(id) { try { if (user[id]) localStorage.setItem(KEY + orient() + '.' + id, JSON.stringify(user[id])); else localStorage.removeItem(KEY + orient() + '.' + id); } catch (e) { /* ignore */ } }
  var lastOrient = orient(); loadUser();

  function shown(el) {
    if (!el || !el.isConnected) return false;
    var cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2;
  }
  function inter(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }
  function grow(r, g) { return { left: r.left - g, top: r.top - g, right: r.right + g, bottom: r.bottom + g }; }
  function move(r, dx, dy) { return { left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy, width: r.width, height: r.height }; }
  function setShift(el, id) {
    var u = user[id] || { x: 0, y: 0 }, a = auto[id] || { x: 0, y: 0 };
    var v = Math.round(u.x + a.x) + 'px ' + Math.round(u.y + a.y) + 'px';
    if (el.style.getPropertyValue('translate') !== v) el.style.setProperty('translate', v, 'important');
  }
  function clearAll() { IDS.forEach(function (id) { var el = document.getElementById(id); if (el) { el.style.removeProperty('translate'); var g = $('.akt-grip', el); if (g) g.remove(); } }); }

  /* the free area: the model view, minus the bars of the touch skin */
  function bounds(el) {
    var host = el.offsetParent || $('#viewport') || body, r = host.getBoundingClientRect();
    return { left: Math.max(r.left, 0) + 4, top: Math.max(r.top, 0) + 4, right: Math.min(r.right, innerWidth) - 4, bottom: Math.min(r.bottom, innerHeight) - 4 };
  }
  function layout() {
    if (!on()) { clearAll(); return; }
    if (orient() !== lastOrient) { lastOrient = orient(); loadUser(); }
    var obs = [];
    OBST.forEach(function (s) { document.querySelectorAll(s).forEach(function (o) { if (shown(o)) obs.push(o.getBoundingClientRect()); }); });
    IDS.forEach(function (id) {
      var el = document.getElementById(id); if (!el || !shown(el)) return;
      grip(el, id);
      var a = auto[id] || { x: 0, y: 0 }, cur = el.getBoundingClientRect();
      var base = move(cur, -a.x, -a.y), B = bounds(el), mine = obs.filter(function (o) { return !(o.left >= cur.left - 1 && o.right <= cur.right + 1 && o.top >= cur.top - 1 && o.bottom <= cur.bottom + 1); });
      /* keep the user's place inside the free area */
      var fit = function (r) { return r.left >= B.left && r.right <= B.right && r.top >= B.top && r.bottom <= B.bottom; };
      var clear = function (r) { var g = grow(r, GAP - 1); return !mine.some(function (o) { return inter(g, o); }); };
      var best = null;
      if (fit(base) && clear(base)) best = { x: 0, y: 0 };
      else {
        var xs = [0, B.left - base.left, B.right - base.right], ys = [0, B.top - base.top, B.bottom - base.bottom];
        mine.forEach(function (o) { xs.push(o.left - GAP - base.right, o.right + GAP - base.left); ys.push(o.top - GAP - base.bottom, o.bottom + GAP - base.top); });
        xs.forEach(function (dx) { ys.forEach(function (dy) {
          var r = move(base, dx, dy); if (!fit(r) || !clear(r)) return;
          var cost = Math.abs(dx) + Math.abs(dy) * 1.15; if (!best || cost < best.c) best = { x: dx, y: dy, c: cost };
        }); });
        if (!best) {   // nowhere fully free (very small screen): stay on screen and on top, so it can still be tapped
          var dx = Math.min(Math.max(0, B.left - base.left), B.right - base.right), dy = Math.min(Math.max(0, B.top - base.top), B.bottom - base.bottom);
          best = { x: dx, y: dy, top: true };
        }
      }
      el.classList.toggle('akt-ontop', !!best.top);
      auto[id] = { x: best.x, y: best.y }; setShift(el, id);
      obs.push(move(base, best.x, best.y));   // the next control keeps clear of this one too
    });
  }

  /* grip: drag to move, double-tap to reset */
  function grip(el, id) {
    if ($('.akt-grip', el)) return;
    var g = document.createElement('button'); g.type = 'button'; g.className = 'akt-grip'; g.setAttribute('aria-label', 'Move (double-tap: back to its place)'); g.title = 'Drag to move · double-tap to put back';
    g.innerHTML = '<svg viewBox="0 0 12 18" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></g></svg>';
    el.insertBefore(g, el.firstChild);
    var drag = null, lastTap = 0;
    g.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var t = Date.now(); if (t - lastTap < 320) { user[id] = null; auto[id] = null; saveUser(id); setShift(el, id); layout(); lastTap = 0; return; } lastTap = t;
      var u = user[id] || { x: 0, y: 0 }, a = auto[id] || { x: 0, y: 0 };
      drag = { sx: e.clientX, sy: e.clientY, ux: u.x + a.x, uy: u.y + a.y, pid: e.pointerId };
      auto[id] = { x: 0, y: 0 }; user[id] = { x: drag.ux, y: drag.uy };
      try { g.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      el.classList.add('akt-moving');
    });
    g.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pid) return; e.preventDefault(); e.stopPropagation();
      user[id] = { x: drag.ux + e.clientX - drag.sx, y: drag.uy + e.clientY - drag.sy }; setShift(el, id);
    });
    var end = function (e) {
      if (!drag || e.pointerId !== drag.pid) return; e.stopPropagation(); drag = null; el.classList.remove('akt-moving');
      /* keep it on screen */
      var r = el.getBoundingClientRect(), B = bounds(el), u = user[id];
      if (r.left < B.left) u.x += B.left - r.left; if (r.right > B.right) u.x -= r.right - B.right;
      if (r.top < B.top) u.y += B.top - r.top; if (r.bottom > B.bottom) u.y -= r.bottom - B.bottom;
      saveUser(id); setShift(el, id); layout();
    };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  /* run when something opens, closes, moves or the screen turns */
  var queued = false;
  function soon() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; try { layout(); } catch (e) { /* ignore */ } }); }
  addEventListener('resize', soon); addEventListener('orientationchange', function () { setTimeout(soon, 250); });
  new MutationObserver(soon).observe(body, { attributes: true, attributeFilter: ['class'], childList: true });
  var watchModal = function () { var m = document.getElementById('modal'); if (m && !m.__aktW) { m.__aktW = 1; new MutationObserver(soon).observe(m, { attributes: true, subtree: true, attributeFilter: ['class', 'style'] }); } };
  setInterval(function () { if (on()) { watchModal(); layout(); } }, 600);   // sheets slide in over ~250 ms; catch the end state
  document.addEventListener('transitionend', soon, true);
  window.AAKAR_FLOAT = { layout: layout, reset: function () { IDS.forEach(function (id) { user[id] = null; auto[id] = null; saveUser(id); }); layout(); } };
})();
