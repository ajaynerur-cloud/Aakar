/* Aakar · Measurements table
 *
 * Measure once, use anywhere. Each measurement is a named row (Wall_A = 3 050 mm, as measured: 10' 0-1/8") stored in the
 * project as a parameter (doc.settings.params, tagged "meas"), so it is saved with the file, shows in Analyse ▸ Parameters
 * and can be used by name:
 *   - Record: with the table recording, each tape reading becomes the next row (or replaces the row being re-measured);
 *   - in a tool card's length field type the name (Wall_A): the value goes in and the new feature stays linked to it;
 *     change the measurement later (re-measure or edit) and the model rebuilds;
 *   - Use: puts a row's value into the open card's outlined field, or into the sketch (draws / dimensions like a reading);
 *   - Dimensions panel (after a sketch is finished): =Wall_A links a sketch dimension, as for any parameter.
 */
(function () {
  'use strict';
  if (window.AAKAR_MTABLE) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var P = function () { return window.PRISM; };
  var U = function () { return window.AakarU; };
  var toast = function (m, bad) { try { P().toast(m, !!bad); } catch (e) { /* ignore */ } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fmt = function (mm) { var u = U(); try { return u ? u.fmt(mm) : String(+mm.toFixed(3)); } catch (e) { return String(+mm.toFixed(3)); } };
  var sym = function () { var u = U(); try { return u && u.sym ? u.sym() : 'mm'; } catch (e) { return 'mm'; } };
  var cfg = { record: false, log: false, next: 'M1' };
  try { var sv = JSON.parse(localStorage.getItem('aakar.mtable') || '{}'); cfg.log = !!sv.log; if (sv.next) cfg.next = sv.next; } catch (e) { /* ignore */ }
  function save() { try { localStorage.setItem('aakar.mtable', JSON.stringify({ log: cfg.log, next: cfg.next })); } catch (e) { /* ignore */ } }

  /* ---- the rows: parameters of the open project tagged as measurements ---- */
  function params() { var st = P() && P().st; if (!st || !st.doc) return []; st.doc.settings = st.doc.settings || {}; st.doc.settings.params = st.doc.settings.params || []; return st.doc.settings.params; }
  var rows = function () { return params().filter(function (q) { return q && q.meas; }); };
  var find = function (name) { var n = String(name || '').trim().replace(/^=/, '').trim(); return n ? params().filter(function (q) { return q.meas && q.name === n; })[0] || null : null; };
  var valOf = function (q) { var v = parseFloat(q.expr); return isFinite(v) ? v : NaN; };
  function cleanName(s) { var n = String(s || '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); if (!n) return ''; if (/^\d/.test(n)) n = 'M' + n; return n; }
  function taken(n) { return params().some(function (q) { return q.name === n; }); }
  function bump(n) {                                   // M1 -> M2, Wall_A -> Wall_B, Wall_Z -> Wall_AA, Room -> Room_2
    var m = /^(.*?)(\d+)$/.exec(n); if (m) return m[1] + (+m[2] + 1);
    m = /^(.*_)([A-Z]+)$/.exec(n);
    if (m) { var s = m[2].split(''), i = s.length - 1; while (i >= 0 && s[i] === 'Z') { s[i] = 'A'; i--; } if (i < 0) s.unshift('A'); else s[i] = String.fromCharCode(s[i].charCodeAt(0) + 1); return m[1] + s.join(''); }
    return n + '_2';
  }
  function freeName(n) { n = cleanName(n) || 'M1'; var g = 0; while (taken(n) && g++ < 500) n = bump(n); return n; }
  function usersOf(name) {
    var st = P() && P().st, re = new RegExp('\\b' + name + '\\b'), out = [];
    if (st && st.doc) st.doc.features.forEach(function (f) { var ex = f.params && f.params.__exprs; if (ex && Object.keys(ex).some(function (k) { return re.test(ex[k]); })) out.push(f.name); });
    params().forEach(function (q) { if (q.name !== name && re.test(q.expr)) out.push('= ' + q.name); });
    return out;
  }
  function rebuildIfUsed(name) { if (usersOf(name).length) { try { P().regenerate(); } catch (e) { console.error(e); } } }

  var armed = null;      // name of the row the next reading replaces
  function add(text, mm, name) {
    try { P().pushUndo(); } catch (e) { /* ignore */ }
    var n = freeName(name || cfg.next), q = { name: n, expr: String(+mm.toFixed(6)), meas: { raw: String(text), t: new Date().toISOString() } };
    params().push(q); cfg.next = freeName(bump(n)); save();
    toast(n + ' = ' + fmt(mm) + ' ' + sym() + ' saved in the table'); render(); return q;
  }
  function setVal(q, mm, raw) {
    try { P().pushUndo(); } catch (e) { /* ignore */ }
    q.expr = String(+mm.toFixed(6)); q.meas = q.meas || {}; if (raw != null) q.meas.raw = String(raw); q.meas.t = new Date().toISOString();
    rebuildIfUsed(q.name); render();
  }
  // called by the measuring layer before a reading goes to a card or sketch: true = the table took it
  function take(text, mm) {
    if (!isFinite(mm)) return false;
    if (armed) { var q = find(armed); armed = null; if (q) { setVal(q, mm, text); toast(q.name + ' re-measured: ' + fmt(mm) + ' ' + sym()); return true; } }
    if (cfg.record) { add(text, mm); return true; }
    if (cfg.log) add(text, mm);       // keep a copy, and let the reading go on to the card / sketch
    return false;
  }

  /* ---- names typed into length fields: the value goes in; in a tool card the new feature stays linked ---- */
  var links = {}, featsBefore = null;          // field name -> measurement name, for the card being filled
  var isLen = function (el) { return !!el && el.tagName === 'INPUT' && ((el.dataset && el.dataset.len === '1') || !!(el.closest && el.closest('#sketcher'))) && !el.closest('#akmTable'); };
  var card = function () { var m = document.getElementById('modal'); if (!m || m.classList.contains('hidden') || getComputedStyle(m).display === 'none') return null; var d = m.querySelector('.dlg'); return d && d.offsetWidth ? d : null; };
  function resolveIn(el) {
    var v = el.value.trim(), q = /^=?\s*[A-Za-z_]\w*$/.test(v) ? find(v) : null; if (!q) return false;
    var mm = valOf(q); if (!isFinite(mm)) return false;
    var u = U(); el.value = (window.AAKAR_MEASURE && window.AAKAR_MEASURE.shown ? window.AAKAR_MEASURE.shown(mm) : String(+(+(u && u.toDisp ? u.toDisp(mm) : mm)).toFixed(8)));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    var d = card(); if (d && d.contains(el) && el.name) {
      links[el.name] = q.name; el.title = '= ' + q.name + ' (linked to the measurement)'; el.classList.add('akt-linked');
      if (window.AAKAR_MEASURE && window.AAKAR_MEASURE.after) window.AAKAR_MEASURE.after(el);   // the next value goes to the next field
    }
    toast(q.name + ' → ' + fmt(mm) + ' ' + sym()); return true;
  }
  window.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === 'Tab') && isLen(e.target)) resolveIn(e.target); }, true);
  // leaving a card field also takes the name (sketch boxes only on Enter: their names are not always lengths)
  window.addEventListener('focusout', function (e) { var el = e.target; if (isLen(el) && el.dataset && el.dataset.len === '1' && resolveIn(el)) el.dispatchEvent(new Event('change', { bubbles: true })); }, true);
  // a value typed by hand over a linked field unlinks it
  window.addEventListener('input', function (e) { var el = e.target; if (e.isTrusted && el && el.name && links[el.name] && card() && card().contains(el)) { delete links[el.name]; el.classList.remove('akt-linked'); el.title = ''; } }, true);
  // card opened / closed: after the card made a feature, link its values to the measurements used
  var wasOpen = false;
  setInterval(function () {
    var open = !!card(), st = P() && P().st;
    if (open && !wasOpen) { links = {}; featsBefore = st && st.doc ? st.doc.features.map(function (f) { return f.id; }) : null; }
    if (!open && wasOpen) {
      var L = links, before = featsBefore; links = {}; featsBefore = null;
      if (Object.keys(L).length && st && st.doc && before) setTimeout(function () {
        var nf = st.doc.features.filter(function (f) { return before.indexOf(f.id) < 0; }).pop(); if (!nf || !nf.params) return;
        var done = [];
        Object.keys(L).forEach(function (k) { if (typeof nf.params[k] === 'number') { nf.params.__exprs = nf.params.__exprs || {}; nf.params.__exprs[k] = L[k]; done.push(k + ' = ' + L[k]); } });
        if (done.length) { try { P().refreshPanels(); } catch (e0) { /* ignore */ } toast(nf.name + ': ' + done.join(', ') + ' (linked)'); render(); }
      }, 350);
    }
    wasOpen = open;
  }, 250);

  /* ---- Use: a row's value into the open card or the sketch ---- */
  function use(q) {
    var mm = valOf(q), M = window.AAKAR_MEASURE; if (!isFinite(mm)) return;
    var d = card();
    if (d) {
      var t = $('input.akm-target', d) || Array.prototype.filter.call(d.querySelectorAll('input'), function (i) { return i.dataset && i.dataset.len === '1' && i.offsetWidth; })[0];
      if (!t) { toast('This card has no length field', true); return; }
      var u = U(); t.value = (window.AAKAR_MEASURE && window.AAKAR_MEASURE.shown ? window.AAKAR_MEASURE.shown(mm) : String(+(+(u && u.toDisp ? u.toDisp(mm) : mm)).toFixed(8))); t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
      if (t.name) { links[t.name] = q.name; t.classList.add('akt-linked'); t.title = '= ' + q.name + ' (linked to the measurement)'; }
      t.classList.remove('akm-flash'); void t.offsetWidth; t.classList.add('akm-flash');
      if (window.AAKAR_MEASURE && window.AAKAR_MEASURE.after) window.AAKAR_MEASURE.after(t);    // on to the next length field, as after a reading
      toast(q.name + ' → ' + (t.name || 'field')); return;
    }
    var sk = window.AAKAR_SKMEASURE; if (sk && sk.active && sk.active()) { sk.reading(mm); return; }
    toast('Open a tool card (Box, Extrude…) or a sketch, then press Use', true);
  }

  /* ---- the panel ---- */
  var pane = null;
  function csv(sep) {
    sep = sep || ',';
    var u = window.AakarU, sym = (u && u.sym) ? u.sym() : 'mm';
    var cell = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v) && !/^[+\-]?\d/.test(v)) v = "'" + v; return /[",\t\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [['Name', 'Value (' + sym + ')', 'As measured', 'When', 'Used in'].map(cell).join(sep)];
    rows().forEach(function (q) { lines.push([q.name, q.expr, (q.meas && q.meas.raw) || '', (q.meas && q.meas.t) || '', usersOf(q.name).join('; ')].map(cell).join(sep)); });
    return lines.join('\n');
  }
  function download() {
    var b = new Blob([csv()], { type: 'text/csv' }), a = document.createElement('a'), nm = ((P() && P().st && P().st.doc && P().st.doc.name) || 'measurements').replace(/[^\w.-]+/g, '_');
    a.href = URL.createObjectURL(b); a.download = nm + '-measurements.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function render() {
    if (!pane) return;
    var R = rows(), when = function (t) { try { var d = new Date(t); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    $('[data-rec]', pane).classList.toggle('on', cfg.record);
    $('[data-log]', pane).classList.toggle('on', cfg.log);
    var nx = $('[data-next]', pane); if (document.activeElement !== nx) nx.value = cfg.next;
    $('[data-st]', pane).textContent = armed ? 'Next reading replaces ' + armed :
      cfg.record ? 'Recording · next reading → ' + freeName(cfg.next) : 'Not recording · readings go to the open card or sketch';
    $('[data-st]', pane).className = 'akmt-st' + (armed || cfg.record ? ' rec' : '');
    $('[data-n]', pane).textContent = R.length ? R.length + (R.length === 1 ? ' measurement' : ' measurements') : '';
    var tb = $('tbody', pane);
    tb.innerHTML = R.length ? R.map(function (q, i) {
      var mm = valOf(q), us = usersOf(q.name);
      return '<tr data-i="' + i + '"' + (armed === q.name ? ' class="armed"' : '') + '><td><input type="text" data-f="name" value="' + esc(q.name) + '" aria-label="Name"></td>' +
        '<td><input type="text" data-f="val" value="' + esc(isFinite(mm) ? fmt(mm) : q.expr) + '" aria-label="Value in ' + esc(sym()) + '"></td>' +
        '<td class="raw">' + esc((q.meas && q.meas.raw) || '') + '<small>' + esc(q.meas && q.meas.t ? when(q.meas.t) : '') + '</small></td>' +
        '<td class="us">' + (us.length ? esc(us.join(', ')) : '<span>—</span>') + '</td>' +
        '<td class="ac"><button type="button" data-a="use">Use</button><button type="button" data-a="re" title="Re-measure: the next reading replaces this value" aria-label="Re-measure ' + esc(q.name) + '">⟳</button><button type="button" data-a="del" aria-label="Delete ' + esc(q.name) + '">✕</button></td></tr>';
    }).join('') : '<tr><td colspan="5" class="empty">No measurements yet. Turn on Record and take readings with the tape, or press ＋ to type one.</td></tr>';
    $('[data-u]', pane).textContent = 'Value (' + sym() + ')';
  }
  function open() {
    if (pane) { pane.remove(); pane = null; armed = null; return; }
    pane = document.createElement('div'); pane.id = 'akmTable'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', 'Measurements');
    pane.innerHTML =
      '<header><b>Measurements</b><span data-n></span><button type="button" data-x aria-label="Close">×</button></header>' +
      '<div class="akmt-bar"><button type="button" class="akmt-rec" data-rec><i></i>Record</button>' +
      '<label>Next name <input type="text" data-next spellcheck="false" autocomplete="off"></label>' +
      '<button type="button" data-add title="Add a measurement by typing it">＋</button><button type="button" data-csv>Export CSV</button><button type="button" data-copy>Copy</button></div>' +
      '<div data-st class="akmt-st"></div>' +
      '<div class="akmt-sc"><table><thead><tr><th>Name</th><th data-u>Value</th><th>As measured</th><th>Used in</th><th></th></tr></thead><tbody></tbody></table></div>' +
      '<button type="button" class="akmt-row" data-log><span>Also keep the readings that go into cards and sketches</span><i></i></button>' +
      '<p class="akmt-h">Use a measurement anywhere: type its name in a length field of a tool (Box, Extrude…), e.g. <code>Wall_A</code>. The part stays linked: re-measure or edit the value here and it rebuilds. In the Dimensions panel, <code>=Wall_A</code> links a sketch dimension. The table is saved with the project.</p>';
    document.body.appendChild(pane);
    $('[data-x]', pane).onclick = open;
    $('[data-rec]', pane).onclick = function () { cfg.record = !cfg.record; armed = null; render(); toast(cfg.record ? 'Recording: each reading is saved in the table' : 'Recording off'); };
    $('[data-log]', pane).onclick = function () { cfg.log = !cfg.log; save(); render(); };
    var nx = $('[data-next]', pane);
    nx.addEventListener('change', function () { cfg.next = cleanName(nx.value) || 'M1'; save(); render(); });
    nx.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); nx.blur(); } });
    $('[data-add]', pane).onclick = function () {
      var v = window.prompt('Measurement for ' + freeName(cfg.next) + ' (as on the tape, e.g. 12 3/16" or 309.6 mm):'); if (!v) return;
      var mm = window.AAKAR_MEASURE ? window.AAKAR_MEASURE.parse(v) : (U() ? U().parseNum(v) : parseFloat(v));
      if (!isFinite(mm)) { toast('Could not read “' + v + '”', true); return; } add(v, mm);
    };
    $('[data-csv]', pane).onclick = download;
    $('[data-copy]', pane).onclick = function () { var t = csv('\t'); try { navigator.clipboard.writeText(t).then(function () { toast('Table copied'); }, function () { toast('Copy is not allowed here: use Export CSV', true); }); } catch (e) { toast('Copy is not allowed here: use Export CSV', true); } };
    var tb = $('tbody', pane);
    tb.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var tr = b.closest('tr'), q = rows()[+tr.dataset.i]; if (!q) return;
      if (b.dataset.a === 'use') use(q);
      if (b.dataset.a === 're') { armed = armed === q.name ? null : q.name; render(); if (armed) toast('Take the reading for ' + q.name); }
      if (b.dataset.a === 'del') {
        var us = usersOf(q.name); if (us.length && !window.confirm(q.name + ' is used by ' + us.join(', ') + '. Delete it anyway? (Those values stay as they are.)')) return;
        try { P().pushUndo(); } catch (e0) { /* ignore */ }
        // values linked to it keep their number and are unlinked (no dangling names)
        P().st.doc.features.forEach(function (f) { var ex = f.params && f.params.__exprs; if (ex) Object.keys(ex).forEach(function (k2) { if (String(ex[k2]).trim() === q.name) delete ex[k2]; }); });
        var L = params(), k = L.indexOf(q); if (k >= 0) L.splice(k, 1); render();
      }
    });
    tb.addEventListener('change', function (e) {
      var inp = e.target, tr = inp.closest('tr'), q = rows()[+tr.dataset.i]; if (!q) return;
      if (inp.dataset.f === 'name') {
        var n = cleanName(inp.value); if (!n || n === q.name) { render(); return; } if (taken(n)) { toast(n + ' is already used', true); render(); return; }
        try { P().pushUndo(); } catch (e0) { /* ignore */ }
        var re = new RegExp('\\b' + q.name + '\\b', 'g'), st = P().st;
        st.doc.features.forEach(function (f) { var ex = f.params && f.params.__exprs; if (ex) Object.keys(ex).forEach(function (k) { ex[k] = ex[k].replace(re, n); }); });
        params().forEach(function (p) { if (p !== q) p.expr = String(p.expr).replace(re, n); });
        q.name = n; render();
      }
      if (inp.dataset.f === 'val') {
        var mm = window.AAKAR_MEASURE ? window.AAKAR_MEASURE.parse(inp.value) : NaN;
        if (!isFinite(mm) || !(mm > 0)) { toast('Not a length: ' + inp.value, true); render(); return; }
        setVal(q, mm, inp.value.trim());
      }
    });
    tb.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } });
    render();
  }
  // the project changed (opened, undo): redraw the table
  var sig = '';
  setInterval(function () { if (!pane) return; var s = JSON.stringify(rows().map(function (q) { return [q.name, q.expr]; })) + (P() && P().st && P().st.doc ? P().st.doc.features.length : 0); if (s !== sig) { sig = s; if (!pane.contains(document.activeElement)) render(); } }, 700);

  var css = document.createElement('style');
  css.textContent =
    '#akmTable{position:fixed;left:16px;top:120px;z-index:2147482400;width:min(640px,calc(100vw - 32px));max-height:calc(100vh - 150px);display:flex;flex-direction:column;box-sizing:border-box;padding:0 14px 12px;' +
    'background:var(--s-panel,#1F2227);color:var(--s-text,#E4E7EB);border:1px solid var(--s-border,#30353C);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.45);font:13px/1.4 Inter,"Segoe UI",system-ui,sans-serif}' +
    '#akmTable header{flex:none;display:flex;align-items:center;gap:10px;height:46px;font-size:14px}#akmTable header span{color:var(--s-text3,#8C95A0);font-size:12px;flex:1}' +
    '#akmTable header button{width:36px;height:36px;border:0;background:none;color:inherit;font-size:22px;cursor:pointer}' +
    '#akmTable .akmt-bar{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-bottom:8px}' +
    '#akmTable .akmt-bar button,#akmTable td.ac button{min-height:34px;padding:0 12px;border:1px solid var(--s-border,#30353C);border-radius:8px;background:var(--s-panel2,#272B31);color:inherit;font:inherit;cursor:pointer}' +
    '#akmTable .akmt-rec{display:inline-flex;align-items:center;gap:8px;font-weight:600!important}#akmTable .akmt-rec i{width:10px;height:10px;border-radius:50%;background:#6B7280}' +
    '#akmTable .akmt-rec.on{background:rgba(239,68,68,.16)!important;border-color:#EF4444!important;color:#FCA5A5}#akmTable .akmt-rec.on i{background:#EF4444;animation:akmtP 1.2s infinite}@keyframes akmtP{50%{opacity:.35}}' +
    '#akmTable .akmt-bar label{display:flex;align-items:center;gap:6px;color:var(--s-text3,#8C95A0)}' +
    '#akmTable input{height:34px;box-sizing:border-box;padding:0 8px;border:1px solid var(--s-border,#30353C);border-radius:7px;background:var(--s-panel2,#272B31);color:inherit;font:13px "JetBrains Mono",ui-monospace,monospace;min-width:0}' +
    '#akmTable .akmt-bar input{width:110px}' +
    '#akmTable .akmt-st{flex:none;padding:6px 10px;margin-bottom:8px;border-radius:7px;background:var(--s-panel2,#272B31);color:var(--s-text2,#A9B1BB);font-size:12px}#akmTable .akmt-st.rec{background:rgba(239,68,68,.12);color:#FCA5A5}' +
    '#akmTable .akmt-sc{flex:1;min-height:0;overflow:auto;border:1px solid var(--s-border,#30353C);border-radius:8px}' +
    '#akmTable table{width:100%;border-collapse:collapse;table-layout:fixed}#akmTable th{position:sticky;top:0;background:var(--s-panel,#1F2227);text-align:left;font:500 11px Inter,system-ui,sans-serif;letter-spacing:.3px;text-transform:uppercase;color:var(--s-text3,#8C95A0);padding:7px 6px;border-bottom:1px solid var(--s-border,#30353C)}' +
    '#akmTable th:nth-child(1){width:24%}#akmTable th:nth-child(2){width:18%}#akmTable th:nth-child(3){width:21%}#akmTable th:nth-child(4){width:15%}#akmTable th:nth-child(5){width:22%}' +
    '#akmTable td{padding:4px 6px;border-bottom:1px solid var(--s-border,#30353C);vertical-align:middle}#akmTable td input{width:100%}' +
    '#akmTable td.raw{font:12px "JetBrains Mono",ui-monospace,monospace;color:var(--s-text2,#A9B1BB);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#akmTable td.raw small{display:block;font:11px Inter,system-ui,sans-serif;color:var(--s-text3,#8C95A0)}' +
    '#akmTable td.us{font-size:12px;color:var(--s-text2,#A9B1BB);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#akmTable td.us span{color:var(--s-text3,#8C95A0)}' +
    '#akmTable td.ac{white-space:nowrap;text-align:right}#akmTable td.ac button{padding:0 9px;margin-left:3px}#akmTable td.ac button[data-a=use]{border-color:var(--s-acc,#3B82F6);color:var(--s-acc,#3B82F6)}' +
    '#akmTable tr.armed td{background:rgba(245,158,11,.14)}#akmTable tr.armed td.ac button[data-a=re]{background:#F59E0B;border-color:#F59E0B;color:#1A1205}' +
    '#akmTable td.empty{padding:18px 10px;color:var(--s-text3,#8C95A0);text-align:center}' +
    '#akmTable .akmt-row{flex:none;display:flex;justify-content:space-between;align-items:center;width:100%;min-height:40px;margin-top:6px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}' +
    '#akmTable .akmt-row i{flex:none;position:relative;width:34px;height:20px;border-radius:10px;background:var(--s-border,#30353C)}#akmTable .akmt-row i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}' +
    '#akmTable .akmt-row.on i{background:var(--s-acc,#3B82F6)}#akmTable .akmt-row.on i::after{left:16px}' +
    '#akmTable .akmt-h{flex:none;margin:6px 0 0;color:var(--s-text3,#8C95A0);font-size:12px}#akmTable code{font:12px "JetBrains Mono",ui-monospace,monospace;color:var(--s-text2,#A9B1BB)}' +
    'input.akt-linked{color:#7fd0ff!important}' +
    'body.akt-phone #akmTable{left:0;right:0;top:auto;bottom:0;width:auto;max-height:78vh;border-radius:16px 16px 0 0}' +
    'body.akt-phone #akmTable th:nth-child(3),body.akt-phone #akmTable td.raw,body.akt-phone #akmTable th:nth-child(4),body.akt-phone #akmTable td.us{display:none}' +
    'body.akt-phone #akmTable th:nth-child(1){width:36%}body.akt-phone #akmTable th:nth-child(2){width:28%}body.akt-phone #akmTable th:nth-child(5){width:36%}';
  document.head.appendChild(css);

  window.AAKAR_MTABLE = { open: open, take: take, add: add, use: use, rows: rows, find: find, csv: csv, cfg: cfg,
    get armed() { return armed; }, set record(v) { cfg.record = !!v; render(); }, get record() { return cfg.record; } };
})();
