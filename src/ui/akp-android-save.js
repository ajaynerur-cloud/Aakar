/* Aakar · Android app save (Capacitor)
 * Android's WebView ignores <a download>: Save, Export, CSV and every other download did nothing, and no
 * "where to save" question appeared. Inside the Android app this layer catches those downloads and opens
 * Android's own "Save to" picker (the AakarSave native plugin in mobile/native/), then writes the file there.
 * In a normal browser (desktop, Chrome on Android) it does nothing.
 */
(function () {
  'use strict';
  var C = window.Capacitor;
  var native = !!(C && (typeof C.isNativePlatform === 'function' ? C.isNativePlatform() : C.platform === 'android'));
  var api = window.AAKAR_SAVE = { native: native, save: null, last: null };
  if (!native) return;

  /* remember the Blob behind every blob: URL, so it can still be read after the app revokes the URL */
  var blobs = new Map(), oc = URL.createObjectURL, orv = URL.revokeObjectURL;
  URL.createObjectURL = function (o) { var u = oc.apply(URL, arguments); try { if (o instanceof Blob) { blobs.set(u, o); if (blobs.size > 40) blobs.delete(blobs.keys().next().value); } } catch (e) { /* ignore */ } return u; };
  URL.revokeObjectURL = function (u) { setTimeout(function () { blobs.delete(u); try { orv.call(URL, u); } catch (e) { /* ignore */ } }, 120000); };

  var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', pdf: 'application/pdf', csv: 'text/csv',
    txt: 'text/plain', html: 'text/html', zip: 'application/zip', webm: 'video/webm', mp4: 'video/mp4', dxf: 'application/dxf' };
  /* Android adds its own extension when the type does not match the name (model.aakar → model.aakar.json),
     so anything that is not a well-known type goes as a plain binary file and keeps its name */
  function mimeOf(name) { var m = /\.([a-z0-9]+)$/i.exec(name || ''); return (m && MIME[m[1].toLowerCase()]) || 'application/octet-stream'; }
  function toast(t, bad) { try { if (window.PRISM && PRISM.toast) return PRISM.toast(t, bad); } catch (e) { /* ignore */ } try { console.log(t); } catch (e) { /* ignore */ } }
  function b64(blob) {
    return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { var s = String(r.result); ok(s.slice(s.indexOf(',') + 1)); }; r.onerror = function () { no(r.error); }; r.readAsDataURL(blob); });
  }
  function plugin() {
    try { if (C.Plugins && C.Plugins.AakarSave && C.Plugins.AakarSave.saveAs) return function (o) { return C.Plugins.AakarSave.saveAs(o); }; } catch (e) { /* ignore */ }
    try { if (typeof C.registerPlugin === 'function') { var p = C.registerPlugin('AakarSave'); if (p) return function (o) { return p.saveAs(o); }; } } catch (e) { /* ignore */ }
    if (typeof C.nativePromise === 'function') return function (o) { return C.nativePromise('AakarSave', 'saveAs', o); };
    return null;
  }

  var busy = false;
  function save(name, blob) {
    name = String(name || 'download').replace(/[\\/:*?"<>|]+/g, '_');
    if (busy) { toast('Still saving the previous file…'); return Promise.resolve({ saved: false }); }
    var call = plugin();
    if (!call) { toast('Saving needs the updated Android app (AakarSave plugin missing). Rebuild the APK.', true); return Promise.resolve({ saved: false }); }
    busy = true;
    return b64(blob).then(function (data) { return call({ name: name, mime: mimeOf(name), data: data }); })
      .then(function (r) {
        busy = false; api.last = r || null;
        if (r && r.saved) toast('Saved ' + (r.name || name)); else toast('Not saved (cancelled)');
        return r || { saved: false };
      }, function (e) { busy = false; toast('Could not save ' + name + ': ' + ((e && e.message) || e), true); return { saved: false, error: e }; });
  }
  api.save = save;

  function blobFor(href) {
    if (!href) return Promise.resolve(null);
    if (blobs.has(href)) return Promise.resolve(blobs.get(href));
    if (/^(blob:|data:)/i.test(href)) return fetch(href).then(function (r) { return r.blob(); });
    return Promise.resolve(null);
  }
  function handle(a) {
    if (!a || !a.hasAttribute || !a.hasAttribute('download')) return false;
    var href = a.href || a.getAttribute('href') || '';
    if (!/^(blob:|data:)/i.test(href)) return false;
    var name = a.getAttribute('download') || 'download';
    blobFor(href).then(function (b) { if (b) save(name, b); else toast('Could not read ' + name, true); }, function (e) { toast('Could not read ' + name + ': ' + e, true); });
    return true;
  }
  /* Android back button (MainActivity calls AAKAR_BACK): close what is open first, then ask before closing Aakar.
     "exit" makes the app end completely and leave the recent-apps list. */
  function callExit() {
    try { if (C.Plugins && C.Plugins.AakarSave && C.Plugins.AakarSave.exitApp) return C.Plugins.AakarSave.exitApp(); } catch (e) { /* ignore */ }
    try { if (typeof C.nativePromise === 'function') return C.nativePromise('AakarSave', 'exitApp', {}); } catch (e) { /* ignore */ }
  }
  function vis(el) { if (!el) return false; var cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function esc() { var t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document; ['keydown', 'keyup'].forEach(function (k) { t.dispatchEvent(new KeyboardEvent(k, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true })); }); }
  function askClose() {
    var old = document.getElementById('aakExitAsk'); if (old) { old.remove(); return 'exit'; }   // back twice: close
    var c = document.createElement('div'); c.id = 'aakExitAsk';
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font:15px Inter,system-ui,sans-serif';
    c.innerHTML = '<div style="background:#1b2230;color:#e6eefc;border:1px solid #33415a;border-radius:16px;padding:20px 22px;max-width:min(380px,90vw);box-shadow:0 20px 50px rgba(0,0,0,.5)">' +
      '<div style="font-weight:600;font-size:17px;margin-bottom:6px">Close Aakar?</div><div style="color:#a9b6cc;margin-bottom:16px">Anything not saved will be lost.</div>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap"><button data-a="save" style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #3a4a66;background:#243047;color:#e6eefc;font:600 14px inherit">Save first</button>' +
      '<button data-a="no" style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #3a4a66;background:#243047;color:#e6eefc;font:600 14px inherit">Cancel</button>' +
      '<button data-a="yes" style="min-height:44px;padding:0 16px;border-radius:10px;border:0;background:#e5484d;color:#fff;font:600 14px inherit">Close</button></div></div>';
    c.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-a]'); if (!a && e.target !== c) return; c.remove(); if (!a) return;
      if (a.dataset.a === 'yes') callExit();
      else if (a.dataset.a === 'save') { try { window.AakarFile && AakarFile.saveDocument && AakarFile.saveDocument(); } catch (x) { /* ignore */ } }
    });
    document.body.appendChild(c); return 'handled';
  }
  window.AAKAR_BACK = function () {
    try {
      var b = document.body, ask = document.getElementById('aakExitAsk');
      if (ask) { ask.remove(); return 'handled'; }                                              // back on the question = Cancel
      var sheet = document.querySelector('.akt-sheet'); if (sheet) { esc(); if (document.querySelector('.akt-sheet')) sheet.remove(); return 'handled'; }
      var pop = Array.prototype.filter.call(document.querySelectorAll('.uni-pop,.x81menu,.pl-menu,.akp-dd'), vis)[0]; if (pop) { esc(); if (vis(pop)) pop.style.display = 'none'; return 'handled'; }
      var fl = document.getElementById('aktFly'); if (fl) { esc(); if (document.getElementById('aktFly')) fl.remove(); return 'handled'; }   // a tool group's list
      var m = document.getElementById('modal'); if (m && !m.classList.contains('hidden') && vis(m)) { var x = m.querySelector('#dlgCancel'); if (x) x.click(); else esc(); return 'handled'; }
      if (document.getElementById('akmTable')) { var tc = document.querySelector('#akmTable [data-x]'); if (tc) tc.click(); else document.getElementById('akmTable').remove(); return 'handled'; }
      if (b.classList.contains('akt-lo') || b.classList.contains('akt-ro')) { b.classList.remove('akt-lo', 'akt-ro'); return 'handled'; }
      var sk = document.getElementById('sketcher'); if (sk && vis(sk)) { esc(); return 'handled'; }  // in a sketch: cancel the current tool (Finish / ✕ leave the sketch)
      return askClose();
    } catch (e) { return 'exit'; }
  };
  api.exit = callExit;

  /* a.click() on a download link, attached to the page or not */
  var ck = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (handle(this)) return; return ck.apply(this, arguments); };
  /* a real tap on a download link, or a dispatched click event */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (a && handle(a)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
})();
