# Aakar

Parametric CAD in one page: sketch, solid, NURBS, SubD, BIM, analysis, drawings and render.
Runs in the browser, as a Windows desktop app (Electron) and as an Android app (Capacitor).

## Layout
| Path | What it is |
|---|---|
| `app/index.html` | **The app.** Everything is inside this one file. The desktop and Android builds use it. |
| `index.html` | Copy of `app/index.html` for GitHub Pages. Keep the two the same. |
| `app/occt/`, `occt/` | Optional OpenCascade (occt-wasm) loader. `npm run fetch-occt` downloads the engine. |
| `app/tutorials/`, `app/*Tutorials*.json` | Tutorial videos and tutorial packs. |
| `main.js`, `preload.js`, `prompt*.*` | Electron desktop shell. |
| `mobile/` | Android build (`npm install && node prepare.js`, then Gradle). |
| `kernel/` | AakarKernel sources and tests (`node kernel/test/run-all.js app/index.html`). |
| `src/` | Readable copies of code that is inside `app/index.html`. `src/ui/` is the source of the touch skin, pen and measuring tools. |
| `tools/apply-akp.js` | Rebuilds the touch skin, pen and measuring code into `app/index.html` from `src/ui/`. |
| `addons/`, `examples/`, `tests/`, `test/` | Add-on sources, design-table examples and test suites. |
| `docs/` | Feature notes. |
| `.github/workflows/` | Windows EXE, Android APK, kernel tests and CI. |

## Commands
```
npm install        # Electron and the builder
npm start          # run the desktop app
npm test           # quick check of app/index.html
npm run dist       # Windows installer + portable EXE in dist/
```

## Version
The app version is set in one place: `<meta name="aakar-version" content="1.0.0">` in `app/index.html` (title bar, Preferences,
exports, Android and the Windows build all read it; keep `package.json` the same). The geometry engine has its own number
(AakarKernel 1.12.0, set in `kernel/src`); `node kernel/build.js` rebuilds it and refreshes `app/kernel/`.

## Notes
- `TOUCH_SKIN_AND_PEN.md`: touch skin, Android pen, REEKON measuring tools and the measurements table.
- `ANDROID_AND_TOUCH.md`, `CHANGELOG-final.md`, `CHANGELOG.md`: earlier notes.
