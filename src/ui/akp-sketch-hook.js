    // Aakar · measuring tool readings inside the 2D sketcher (inserted by tools/apply-akp.js; runs in the sketcher's scope)
    //   Line (start placed):   each reading draws the next segment that long, toward the pen / mouse (15° steps), and goes on from its end
    //   Rectangle (corner placed): first reading = width, second = height, toward the pointer's quadrant
    //   Circle (centre placed): reading = diameter
    //   Select tool:           the reading becomes the dimension of the selection (line, circle / arc, 2 points, point + line),
    //                          or the new value of a selected dimension; with the dimension list open it goes to its active row
    window.AAKAR_SKMEASURE = (function () {
      const api = { dir: null, rw: null, lastDir: null };
      const fmtL = (v) => { try { return window.AakarU ? window.AakarU.fmt(v) + ' ' + (window.AakarU.sym ? window.AakarU.sym() : 'mm') : v.toFixed(2) + ' mm'; } catch (e0) { return v.toFixed(2) + ' mm'; } };
      const unitV = (v) => { const l = Math.hypot(v[0], v[1]); return l > 1e-9 ? [v[0] / l, v[1] / l] : null; };
      function aim(a) {
        if (api.dir) return api.dir;
        let d = null; if (st.mouse) { const m = toW(st.mouse); d = unitV([m[0] - a[0], m[1] - a[1]]); }
        if (!d) d = api.lastDir || [1, 0];
        if (st.free) return d;                                                 // Shift: any angle
        const step = Math.PI / 12, an = Math.round(Math.atan2(d[1], d[0]) / step) * step;
        return [Math.cos(an), Math.sin(an)].map((q) => (Math.abs(q) < 1e-12 ? 0 : q));
      }
      function place(w) { st.snap = { w: w }; try { clickDraw(0, 0); } finally { st.snap = null; } }
      // keep what was just drawn on screen: zoom out to fit when a reading lands outside the view
      function keepInView(pts) {
        try {
          const W = cv.clientWidth, H = cv.clientHeight, m = 30;
          if (pts.some((w) => { const q = toS(w); return q[0] < m || q[1] < m || q[0] > W - m || q[1] > H - m; })) fit();
        } catch (e0) { /* view helpers not available: leave the view */ }
      }
      // a driving dimension with exactly this value on the newest entity (unless it would over-constrain the sketch)
      function fixNewest(type, v) {
        const e = sk.ents[sk.ents.length - 1]; if (!e) return;
        let c = sk.cons.find((x) => x.type === type && x.e && x.e[0] === e.id && !x.driven);
        if (c) { c.v = v; } else {
          const rk = K.analyze(sk).rank; c = addCon({ type: type, e: [e.id] }); c.v = v;
          if (K.analyze(sk).rank <= rk) sk.cons.pop();
        }
        try { K.solve(sk); } catch (e0) { /* keep */ } changed(); draw();
      }
      // the sketcher's own "set this dimension" (adds it, or swaps a fixed size into a driving one, or reverts with a message)
      function setDim(spec, mm) {
        if (typeof dpSet === 'function') return dpSet(spec, mm + ' mm');
        push(); const c = Object.assign({}, spec); K.initSign(sk, c); c.v = mm; addCon(c); try { K.solve(sk); } catch (e0) { /* keep */ } changed(); draw(); return true;
      }
      function dimSel(mm) {
        const sp = selParts(), pts = sp.pts, ents = sp.ents, lines = sp.lines, circs = sp.circs;
        const cons = st.sel.filter((q) => q.kind === 'con').map((q) => sk.cons.find((x) => x.id === q.id)).filter(Boolean);
        let spec = null;
        if (cons.length === 1 && !pts.length && !ents.length) {
          const k = cons[0]; if (k.type === 'angle') { toast('That dimension is an angle: a tape reading cannot go there', true); return true; }
          spec = { type: k.type, e: k.e.slice() }; if (k.kind) spec.kind = k.kind;
        }
        else if (lines.length === 1 && !pts.length && !circs.length) spec = { type: 'length', e: [lines[0].id] };
        else if (circs.length === 1 && !pts.length && !lines.length) spec = circs[0].type === 'circle' ? { type: 'diameter', e: [circs[0].id] } : { type: 'radius', e: [circs[0].id] };
        else if (pts.length === 2 && !ents.length) spec = { type: 'distance', e: pts };
        else if (pts.length === 1 && lines.length === 1 && !circs.length) spec = { type: 'distance', kind: 'pl', e: [pts[0], lines[0].id] };
        else { toast('Select a line, a circle or two points (or a dimension), then take the reading', true); return true; }
        setDim(spec, mm);
        return true;
      }
      api.active = () => !!root.isConnected;
      api.next = function () {                                                // what the next reading will do (for the status chip)
        if (!root.isConnected) return '';
        if (typeof dm !== 'undefined' && dm.open) return 'Next reading → the dimension row';
        const t = st.tool;
        if (t === 'line') return st.draft ? 'Point the pen where it goes · next reading → line length' : 'Tap the start point, then measure';
        if (t === 'rect') return st.draft ? (api.rw == null ? 'Next reading → width' : 'Width ' + fmtL(api.rw) + ' · next reading → height') : 'Tap the first corner, then measure';
        if (t === 'circle') return st.draft ? 'Next reading → diameter' : 'Tap the centre, then measure';
        if (t === 'select') return st.sel.length ? 'Next reading → dimension of the selection' : 'Draw (Line, Rectangle, Circle) or select something to dimension';
        return 'Readings work with Line, Rectangle, Circle and Select';
      };
      api.reading = function (mm) {
        if (!root.isConnected) return false;
        if (!(mm > 0)) { toast('The reading must be more than 0', true); return true; }
        if (typeof dm !== 'undefined' && dm.open && typeof dmApplyValue === 'function') { dmApplyValue(dm.act, String(mm)); return true; }
        const t = st.tool;
        try {
          if (t === 'line' && st.draft) {
            const a = st.draft.start.w, d = aim(a); api.lastDir = d;
            const n0 = sk.ents.length, b = [a[0] + d[0] * mm, a[1] + d[1] * mm]; place(b);
            if (sk.ents.length > n0) { fixNewest('length', mm); toast('Line ' + fmtL(mm)); keepInView([a, b]); }   // the notice also names the undo step
            return true;
          }
          if (t === 'rect' && st.draft) {
            if (api.rwDraft !== st.draft) { api.rw = null; api.rwDraft = st.draft; }   // a new rectangle starts with its width
            if (api.rw == null) { api.rw = mm; toast('Width ' + fmtL(mm) + ' · now measure the height'); draw(); return true; }
            const a = st.draft.start.w, m = st.mouse ? toW(st.mouse) : [a[0] + 1, a[1] + 1];
            const w = api.rw; api.rw = null;
            const b = [a[0] + (m[0] >= a[0] ? 1 : -1) * w, a[1] + (m[1] >= a[1] ? 1 : -1) * mm]; place(b);
            toast('Rectangle ' + fmtL(w) + ' × ' + fmtL(mm)); keepInView([a, b]); return true;
          }
          if (t === 'circle' && st.draft) {
            const c = st.draft.start.w, r = mm / 2; place([c[0] + r, c[1]]); fixNewest('diameter', mm); toast('Circle Ø ' + fmtL(mm));
            keepInView([[c[0] - r, c[1] - r], [c[0] + r, c[1] + r]]); return true;
          }
          if ((t === 'line' || t === 'rect' || t === 'circle') && !st.draft) { toast(api.next(), false); return true; }
          return dimSel(mm);
        } catch (err) { toast(err.message || String(err), true); return true; }
      };
      return api;
    })();
