# Touch skin, pen fixes, measuring tools and Simple refinements

## Files
- `app/index.html` — the app, built with the changes below
- `src/ui/akp-pen.js` — pen and touch input layer (loaded first in `<head>`)
- `src/ui/akp-shell.js`, `src/ui/akp-shell.css` — Touch skin + Simple refinements
- `src/ui/akp-measure.js` — measuring tools (REEKON T1 / T1M / T1R keyboard mode) straight into the tool card and the sketcher (loaded first in `<head>`)
- `src/ui/akp-sketch-hook.js` — inserted inside the 2D sketcher: draws and dimensions from readings
- `src/ui/akp-mtable.js` — Measurements table (Tools ▸ Measurements table…)
- `tools/apply-akp.js` — builds the three files and six small source fixes into `app/index.html`.
  Safe to run again: `node tools/apply-akp.js` replaces its own blocks and skips fixes already applied.

Android build: unchanged (`cd mobile && npm install && node prepare.js && cd android && ./gradlew assembleDebug`).

## Pen: what was wrong
On Android, Chrome routes the pen through the touch pipeline: no hover-driven mouse events, no right button, no reliable
double-click. Aakar's touch fixes only checked `pointerType === 'touch'`, so the pen fell between mouse and touch.
1. **A pen drag that started on a face pushed / filleted it** (Direct drag "any face" — the setting the pill cycles to). The
   Android default "selected only" was only set on first run.
2. **No way to open a context menu** with the pen (long-press was touch-only; the barrel button was not recognised).
3. **No double-tap** (select whole body, edit feature, finish a curve).
4. **Palm landing just before the pen** turned a pen stroke into a two-pointer pinch.
5. **The eraser end drew lines** in the sketcher.
6. The 3D right-click menu only listens to mouse `mousedown`/`mouseup`, so touch long-press only worked for surfaces and curves.
7. The Calculator window could only be dragged with a mouse.

## Pen: how it works now (after Onshape and Materializr)
| Gesture | 3D view | Sketch |
|---|---|---|
| Tap | select | tool click (draw / select) |
| Drag | orbit; a **selected** face/edge drags (push/pull, fillet) | draw / move, as the tool says |
| Double tap | double-click (whole body, edit) | double-click (finish curve, select chain) |
| Long press (500 ms, still) | context menu, selects the item | context menu — Select tool only, so a pause before drawing never opens one |
| Barrel button + tap | context menu | context menu |
| Barrel button + drag | orbit (right-drag) | pan |
| Eraser end | ignored | tap erases the item under it |
| Fingers while the pen is near | ignored (palm rejection) | ignored |

A small ring shows where a hovering pen is (Android shows no cursor for a pen). Timings follow Android's defaults
(long press 500 ms, double tap 40–300 ms between lift and press, tap slop 10 px). Mouse behaviour is unchanged.

## Touch skin (Settings ▸ UI ▸ Touch; chosen automatically once on Android and touch-only screens)
- **Tablet:** top bar (menu, project, workspace, sub-tabs, undo/redo, search, focus), tool rail on the left mirroring the
  ribbon of the current workspace and sub-tab, full-screen model. Browser and Properties slide over the model.
- **Phone (portrait):** the rail becomes a bottom bar, workspace and sub-tabs sit above it, Browser / Properties / tool
  dialogs are bottom sheets.
- **Landscape phone:** side rail with a slimmer top bar.
- Floating buttons: Browser, History (timeline), Properties · Multi-select (taps add), Navigation lock (one finger only
  orbits; taps do nothing — the pen still selects), Fit, Home.
- The ☰ drawer holds every workspace and the File / Edit / View / Tools / Help menus.
- Every control presses the app's own button, so tools, dialogs and shortcuts are unchanged.

## Simple (desktop)
- File / Edit / View / Tools / Help menus, undo / redo, "Search commands" and Preferences in the title bar.
- The toggles and buttons that filled half the ribbon (4 windows, Browser, Properties, Versions, Link, Sketch aids, Help)
  moved to the menus; the ribbon shows the first three tools of a group large and the rest in three small rows, so about
  twice as many tools are visible.
- One navigation bar on the model (home, fit, perspective, orbit mode, section, measure, more views, wheel) replaces the
  grid of twelve small view buttons.

## Measuring tools into the tool card (REEKON keyboard mode)
Like BOLDR updating a card with scanned dimensions: open a tool (Box, Extrude, Fillet…), measure, press the tape's
save button — the reading lands in the outlined field of the card, converted to the model's units, the preview updates,
and the outline moves to the next length field. Tools ▸ Measuring tool… has the switches and a test box.
- Set the tape to **Keyboard Mode** (pairs as a Bluetooth keyboard; works on Android, Windows, Mac, Linux) and its end
  key to **Enter or Tab**.
- Reads what the tape shows: `12 3/16"`, `12-3/16"`, `1' 2-3/8"`, `5 ft`, `12.19 in`, `309.6 mm`, `30.96 cm`, `0.31 m`,
  `″ ′ ⁄`, decimal commas. (The app's own unit reader read `12-3/16"` as 12 − 3/16; the tape's form is now handled.)
