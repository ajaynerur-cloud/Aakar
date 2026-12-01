# Aakar · final build (delta32 - delta37 in one)
New in this build
- Ring between nested shapes: click it in 3D, Pull / Extrude it directly (exact), inner shape selectable on its own; Extrude on nested shapes opens the normal dialog.
- Version 1.0.0, shown only in Preferences > General > About.
- Unit converter only on request (Alt+U / Convert button), movable; the automatic pop-up is an opt-in preference.
- 3D name chips no longer flicker on mouse move; click-through.
- Selection made easier: a tag by the cursor says what a click picks; Face/Edge/Vertex/Body buttons are one-shot (back to Auto after one pick; Shift or Multi-select keeps them); Tab cycles Face > Body > Edge > Vertex; right-click a face > Select > face / whole body / all edges of the face.
- AakarKernel + OpenCascade co-engine: failed booleans are remembered and go straight to OpenCascade, "Booleans run in" choice, per-engine timing, auto-start when app/occt/ is present.
- Simple light skin: highlighted view buttons fixed.
- Repository now has tests/e2e/app.e2e.js (17 browser checks) and .github/workflows/ci.yml (kernel suites + e2e on every push).
Verified here: kernel suites 21/21 pass; e2e 17/17; app regression scripts 14/14.
Not done / honest limits (need things this environment does not have)
- Real OpenCascade (occt-wasm) is not bundled or tested here: run `npm i --no-save occt-wasm && node kernel/test/11_hybrid.js` locally.
- Exact curved variable fillet, exact setback/corner patches and Parasolid-grade booleans still need OpenCascade or a new face type; the shipped curved variable fillet is the approximate (SDF) one.
- Windows build and real-phone testing not done; small phone tap targets unchanged.
- The kernel keeps its own internal version number (1.5.0); it is not shown in the app.

## Update (thread + helix)
- Modelled thread, "Full length of the face": the groove was only cut over the middle of a long shaft (a 60 mm shaft got 24 mm of thread, plain ends) because the cutting blocks were too thin. It now runs from one end to the other (tested: 0 to 60 mm). "The value below" with "Starts at the bottom end" starts exactly at the end face (tested 0 to 20 mm).
- Helix dialog: the guide helix is now redrawn live while you type pitch, radius, turns and the other numbers (it only changed after OK before).
- tests/e2e now has 19 checks.

## Update (dialogs for beginners)
- Feature dialogs (Helix, Coil, Thread, Thread from sketch, Extrude ... every dialog that uses the standard form) are now a narrow panel at the right: labels above the boxes, the model is no longer covered or dimmed, and OK / Cancel stay visible at the bottom.
- Every common term has a one-line plain-language hint under its name (axis, pitch, turns, radius, handedness, start angle, tolerance, operation ...).
- Helix / Coil / Thread dialogs show a small labelled picture: Axis, Radius, Pitch, Length = pitch x turns, Start.
- Helical-sweep live preview is coarser while the dialog is open (OK builds full detail).
- tests/e2e: 22 checks.

## FINAL4
- Field help window: click or hover any tool input -> separate window with a picture and a plain sentence; the matching size is marked on the part. Moves to the corner that covers the model least; draggable.
- Beginner explanation for 1030 of 1046 tool inputs (curated hints plus a smart fallback built from the label and unit).
- Toolbar tooltips: every button gets a card (curated text, else built from its own title).
- Error messages get a "Try: ..." line; raw script errors in the preview become a plain sentence.
- Advanced tools (Helical sweep etc.) now prefer the selected sketch.
- Dialogs become a bottom sheet on narrow screens.
- Audit: all dialogs that open update their preview while typing. Before/after: use the existing suppress button (no duplicate tool added).
- Limits: exact curved variable fillet and Parasolid-grade booleans still need real OpenCascade WASM; tested on Linux browser only.
- Field help: tool-family drawings (helix/thread/coil, loft, sweep, gear, pattern, mirror, mould, sheet metal, fillet, shell, revolve, extrude, hole); exact marks on the part (axis line through the chosen point, marker at typed X/Y/Z, bar of the typed length/pitch/radius/diameter, outline of the chosen body or sketch); help window kept inside the 3D view area.
- Primitive dialog confirmed live-rendering; selection-bound tools (Direct edit, Surface edit, BIM beam, multi) use their on-model ghost preview.
- 65 more toolbar buttons have written tooltip cards (name, what it does, first steps); the last 8 input hints added (all inputs now explained).
- More tool drawings: boolean, draft, move/rotate, surface blend/patch, BIM, mate/joint, lattice/SubD/mesh, scale, plus a before->after tile for any other tool.
- Picked faces/edges: the app's own outline is shown (no rough box).
- Checked: Direct edit renders live; Beam/Multi/Multi2 give plain guidance until their items are picked; Surface edit needs a surface in the model. Thread/other tools start from the selected sketch, else the last one drawn.

