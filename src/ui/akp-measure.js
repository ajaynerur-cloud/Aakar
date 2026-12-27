/* Aakar · measuring tools straight into the tool card
 *
 * REEKON T1 / T1M / T1R tapes (and any measuring tool with a Bluetooth keyboard mode) type each saved reading exactly as
 * the tool shows it — 12 3/16", 1' 2-3/8", 309.6 mm — followed by Enter, Tab or ; (the tool's "end operator").
 * This layer turns such a reading into a value of the open tool card:
 *   - the card has a target field (outlined); the next reading goes there, converted to the model's units, the preview
 *     updates, and the target moves to the next length field (as BOLDR updates a card with scanned dimensions);
 *   - with a field focused, the tape's fast keystrokes are recognised, so its Enter fills the field instead of
 *     committing the card; typing by hand is untouched;
 *   - with nothing focused, the keystrokes do not trigger shortcuts: they are collected and sent to the target field;
 *   - in any other length box (sketch dimension, inline value) the reading is tidied so the box understands it.
 * AAKAR_MEASURE.feed(textOrMM) takes a reading from anywhere else (a direct-Bluetooth driver built on REEKON's SDK).
 * Loaded first in <head>: its key listener must run before the app's shortcuts.
 */
(function () {
  'use strict';
  if (window.__akpMeasure) return; window.__akpMeasure = 1;
  var GAP = 90;          // ms between keystrokes of a tool (a tool sends one every 10–20 ms; a person types slower)
  var IDLE = 220;        // ms of quiet that ends a reading without an end key
  var cfg = { on: true, advance: true };
  try { var sv = JSON.parse(localStorage.getItem('aakar.measure') || '{}'); if (sv.on === false) cfg.on = false; if (sv.advance === false) cfg.advance = false; } catch (e) { /* ignore */ }
  function save() { try { localStorage.setItem('aakar.measure', JSON.stringify(cfg)); } catch (e) { /* ignore */ } }
  var now = function () { return performance.now(); };
  var U = function () { return window.AakarU; };
  var toast = function (m, bad) { try { if (window.PRISM && window.PRISM.toast) window.PRISM.toast(m, !!bad); } catch (e) { /* ignore */ } };

  /* ---- reading the text a tool types ---- */
  function norm(s) {
    return String(s).replace(/[″“”]/g, '"').replace(/[′‘’]/g, "'").replace(/⁄/g, '/')
      .replace(/(\d)\s*-\s*(\d+\s*\/\s*\d+)/g, '$1 $2')        // 12-3/16  ->  12 3/16 (a tape's mixed number, not a subtraction)
      .replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim();
  }
  var looks = function (s) { return /\d/.test(s) && /^[\d\s.,'"″′\/⁄\-+a-z°]{1,40}$/i.test(s); };
  function toMM(s) { var u = U(); if (!u) return NaN; var v = u.parseNum(norm(s)); return typeof v === 'number' ? v : NaN; }
  // in the card's unit; mm keeps 4 decimals, other units 8, so the value in mm survives the round trip (309.6 mm = 12.18897638 in)
  function shown(mm) { var u = U(); var v = u && u.toDisp ? u.toDisp(mm) : mm, mmUnit = !u || !u.unit || u.unit() === 'mm'; return String(+(+v).toFixed(mmUnit ? 4 : 8)); }
  function pretty(mm) { var u = U(); try { return u && u.fmt ? u.fmt(mm, 4) + (u.sym ? ' ' + u.sym() : '') : mm.toFixed(2) + ' mm'; } catch (e) { return mm.toFixed(2) + ' mm'; } }

  /* ---- the open tool card and its length fields ---- */
  var isLen = function (el) {
    if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return false;
    if (el.dataset && el.dataset.len === '1') return true;
    return !!(el.closest && el.closest('#sketcher') && /^(text|number|)$/.test(el.type) && !el.closest('.sk-search'));   // sketch dimension boxes
  };
  var sketch = function () { var a = window.AAKAR_SKMEASURE; return a && a.active && a.active() ? a : null; };
  // the Measurements table takes the reading first while it records (or re-measures a row)
  function tableTake(text) { var tb = window.AAKAR_MTABLE, mm = toMM(text); return !!(tb && isFinite(mm) && tb.take(text, mm)); }
  var tableWants = function () { var tb = window.AAKAR_MTABLE; return !!(tb && (tb.record || tb.armed)); };
  var isTyping = function (el) { return !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|color|file)$/.test(el.type))); };
  function card() {
    var m = document.getElementById('modal'); if (!m || getComputedStyle(m).display === 'none' || m.hidden) return null;
    var d = m.querySelector('.dlg'); return d && d.offsetWidth ? d : null;
  }
  var fields = function (d) { return Array.prototype.filter.call(d.querySelectorAll('input'), function (i) { return isLen(i) && i.offsetWidth > 0; }); };
  function labelOf(inp) {
    var n = inp.closest('.aakstep') || inp; for (var p = n.previousElementSibling; p; p = p.previousElementSibling) if (p.tagName === 'LABEL') return p;
    return null;
  }
  var nameOf = function (inp) { var l = labelOf(inp); return l ? (l.firstChild && l.firstChild.nodeType === 3 ? l.firstChild.textContent : l.textContent).trim().replace(/\s*\([^)]*\)\s*$/, '') : (inp.name || 'value'); };

  var target = null;
  function mark(inp) {
    if (target && target !== inp) { target.classList.remove('akm-target'); var ol = labelOf(target); if (ol) ol.classList.remove('akm-tl'); }
    target = inp || null; if (!target) return;
    target.classList.add('akm-target'); var l = labelOf(target); if (l) l.classList.add('akm-tl');
  }
  function ensureTarget() {
    var d = card(); if (!d) { if (target) mark(null); return null; }
    var fs = fields(d); if (!fs.length) { mark(null); return null; }
    if (!target || fs.indexOf(target) < 0) mark(isLen(document.activeElement) && fs.indexOf(document.activeElement) >= 0 ? document.activeElement : fs[0]);
    return target;
  }
  document.addEventListener('focusin', function (e) { var d = card(); if (d && isLen(e.target) && d.contains(e.target)) mark(e.target); }, true);
  setInterval(function () { if (cfg.on) ensureTarget(); chip(); }, 400);
  // in the sketcher: a chip saying what the next reading does, with direction buttons for drawing without a hovering pen
  var chipEl = null;
  function chip() {
    var sk = cfg.on && !card() ? sketch() : null, host = sk && document.getElementById('sketcher');
    if (!host) { if (chipEl) { chipEl.remove(); chipEl = null; } return; }
    if (!chipEl || !host.contains(chipEl)) {
      chipEl = document.createElement('div'); chipEl.id = 'akmChip';
      chipEl.innerHTML = '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4"/></svg></span><span class="tx"></span>' +
        '<span class="dirs" role="group" aria-label="Direction of the next line"><button type="button" data-d="" title="Toward the pen / mouse">Pen</button><button type="button" data-d="1,0" aria-label="Right">→</button><button type="button" data-d="0,1" aria-label="Up">↑</button><button type="button" data-d="-1,0" aria-label="Left">←</button><button type="button" data-d="0,-1" aria-label="Down">↓</button></span>';
      host.appendChild(chipEl);
      Array.prototype.forEach.call(chipEl.querySelectorAll('[data-d]'), function (b) {
        b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        b.addEventListener('click', function (e) { e.stopPropagation(); var a = sketch(); if (!a) return; a.dir = b.dataset.d ? b.dataset.d.split(',').map(Number) : null; chip(); });
      });
    }
    chipEl.querySelector('.tx').textContent = sk.next();
    var dir = sk.dir ? sk.dir.join(',') : '';
    Array.prototype.forEach.call(chipEl.querySelectorAll('[data-d]'), function (b) { b.classList.toggle('on', b.dataset.d === dir); });
    chipEl.querySelector('.dirs').style.display = /line length/.test(sk.next()) ? '' : 'none';
  }

  function fill(inp, text, focusNext) {
    var mm = toMM(text);
    if (!isFinite(mm)) { toast('Could not read the measurement “' + text + '”', true); return false; }
    inp.value = shown(mm);
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    inp.classList.remove('akm-flash'); void inp.offsetWidth; inp.classList.add('akm-flash');
    last = { name: nameOf(inp), text: text, mm: mm }; render();
    toast(nameOf(inp) + ' ← ' + norm(text) + (/mm\s*$/i.test(text) ? '' : '  =  ' + pretty(mm)));
    var d = card();
    if (cfg.advance && d) {
      var fs = fields(d), i = fs.indexOf(inp), nx = i >= 0 ? fs[i + 1] : null;
      if (nx) { mark(nx); if (focusNext) { nx.focus(); try { nx.select(); } catch (e) { /* ignore */ } } }
      else { mark(inp); if (focusNext) inp.blur(); }
    }
    return true;
  }

  /* ---- keystrokes ---- */
  var run = null;        // { el, text, t0, t, gaps: [] } the keystrokes since the last end key
  var free = null;       // a reading typed with nothing focused: { text, t, timer }
  var swallowUp = new Set();
  function burst(r, t) { return r && r.text.length >= 2 && t - r.t <= GAP * 3 && r.gaps.every(function (g) { return g <= GAP; }); }

  var mine = new WeakSet();    // keys this layer re-sends (typing that turned out not to be a tool)
  window.addEventListener('keydown', function (e) {
    if (mine.has(e) || !cfg.on || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    // when the key arrived, not when this handler ran (a live preview rebuilding can delay handlers)
    var k = e.key, t = e.timeStamp || now(), el = document.activeElement, end = k === 'Enter' || k === 'Tab' || k === ';';
    if (k === 'Shift' || k === 'CapsLock') return;
    if (isLen(el)) {
      if (k.length === 1 && !end) {
        if (run && run.el === el && t - run.t <= GAP * 4) { run.gaps.push(t - run.t); run.text += k; run.t = t; }
        else run = { el: el, text: k, t0: t, t: t, gaps: [], before: el.value };
        return;                                              // the key types into the field as usual
      }
      if (!end) { if (k !== 'Backspace') run = null; return; }
      var r = run; run = null;
      var d = card(), inCard = !!(d && d.contains(el));
      if (burst(r, t) && looks(r.text)) {                    // a tool typed this
        if (tableTake(r.text)) { e.preventDefault(); e.stopImmediatePropagation(); el.value = r.before; el.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if (inCard) { e.preventDefault(); e.stopImmediatePropagation(); fill(el, r.text, true); return; }
        el.value = norm(r.text); el.dispatchEvent(new Event('input', { bubbles: true }));   // other length box: tidy, then its Enter works
        if (k === ';') e.preventDefault();
        return;
      }
      var v = el.value, nv = norm(v);                        // typed by hand: only tidy the text (12-3/16" -> 12 3/16")
      if (nv !== v && looks(v)) { el.value = nv; el.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (isTyping(el)) return;
    var d2 = card() || (cfg.on && sketch()) || tableWants(); if (!d2) return;
    // the tool's end key can come just after the quiet-time already took the reading: it belongs to that reading
    if (!free && end && now() - freeDone < 900) { e.preventDefault(); e.stopImmediatePropagation(); freeDone = 0; return; }
    // the sketch's dimension picker takes typing itself (its own box): leave the keys to it, a reading types in as well
    if (!free && !card() && document.querySelector('#sketcher .sk-dm')) return;
    if (!free) { if (!/^[0-9.]$/.test(k)) return; free = { text: '', t: t, timer: 0, keys: [] }; }
    var info = { key: k, code: e.code, shiftKey: e.shiftKey, t: t };
    if (end) { e.preventDefault(); e.stopImmediatePropagation(); finishFree(info); return; }
    if (k.length === 1 && /[\d\s.,'"″′\/⁄\-+a-z°]/i.test(k)) {
      e.preventDefault(); e.stopImmediatePropagation(); swallowUp.add(e.code || k);
      free.text += k; free.t = t; free.keys.push(info);
      clearTimeout(free.timer); free.timer = setTimeout(function () { finishFree(null); }, IDLE);   // quiet: the reading is complete
      return;
    }
    finishFree(null);                                        // another key: what was held goes on first, then this key
  }, true);
  ['keyup', 'keypress'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (mine.has(e)) return;
      if (free || swallowUp.has(e.code || e.key)) { if (type === 'keyup') swallowUp.delete(e.code || e.key); e.stopImmediatePropagation(); }
    }, true);
  });
  var freeDone = 0;
  // the held keys came at a tool's pace (one every 10–20 ms): a reading. Otherwise a person typed them: hand them on.
  function toolPace(f, endKey) {
    if (f.keys.length < 2) return false;
    for (var i = 1; i < f.keys.length; i++) if (f.keys[i].t - f.keys[i - 1].t > GAP) return false;
    return !endKey || endKey.t - f.keys[f.keys.length - 1].t <= GAP * 3;
  }
  function replay(keys) {
    var to = document.activeElement && document.activeElement !== document.body ? document.activeElement : (document.querySelector('canvas.sk-cv') || document.body);
    keys.forEach(function (k) {
      ['keydown', 'keyup'].forEach(function (type) {
        var ev = new KeyboardEvent(type, { key: k.key, code: k.code, shiftKey: k.shiftKey, bubbles: true, cancelable: true });
        mine.add(ev); swallowUp.delete(k.code || k.key); to.dispatchEvent(ev);
      });
    });
  }
  function finishFree(endKey) {
    var f = free; free = null; if (!f) return; clearTimeout(f.timer);
    if (!toolPace(f, endKey)) { replay(endKey ? f.keys.concat([endKey]) : f.keys); return; }
    if (!endKey) freeDone = now();                           // its end key may still come: it belongs to this reading
    var txt = f.text.trim(); if (!looks(txt)) return;
    if (tableTake(txt)) return;
    var inp = ensureTarget();
    if (inp) { fill(inp, txt, false); return; }
    var sk = sketch(); if (!sk) return;
    var mm = toMM(txt); if (!isFinite(mm)) { toast('Could not read the measurement “' + txt + '”', true); return; }
    last = { name: 'sketch', text: txt, mm: mm }; render(); sk.reading(mm);
  }

  /* ---- small panel: Tools ▸ Measuring tool ---- */
  var last = null, pane = null;
  function render() {
    if (!pane) return;
    pane.querySelector('[data-on]').classList.toggle('on', cfg.on);
    pane.querySelector('[data-adv]').classList.toggle('on', cfg.advance);
    var t = ensureTarget();
    pane.querySelector('[data-tg]').textContent = t ? nameOf(t) : 'open a tool card (Box, Extrude, Fillet…)';
    pane.querySelector('[data-last]').textContent = last ? last.name + ' ← ' + norm(last.text) + '  (' + pretty(last.mm) + ')' : 'none yet';
  }
  function panel() {
    if (pane) { pane.remove(); pane = null; return; }
    pane = document.createElement('div'); pane.id = 'akmPane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', 'Measuring tool');
    pane.innerHTML =
      '<header><b>Measuring tool</b><button type="button" data-x aria-label="Close">×</button></header>' +
      '<p>Readings from a REEKON tape (T1, T1M, T1R) or any measuring tool in <b>keyboard mode</b> go straight into the open tool card: into the outlined field, then on to the next.</p>' +
      '<ol><li>On the tool, turn on Keyboard Mode and pair it with this device as a Bluetooth keyboard.</li><li>Set its end key to Enter or Tab.</li><li>Open a tool (Box, Extrude…), measure, press the tool\'s save button.</li></ol>' +
      '<p><b>In a sketch</b>: with Line, tap the start, point the pen and measure: each reading draws the next line that long, with its dimension. Rectangle: width, then height. Circle: diameter. Select a line, circle or two points and a reading sets their dimension.</p>' +
      '<button type="button" class="akm-row" data-on><span>Take readings into the card</span><i></i></button>' +
      '<button type="button" class="akm-row" data-adv><span>Move to the next field after a reading</span><i></i></button>' +
      '<div class="akm-kv"><span>Next reading goes to</span><b data-tg></b></div><div class="akm-kv"><span>Last reading</span><b data-last></b></div>' +
      '<label class="akm-try">Try it: type or paste a reading here, then Enter<input type="text" placeholder="12 3/16&quot;   or   309.6 mm" data-try></label>' +
      '<button type="button" class="akm-row" data-tbl style="margin-top:8px"><span>Measurements table: measure, name and keep readings…</span></button>';
    document.body.appendChild(pane);
    pane.querySelector('[data-x]').onclick = panel;
    pane.querySelector('[data-tbl]').onclick = function () { panel(); if (window.AAKAR_MTABLE) window.AAKAR_MTABLE.open(); };
    pane.querySelector('[data-on]').onclick = function () { cfg.on = !cfg.on; save(); render(); };
    pane.querySelector('[data-adv]').onclick = function () { cfg.advance = !cfg.advance; save(); render(); };
    pane.querySelector('[data-try]').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation();
      var v = this.value.trim(); if (!v) return; var tg = ensureTarget();
      if (tg) fill(tg, v, false); else { var mm = toMM(v); last = { name: 'test', text: v, mm: mm }; render(); toast(isFinite(mm) ? norm(v) + ' = ' + pretty(mm) : 'Could not read “' + v + '”', !isFinite(mm)); }
      this.value = '';
    });
    render();
  }

  var css = document.createElement('style');
  css.textContent =
    'input.akm-target{outline:2px solid #F59E0B!important;outline-offset:1px}' +
    'label.akm-tl::after{content:"  · next reading";color:#F59E0B;font-weight:500;font-size:11px}' +
    'input.akm-flash{animation:akmF .7s ease}@keyframes akmF{0%{background:rgba(245,158,11,.45)}100%{background:inherit}}' +
    '#akmPane{position:fixed;left:16px;top:120px;z-index:2147482500;width:min(360px,calc(100vw - 32px));max-height:calc(100vh - 96px);overflow:auto;padding:0 14px 14px;box-sizing:border-box;' +
    'background:var(--s-panel,#1F2227);color:var(--s-text,#E4E7EB);border:1px solid var(--s-border,#30353C);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.45);font:13px/1.45 Inter,"Segoe UI",system-ui,sans-serif}' +
    '#akmPane header{display:flex;justify-content:space-between;align-items:center;height:46px;font-size:14px}' +
    '#akmPane header button{width:36px;height:36px;border:0;background:none;color:inherit;font-size:22px;cursor:pointer}' +
    '#akmPane p,#akmPane ol{margin:0 0 10px;color:var(--s-text2,#A9B1BB)}#akmPane ol{padding-left:18px}' +
    '#akmPane .akm-row{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:40px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}' +
    '#akmPane .akm-row i{flex:none;position:relative;width:34px;height:20px;border-radius:10px;background:var(--s-border,#30353C)}' +
    '#akmPane .akm-row i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}' +
    '#akmPane .akm-row.on i{background:var(--s-acc,#3B82F6)}#akmPane .akm-row.on i::after{left:16px}' +
    '#akmPane .akm-kv{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--s-border,#30353C)}#akmPane .akm-kv span{color:var(--s-text3,#8C95A0)}#akmPane .akm-kv b{font-weight:500;text-align:right}' +
    '#akmPane .akm-try{display:block;margin-top:10px;color:var(--s-text3,#8C95A0);font-size:12px}' +
    '#akmChip{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:8px;max-width:calc(100% - 24px);padding:5px 6px 5px 10px;border-radius:18px;background:rgba(31,34,39,.94);border:1px solid #F59E0B;color:#F3F4F6;font:500 12.5px Inter,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.3);pointer-events:auto}' +
    '#akmChip .ic{color:#F59E0B;display:flex}#akmChip .tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#akmChip .dirs{display:flex;gap:2px;margin-left:4px}#akmChip .dirs button{min-width:34px;height:30px;border:1px solid #3A4049;border-radius:8px;background:#272B31;color:#D1D5DB;font:500 13px Inter,system-ui,sans-serif;cursor:pointer}' +
    '#akmChip .dirs button.on{background:#F59E0B;border-color:#F59E0B;color:#1A1205}' +
    '#akmPane .akm-try input{display:block;width:100%;box-sizing:border-box;margin-top:6px;height:38px;padding:0 10px;border:1px solid var(--s-border,#30353C);border-radius:8px;background:var(--s-panel2,#272B31);color:inherit;font:14px "JetBrains Mono",ui-monospace,monospace}';
  (document.head || document.documentElement).appendChild(css);

  window.AAKAR_MEASURE = {
    panel: panel, get on() { return cfg.on; }, set on(v) { cfg.on = !!v; save(); render(); },
    // a reading from a direct connection (REEKON SDK, BOLDR, another app): text as shown on the tool, or a number in mm
    feed: function (r) {
      var txt = typeof r === 'number' ? r + ' mm' : String(r); if (tableTake(txt)) return true;
      var inp = ensureTarget(); if (inp) return fill(inp, txt, false);
      var sk = sketch(), mm = toMM(txt); if (!sk || !isFinite(mm)) return false; last = { name: 'sketch', text: txt, mm: mm }; render(); return sk.reading(mm);
    },
    parse: function (s) { return toMM(s); }, norm: norm, shown: shown,
    // the field the next value goes to; after(inp): move it on to the length field after inp (as after a reading)
    setTarget: function (inp) { if (isLen(inp)) { mark(inp); render(); } },
    after: function (inp) { var d = card(); if (!d) return null; var fs = fields(d), nx = fs[fs.indexOf(inp) + 1]; mark(nx || inp); render(); return nx || null; }
  };
})();