- Field focused: the tape's fast keystrokes (one every 10–20 ms) are recognised, so its Enter fills the field and moves on
  instead of pressing OK. Typing by hand is unchanged (Enter = OK).
- Nothing focused: the keystrokes do not trigger shortcuts; the reading goes to the outlined field.
- Any other length box (sketch dimension, inline value): the reading is tidied so the box reads it.
- `AAKAR_MEASURE.feed('12 3/16"')` or `feed(309.6)` (mm) puts a reading into the card from code.

### Drawing 2D and dimensions in a sketch with the tape (T1R)
Open a sketch; a chip at the bottom says what the next reading will do.
| Tool | What a reading does |
|---|---|
| Line (start tapped) | draws the next line that long, with its length dimension, toward the pen / mouse (15° steps, Shift = any angle), and goes on from its end — measure the walls one after another. Finger users: the chip's → ↑ ← ↓ buttons set the direction; "Pen" goes back to following the pointer |
| Rectangle (corner tapped) | first reading = width, second = height, toward the pointer's side |
| Circle (centre tapped) | diameter |
| Select | the reading becomes the dimension of the selection: line → length, circle → diameter, arc → radius, two points → distance, point + line → distance; a selected dimension takes the new value. A size already fixed by another dimension is swapped in, as when you type it in the Dimensions panel |
| Dimensions list open | the reading goes into its active row |
The view zooms out when a reading draws outside it. Each reading is one undo step, named after it ("Line 600 mm").
Readings never trigger sketch shortcuts (the f of ft, the c of cm…), and the tape's Enter does not finish the sketch.

### Measurements table (Tools ▸ Measurements table…, also in the touch ☰ drawer)
Measure once, use anywhere.
- **Record**: each reading becomes the next row — type a first name (Wall A → `Wall_A`) and the rest follow (Wall_B,
  Wall_C…; M1, M2…). Works with no tool open. Each row keeps the value, the reading as the tape showed it and the time.
- **Use**: puts the value into the open card's outlined field (and on to the next), or into the sketch (draws / sets a
  dimension like a reading). Or type the name (`Wall_A`) in any length field.
- **Linked**: a card value that came from a measurement stays linked (`__exprs`, as with Parameters): re-measure (⟳ then a
  reading) or edit the value in the table and the model rebuilds. "Used in" shows where. Typing a number unlinks.
- Sketch dimensions: in the Dimensions panel `=Wall_A` links a dimension (built-in parameter linking).
- Rename (references follow), delete (asks if used), ＋ add by typing, Export CSV, Copy. Undo works.
- Stored in the project as parameters (`settings.params`, tagged `meas`): saved in the .aakar file and listed in
  Analyse ▸ Parameters. "Also keep the readings that go into cards and sketches" logs those too.

**Direct Bluetooth (no keyboard mode, live readings):** REEKON gives its BLE guide and SDK on request
(support.reekon.tools → "BLE Connection Guide and SDK", access form; dev@reekon.tools). It is not public, so it is not
built in; with the SDK a driver only needs to call `AAKAR_MEASURE.feed()` with each reading. Note: Android WebView has no
Web Bluetooth, so on the Android app that driver needs a native Bluetooth plugin; Electron (Windows) can use Web Bluetooth.

## Checked here (Chromium, emulated Android tablet 1280×800, 800×1280 and phone 412×915, 915×412)
Pen tap / drag / long press / double tap / barrel drag (both ways Android can report it) / palm then pen, sketch line
drawing and long press, Direct drag rules with mouse and pen, rail drop-downs, tool dialogs, sheets, workspace and
sub-tab switching, desktop menus and sub-menus, measuring readings into the Box card (four formats, field focused and
not, with keyboard timing like a Bluetooth tape: 4/4 runs build the exact box), sketch readings (lines in feet-inches and mm,
rectangle, circle, walls with the direction buttons on a tablet, a selected line's dimension changed, a fixed size swapped), the measurements table (record three walls by name,
build a Box from them by name and Use, linked; re-measure → the box rebuilds; undo; CSV; save and reload), `npm test`.

## Saving in the Android app
Android's WebView ignores browser downloads, so in the APK Save, Export, CSV and every other download did nothing and
no location was asked; the "sent to your Downloads" card was wrong and its Share button does not work in a WebView.
Now, inside the Android app only, every download opens Android's **Save to** picker (Downloads, Documents, Drive, SD card…)
with the file name filled in, and writes the file where you choose; you get "Saved name" or "Not saved (cancelled)".
- `src/ui/akp-android-save.js`: catches download links in the app (built into `app/index.html` by `tools/apply-akp.js`).
- `mobile/native/AakarSavePlugin.java`: the native picker and writer; `mobile/prepare.js` copies it into the Android
  project and registers it in `MainActivity`. **Rebuild the APK** (the Build Android workflow) to get it; an old APK
  with the new page says "Saving needs the updated Android app".
- Files with their own extension (.aakar and similar) are saved as plain files so Android does not add ".json" or ".bin".
- Each Save asks where to save (Android does not let a WebView rewrite the same file silently).