## FINAL5
- Strength map is now method-aware: slender constant-section parts (rails, shafts, handles, frame members, boards) use a beam model with the REAL cross-section measured from the solid; chunky parts keep the voxel stress map.
- Click joint points and load points directly on the part. Joint kinds: rigid, hinge (pin axis), ball/point rest, slide, roller.
- Load motion: stays still, slides along (worst position of 21 tried), starts/stops/jerks, shock (optional drop height), repeats (fatigue note).
- Results: stress and safety factor, bending, safe load, pull at each joint with fastener count, markers drawn on the model.
- Build check, Support planner, Strength map in the new "Load check" toolbar group.
- Kernel fix: faces with zero-width spikes no longer triangulate wrongly (wrong volume / mass / centre of gravity on notched parts such as stair stringers).
- Known limits: beam method is screening only (no local dents under rollers, no thin-wall buckling); Stair Studio tread-level convention fix not done yet.

## FINAL6
- NEW "Motion" toolbar group (next to Load check): one feature (`aakMotion`) animates any part and saves/undoes with the file.
  - Presets: door on hinge, lid/flap, drawer, sliding door, lift/platform on rail, telescoping arm, lead screw, crank-and-slider, four-bar linkage, free hinge, free slide.
  - Click the moving part, click the fixed part, click the hinge edge: Aakar finds the pivot, the swing direction (away from the fixed part) and the slide direction/travel. Pivot points of linkages are found from where the parts meet and can be fine-tuned in mm.
  - Limits (from/to), flip direction, speed, smooth easing, back-and-forth / repeat / once, scrub slider, keep-this-pose, reset.
  - "Stop when a moving part hits its fixed part" (uses the kernel distance check).
  - "Check joint loads": hinge force on two hinges and holding torque at every angle (doors, lids); guide load and tip-over point at every travel (drawers, sliding parts, platforms); fastener count per joint.
  - Record video reuses the existing Motion-study recorder.
- Strength test: click-to-place joints and loads, joint kinds, motion types (see FINAL5).
- Tests added: e2e 10 (beam deflection vs P*L^3/(3EI) on a C-channel), e2e 11 (linkage rigidity, screw advance).
- Limits: linkage joint loads are not computed (test each link with Strength test); no dynamics (inertia, friction, springs); pin detection for linkages assumes parts overlap at their pins.

## FINAL7
- **Stair Studio**: first and last steps are now the same height as every other step. The first riser is cut shorter by the tread thickness, tread tops sit exactly one riser apart, and the cut/marking drawings (foot, top seat, first-riser row of the cut table) follow. Build check reports "evenly spaced".
- **Motion physics**: each motion can now include weight, extra load, friction, spring, damper, hand push and bounce at stops. "Effort to move it" (with hardest angle, hand push at the handle, power), "Let go" simulation (speed, impacts, bounce), and an optional "speeding up and slowing down" load factor on joint loads.
- **Linkage joint loads**: crank-slider and four-bar items get a planar Newton-Euler pin-load analysis (every pivot, slider guide, crank torque, power) with charts. Pin shear is checked. Each link/part can be run through the Strength test.
- Pin shear stress shows 2 decimals when under 10 MPa.
- Tests: e2e now 28 checks (hold torque vs m*g*arm, friction hold, linkage torque cross-check).

Known limits: motion is 1-DOF per item; linkage forces are planar (out-of-plane gravity is carried by the frame); no slider friction in the Newton-Euler pin loads (friction only in the effort calculation); no coupling between separate motion items; beam strength test is a screening method (no local dents/buckling/contact pressure).

## FINAL8
- **Multi-direction motion** (Motion panel → "Multi-direction"): chain up to 6 axes, each a slide (X/Y/Z) or a turn about X/Y/Z. Each axis carries the parts after it, so XY tables, gantries, pan-tilt heads and simple arms work. Pick the parts axis by axis, choose the direction; ranges can go both ways (default centred). Play as: all together, one after another, circle/ellipse, or your own waypoints (Add waypoint at the current pose). Joint loads are checked per axis. Turn pivots can be fine-tuned.
- Limits: no collision test between axes; physics (inertia/friction/spring) and linkage forces still apply to single-axis motions only.
- e2e: 29 checks.
