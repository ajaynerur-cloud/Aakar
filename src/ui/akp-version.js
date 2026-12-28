/* Aakar · one version everywhere
 * The only place to change the app version is <meta name="aakar-version" content="…"> in app/index.html
 * (tools/read-version.js copies it into package.json for the Windows / Android builds).
 * The window title, Preferences ▸ About and the headers of exported STEP / IFC / glTF / OBJ files all read it from here.
 */
window.AAKAR_VER = function () {
  var m = document.querySelector('meta[name="aakar-version"]');
  return (m && m.getAttribute('content')) || '';
};