## Closing the Android app
- The back button first closes what is open (popup, tool card, menu drawer, Browser / Properties, measurements table,
  the current sketch tool); with nothing open it asks **Close Aakar?** (Save first · Cancel · Close).
- Close ends the app completely and removes it from the recent-apps list (`finishAndRemoveTask`, and
  `autoRemoveFromRecents` in the manifest). Swiping Aakar away in recent apps also ends it.
- Chrome was being opened by the old save fallback ("Share / save to…" opened the file in Chrome); that path is gone in
  the app. Links to web pages (help, videos) still open in Chrome, which is Chrome's own window: close it there.
- Needs the rebuilt APK (`mobile/prepare.js` writes the back handling into `MainActivity`).

## Floating controls on the model (touch skin)
The Orbit / Pan / Select pill and the two button stacks keep clear of open panels, tool cards, the measurements table,
field help and the view cube, moving to the nearest free spot (`src/ui/akp-float.js`). Each has a grip (⠿): drag it
anywhere; its place is remembered separately for portrait and landscape; double-tap the grip to put it back.
On screens narrower than 940 px only one of Browser / Properties is open at a time, so the model keeps room.

## Tool rail: groups instead of one long list
The touch rail no longer scrolls through every tool. It shows one button per group (Sketch, Create, Modify, Reference,
Transform, Analyse, Make…); tapping a group opens its tools in a list beside the rail, and a tool marked ▸ (Loft,
Primitives, Hole, Thread…) opens its own options beside that list: a dropdown within a dropdown. Choosing a tool starts it
and closes the lists; a tap on the model, Escape or the back button closes them too. A group with one tool stays a single
button. On a phone the same groups sit in the bottom bar and open upwards.

## Versions: one number everywhere
- **App version** (currently 1.0.0): change it in one place only, `<meta name="aakar-version" content="1.0.0">` in
  `app/index.html`. The window title ("Part 1 — Aakar 1.0.0"), Preferences ▸ About, the headers of exported STEP / IFC /
  glTF / OBJ files, the Android app (`mobile/prepare.js`) and the Windows build (`tools/read-version.js` → package.json)
  all read it. package.json is set to the same 1.0.0. (Before: the title said "Aakar 8" / "8.5", package.json 8.62.0,
  Preferences 1.0.0, exports "Aakar 1.0" / "8.1".)
- **Kernel version** (AakarKernel 1.12.0) is the geometry engine's own number, like a library: the built-in kernel, the
  installed copy (`app/kernel/`) and AakarKernel.exe now all report 1.12.0. Before, an old add-on overwrote the built-in
  kernel's version with 1.5.0, and `app/kernel/aakar-kernel.installable.js` was a stale 1.5.0 build.
  `node kernel/build.js` now prints the real version and refreshes `app/kernel/` itself, so they stay the same.

## Bugs found in the review and fixed
- **Designers (Stair Studio, cabinets, jigs, templates…) could not be found or opened in the Simple skin.** The app only
  adds its Designers button next to a visible Preferences button, which Simple does not have, so the button was never made
  and Tools ▸ Designers did nothing. Designers is now a labelled button in the top bar (desktop and touch; an icon on
  phones) and in Tools, and it opens Designers directly. Alt+D still works. The Calculator had the same problem
  (missing from Tools on desktop Simple); Tools ▸ Calculator now opens it directly too (Alt+C still works).
- **Preferences on a tablet closed when you tapped another tab** (an existing app bug). On touch screens small buttons
  get an invisible larger tap area; the Preferences OK button had lost its positioning, so its tap area grew to cover the
  whole dialog and every tap pressed OK. Tap areas now always stay the size of their button (`tools/apply-akp.js`).
- **Typing a number into the sketch's dimension picker gave the wrong value** (an existing app bug: typing 320 gave 20).
  Each digit replaced the box, and a select-all on focus ate the next digit. Digits now add up (`tools/apply-akp.js`, patches 2c and 2d).
- Hand typing into that picker was being held back by the measuring layer; it now steps aside while the picker is open, and
  ordinary keys pressed with no field focused are passed through unchanged.
- Inch (and other non-mm) readings lost precision (309.6 mm stored as 309.6006); values now keep 8 decimals.
- The Simple skin's menus, search and gear showed in the other skins; they are now limited to Simple.
- The pen eraser deleted sketch geometry with any tool active; it now only erases with Select. Palm rejection only cancels
  touches on the canvas, not on buttons and sheets.
- Deleting a measurement now unlinks the features that used it, instead of leaving a broken name.
- Names typed into sketch fields are resolved on Enter only, so typing "Wall_A" is no longer interrupted.
- CSV: the value column now names your unit (it always said mm), Copy keeps commas inside text, and text that begins
  with = + - @ cannot run as a spreadsheet formula.

## Not checked here — please try on the tablet
- The eraser end (the emulator cannot send it).
- Hover ring and barrel button on your exact pen (S Pen, USI and others report the barrel button differently; both known
  ways are handled).
- Performance of the rail on a low-end phone.
- A real REEKON tape in keyboard mode (timing and the exact text your tape's unit setting types).
