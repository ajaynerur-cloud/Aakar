// hybrid efficiency features, tested with a stand-in secondary built on AakarKernel itself (no OpenCascade needed)
require('./_window.js'); require('../dist/aakar-kernel.js'); const AK = globalThis.AakarKernel, K = AK.kernel;
let pass = 0, fail = 0; const T = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (d ? '  ' + d : '')); };
const calls = { fuse: 0, cut: 0, common: 0 };
const sec = Object.assign({}, K, { name: 'mock', raw: null, fuse: (a, b) => { calls.fuse++; return K.fuse(a, b); }, cut: (a, b) => { calls.cut++; return K.cut(a, b); }, common: (a, b) => { calls.common++; return K.common(a, b); } });
let primFail = 0; const prim = Object.assign({}, K, { cut: (a, b) => { primFail++; throw new Error('forced'); } });
const H = K.hybrid(prim, sec); const mk = () => [H.box(40, 30, 20), H.translate(H.cylinder(5, 40), [20, 15, -5])];
let [a, b] = mk(); let r = H.cut(a, b); const v = 24000 - Math.PI * 25 * 20;
T('first failure is handed over', H.stats.offloaded === 1 && Math.abs(H.volume(r) - v) < 1e-3 && primFail === 1);
[a, b] = mk(); r = H.cut(a, b);   // new bodies, same shape: remembered
T('same boolean later goes straight to the helper (AakarKernel not tried again)', primFail === 1 && H.stats.remembered === 1 && Math.abs(H.volume(r) - v) < 1e-3, JSON.stringify(H.stats));
const H2 = K.hybrid(K, sec, { booleans: 'occt' }); const before = calls.fuse; const u = H2.fuse(H2.box(10, 10, 10), H2.translate(H2.box(10, 10, 10), [5, 0, 0]));
T('policy occt sends booleans to the helper', calls.fuse === before + 1 && H2.stats.routed === 1 && Math.abs(H2.volume(u) - 1500) < 1e-6);
H2.setPolicy({ booleans: 'aakar-first' }); const u2 = H2.fuse(H2.box(10, 10, 10), H2.translate(H2.box(10, 10, 10), [5, 0, 0]));
T('policy can be switched back at run time', calls.fuse === before + 1 && Math.abs(H2.volume(u2) - 1500) < 1e-6);
T('engine time is counted', typeof H2.stats.msAakar === 'number' && H.stats.msOcct >= 0);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
