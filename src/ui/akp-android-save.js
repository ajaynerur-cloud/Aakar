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
  /* a.click() on a download link, attached to the page or not */
  var ck = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (handle(this)) return; return ck.apply(this, arguments); };
  /* a real tap on a download link, or a dispatched click event */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (a && handle(a)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
})();
