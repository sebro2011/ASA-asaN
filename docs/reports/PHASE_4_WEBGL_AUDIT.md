# COSMORA — Phase 4 WebGL, 3D Rendering & Performance Audit

**Date**: 2026-11-26
**Branch**: `arena/0aa823f7-asa-asan`
**Audited Against Commit**: `e19ba57`

---

## 1. Complete Inventory of WebGL, Three.js, R3F, AR & Map Surfaces

| Component / Module | Rendering Engine | Active Route / Consumer | Current Risk Severity |
|---|---|---|---|
| `components/AaaRocketLaunch.jsx` (re-exported via `src/components/RocketLaunchSimulator.tsx` → `components/RocketLaunchSimulator.jsx`) | React Three Fiber (`@react-three/fiber` + `@react-three/drei`) | Explore → Launch Simulator (`launch`) | **HIGH** |
| `src/components/earth/Globe3D.tsx` | Raw `THREE.WebGLRenderer` | Earth Intelligence Lab (`earth`) | **HIGH** |
| `src/components/spacecraft/SpacecraftViewer.tsx` | React Three Fiber + `useGLTF` (`@react-three/drei`) | Explore → 3D / AR Spacecraft | **MEDIUM** |
| `src/components/ARStarMap.jsx` | WebRTC Camera (`getUserMedia`) + `deviceorientation` + 2D HTML/SVG/Canvas snapshot | Explore → AR Star Map | **MEDIUM** |
| `src/components/ArModelViewer.jsx` | `@google/model-viewer` Web Component (WebXR / Scene Viewer / iOS Quick Look) | Explore → AR Planet / Model Viewer | **LOW** |
| `src/components/hero/OrbitalEarth.tsx` + `src/components/hero/PosterEarth.tsx` + `src/pages/home/Hero.tsx` | React Three Fiber + Custom GLSL + Static Poster | Explore Home Hero (`home`) | **LOW–MEDIUM** (LCP poster delivery) |
| `src/components/SpaceLab3D.jsx` | React Three Fiber + `CinematicPostprocessing` + GSAP | Explore → 3D Viewer | **MEDIUM** |
| `src/components/CelestialLab3D.jsx` | React Three Fiber + `CinematicPostprocessing` + GSAP | Explore → 3D Viewer | **MEDIUM** |
| `src/components/ExoplanetLab.jsx` | React Three Fiber + Custom GLSL + Procedural textures | Explore → Exoplanet Lab | **LOW** |
| `src/components/planets/AdvancedMarsGlobe.jsx` | React Three Fiber child mesh + `CanvasTexture` + GLSL | Mars / 3D scenes | **LOW** |
| `src/components/DynamicStarfield.jsx` | React Three Fiber GPU `THREE.Points` shader | Shared across 3D labs & rocket sim | **LOW** |
| `src/components/earth/ImageryMap.tsx` | Leaflet (`preferCanvas: true`) | Earth Intelligence Lab (`earth`) | **LOW** |
| `src/three/quality.ts` & `src/hooks/useDevicePerformance.ts` | 4-tier GPU classification & WebGL probe | Shared adaptive quality engine | **MEDIUM** (GTX 960 / legacy GeForce false high-tier match) |

---

## 2. Detailed Component-by-Component Evidence Audit

### 2.1 `components/AaaRocketLaunch.jsx` (Rocket Launch Simulator)

- **Rendering approach**: R3F `<Canvas>` with procedural SLS/Orion meshes, `<OrbitControls>`, `<Sparkles>`, `<DynamicStarfield>`, and Web Audio API sound synthesis (`WebAudioRocketSynth`).
- **Canvas configuration**: `dpr={[1, 1.2]}`, `gl={{ powerPreference: 'high-performance', antialias: false, toneMapping: THREE.ACESFilmicToneMapping }}`. Does **not** pass `shadows` on `<Canvas>`, yet attaches `castShadow`/`receiveShadow` to `<directionalLight>` (L899) and rocket/pad/Earth meshes.
- **Render loop behavior**: Unconditional default `frameloop="always"` — continues rendering 60 FPS continuously even when scrolled off-screen, when the browser tab is hidden (`document.hidden`), or when `prefers-reduced-motion` is enabled.
- **Device pixel ratio & adaptive profile**: Hardcoded `dpr={[1, 1.2]}` and hardcoded `<DynamicStarfield count={8500} />` (L919). Does **not** consult `useDevicePerformance()` or provide a fallback when WebGL is unavailable or Eco mode is enabled.
- **Geometry & material lifecycle**: **CONFIRMED GPU LEAK** — `ProceduralSpaceVehicle` allocates 7 `THREE.MeshStandardMaterial` / `THREE.MeshBasicMaterial` instances in `useMemo` (`L46–86`) and **never calls `.dispose()` on unmount**.
- **Frame delta safety**: `CameraRigController` (`L356, L370`) passes unclamped `delta * 3.5` and `delta * 4.0` to `Vector3.lerp()`, causing sudden camera overshoots after tab-switch resume.
- **Event listener & timer lifecycle**:
  - `audioNoticeTimerRef` (`L658`) is cleared on `handleReset` but **not** cleared in the unmount `useEffect` (`L855–861`).
  - `fullscreenchange` is never listened to, so exiting fullscreen via `Escape` leaves `isFullscreen` desynchronized.
  - `webglcontextlost` / `webglcontextrestored` are completely unhandled — GPU context loss leaves a dead black viewport with no recovery path.
  - Raw `backdrop-blur-xl` Tailwind classes (`L946, L967, L1068, L1096, L1185, L1194`) bypass the centralized Liquid Glass mobile blur guard.
- **Mobile fallback behavior**: None.

---

### 2.2 `src/components/earth/Globe3D.tsx`

- **Rendering approach**: Imperative `THREE.WebGLRenderer` mounted inside a `<div>` (`mountRef`), fetching real NASA GIBS WMS equirectangular imagery (`4096→2048→1024` or `2048→1024` when `quality === 'low'`) and computing Cooper solar declination for sub-solar lighting/terminator.
- **Canvas configuration**: `new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })`; DPR clamped to `min(dpr, quality === 'low' ? 1.5 : 2)`.
- **Render loop behavior**:
  - **CONFIRMED IDLE GPU BURN**: Unconditional `requestAnimationFrame(renderLoop)` (`L587`) executes `renderer.render(scene, camera)` every frame even when `spinEnabled === false` (or `reducedMotion === true`), drag inertia has settled (`velocity === 0`), yaw/pitch/distance have converged to their targets, and texture cross-fade is complete (`textureOpacity === 1`).
  - **CONFIRMED PER-FRAME HEAP ALLOCATIONS**: Lines `627–630` execute on every rendered frame:
    ```ts
    subsolarMarker.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      subsolarMarker.position.clone().normalize()
    );
    ```
    Allocating 2 `THREE.Vector3` instances per frame (`120 allocations/sec` at 60 Hz) despite `subsolarMarkerTemp` being pre-allocated on line `326` and left unused.
- **Texture & geometry lifecycle**: Properly tracks `disposables` and disposes previous WMS textures, geometries, materials, and calls `renderer.dispose()` + `renderer.forceContextLoss?.()` on unmount. However, `anisotropy` is set to raw `renderer.capabilities.getMaxAnisotropy()` (up to 16×) even when `quality === 'low'`, and `quality` does not auto-adapt to `useDevicePerformance()` if omitted by callers.
- **Context loss & resilience**: **MISSING** — zero `webglcontextlost` / `webglcontextrestored` listeners on `renderer.domElement`. Context reclamation on low-VRAM GPUs (e.g., GTX 960 2GB, mobile Safari/Chrome) freezes the globe without calling `onFallback('webgl')` or offering recovery.
- **Minor UI hygiene defect**: Invalid Tailwind opacity tokens `bg-abyss/70/75` and `bg-abyss/70/85` on lines `775, 790, 801, 811`.

---

### 2.3 `src/components/spacecraft/SpacecraftViewer.tsx`

- **Rendering approach**: R3F `<Canvas>` rendering real exported `/public/models/*.glb` spacecraft via `@react-three/drei`'s `useGLTF`, local `<SpaceEnvironment>` IBL, `<DynamicStarfield>`, `<ContactShadows frames={1}>`, `<OrbitControls>`, and `<CinematicPostprocessing>`.
- **Canvas configuration**: `dpr={viewerConfig.dpr}`, `shadows={viewerConfig.enableShadows}`, `gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}`. Properly attaches and cleans up `webglcontextlost` / `webglcontextrestored`.
- **Render loop behavior**: **CONFIRMED IDLE GPU BURN** — Line `242` uses `frameloop={inView && tabVisible ? 'always' : 'demand'}`. Even when the user pauses auto-rotation (`spinning === false`) or enables `prefers-reduced-motion`, the Canvas remains in `frameloop="always"`, re-rendering static frames + postprocessing 60 times/sec unnecessarily.
- **GLTF caching & resource ownership**:
  - `SpacecraftModel` uses `scene.clone(true)` (`L54`) to avoid mutating the shared `useGLTF` cache. Because `Object3D.clone(true)` shares GPU `BufferGeometry` and `Material` instances with the cached original scene, **those shared GPU resources must NOT be disposed when switching models or unmounting** — disposing them would poison the `useGLTF` cache for subsequent mounts.
  - `usePreloadSpacecraft()` (`L32–36`) immediately kicks off `useGLTF.preload(glb)` for all 5 models synchronously on mount, competing with the initial active craft load on constrained connections. Deferring background preloads into `requestIdleCallback` (with `setTimeout` fallback) prioritizes the selected model without harming switch latency.
- **AR functionality**: Android Scene Viewer and iOS Quick Look (`rel="ar"`) links are clean and must remain untouched.

---

### 2.4 `src/components/ARStarMap.jsx`

- **Rendering approach**: Real-time WebRTC camera (`navigator.mediaDevices.getUserMedia`) + `<video>` overlay + `window.addEventListener('deviceorientation', ...)` + CSS/HTML celestial reticle HUD + 2D `<canvas>` snapshot capture.
- **Camera & sensor lifecycle**:
  - `startCamera` properly stops prior tracks before opening a new stream; `stopCamera` stops all tracks and clears `videoRef.current.srcObject = null` on unmount.
  - **CONFIRMED SENSOR RE-RENDER STORM**: `handleOrientation` (`L523–548`) invokes `setHeading(Math.round(...))` and `setPitch(Math.round(...))` synchronously on every raw `deviceorientation` event (up to 60–120 Hz on mobile devices), even when the rounded integer value did not change or multiple events arrive within one animation frame. Throttling updates to one `requestAnimationFrame` pass with value-change deduplication drastically cuts mobile main-thread INP overhead while keeping compass tracking responsive.
  - **CONFIRMED AUDIOCONTEXT LEAK**: `playTargetLockChime` (`L576–600`) constructs a brand-new `new AudioContext()` on **every** target lock event and never calls `.close()`. Browsers limit concurrent `AudioContext` instances (~6 per document), causing native audio leaks and eventual failures. Reusing a single lazy `AudioContext` ref and closing it cleanly on unmount fixes this completely.
- **AR / Sensor preservation**: Camera permission flow, torch toggle, front/rear camera flip, iOS `DeviceOrientationEvent.requestPermission`, and snapshot download remain 100% intact.

---

### 2.5 `src/components/ArModelViewer.jsx`

- **Rendering approach**: Lazy dynamic import of `@google/model-viewer` Web Component (`import('@google/model-viewer')`) inside memoized `StableModelViewerCanvas`.
- **Lifecycle & resilience**:
  - Properly cleans up `error` event listener (`L91–94`) and `prefers-reduced-motion` media-query listener (`L181–182`).
  - **Minor async safety gap**: `handleRetryModelViewer` (`L319–335`) invokes `import('@google/model-viewer')` without checking whether the component has unmounted before calling `setIsScriptLoaded(true)` / `setViewerLoadError(true)`. Adding an `isMountedRef` guard eliminates potential post-unmount state updates without touching any WebXR / Scene Viewer / Quick Look attribute or slot.

---

### 2.6 `src/components/hero/OrbitalEarth.tsx`, `src/components/hero/PosterEarth.tsx`, and `src/pages/home/Hero.tsx`

- **Rendering approach**: `Hero.tsx` renders `<PosterEarth />` immediately via `<Suspense fallback={<PosterEarth />}>` and lazily loads `OrbitalEarth.tsx` (R3F + custom modular GLSL surface/clouds/atmosphere/starfield).
- **WebGL lifecycle (already strong)**:
  - `OrbitalEarth.tsx` reuses `useDevicePerformance()` + `getHeroEarthConfig()`, switches `frameloop` to `'demand'` when off-screen / tab hidden / reduced-motion, disposes all geometries and `ShaderMaterial`s on unmount, handles `webglcontextlost`/`webglcontextrestored`, clamps `rawDelta` to `0.1s`, and falls back to `<PosterEarth />`.
- **Core Web Vitals (LCP) finding in `PosterEarth.tsx`**:
  - Currently renders the Earth visual via CSS `backgroundImage: 'url(/textures/earth/earth-day.jpg)'` (`232 KB`). CSS `background-image` URLs are invisible to the browser's HTML preload scanner and cannot carry `fetchPriority="high"` or responsive `srcSet` (`earth-day-1024.jpg` is `65 KB`, 3.6× smaller for mobile viewports).
  - Converting the poster surface to an accessible decorative `<img src="/textures/earth/earth-day-1024.jpg" srcSet="/textures/earth/earth-day-1024.jpg 1024w, /textures/earth/earth-day.jpg 2048w" sizes="(max-width: 768px) 92vw, 62vw" fetchPriority="high" decoding="async" width={1024} height={512} alt="" />` preserves identical circular framing/shadows/radial mask while enabling immediate LCP discovery and mobile bandwidth savings.

---

### 2.7 `src/components/SpaceLab3D.jsx` & `src/components/CelestialLab3D.jsx`

- **Rendering approach**: R3F `<Canvas>` with `PerformanceMonitor`, `AdaptiveDpr`, `AdaptiveEvents`, `SpaceEnvironment` (`frames={1}`), `CinematicPostprocessing` (`multisampling={0}`), GSAP camera fly-to transitions, and explicit geometry/material/texture disposal.
- **Confirmed lifecycle & GPU findings**:
  1. **Missing `document.visibilitychange` Pause**: Both `SpaceLab3D.jsx` (`L607`) and `CelestialLab3D.jsx` (`L839`) bind `frameloop={isInView ? 'always' : 'never'}` without tracking `tabVisible` (`!document.hidden`). Switching browser tabs keeps their WebGL render loop + EffectComposer active in the background.
  2. **Always-On Loop When Paused / Reduced Motion**: Neither drops to `frameloop="demand"` when `autoRotate === false` or `reducedMotion === true` while in view. Pairing `frameloop={!isInView || !tabVisible ? 'never' : (autoRotate && !reducedMotion ? 'always' : 'demand')}` with `gl`/`invalidate()` inside `CameraGSAPController` keeps camera animations and `OrbitControls` smooth while dropping idle GPU draw calls to zero.
  3. **Missing WebGL-Unavailable Fallback**: Both check `contextLost` but do not guard against `!supportsWebGL` before mounting `<Canvas>`.

---

### 2.8 `src/components/ExoplanetLab.jsx`, `AdvancedMarsGlobe.jsx`, `DynamicStarfield.jsx`, and `ImageryMap.tsx`

- **`ExoplanetLab.jsx`**: Already implements `inView && tabVisible`, `webglcontextlost`/`webglcontextrestored`, `useDevicePerformance()`, and texture/shader disposal. One small gain: drop `frameloop` to `'demand'` when `reducedMotion === true` (and `OrbitControls` still triggers on-demand frames on interaction).
- **`AdvancedMarsGlobe.jsx`**: Generates procedural `CanvasTexture`s (`1024×512` albedo + `512×256` bump) and disposes both textures and `ShaderMaterial` cleanly on unmount; delta clamped to `0.1s`. Clean.
- **`DynamicStarfield.jsx`**: Deterministic GPU `Points` shader, disposes `geometry` and `material` on unmount, respects `reducedMotion`. Clean.
- **`ImageryMap.tsx`**: Leaflet with `preferCanvas: true`, `keepBuffer: 1`, `updateWhenZooming: !reducedMotion`, proper `map.remove()` and `window` pointer listener cleanup on unmount. Clean; no artificial changes needed.

---

### 2.9 `src/three/quality.ts` (Adaptive Hardware Profiles — GTX 960 2GB / i5-3330 / Mobile)

- **CONFIRMED HARDWARE MISCLASSIFICATION**:
  - `HIGH_TIER_GPU_PATTERNS` (`L61`) includes broad `/geforce/i`, which matches legacy 2GB VRAM cards such as **NVIDIA GeForce GTX 960**, **GTX 750 Ti**, and **GT 710** as "high-tier" GPUs!
  - Under `userMode === 'high'` (or on older 8-thread systems with a GTX 960 2GB), this elevates a 2GB GPU into `tier-3` (`4096px` textures, `2048px` shadow maps, `DPR 2`, `9,000` stars).
  - Replacing blanket `/geforce/i` with explicit modern GPU patterns (`RTX`, `GTX 16xx/1080/1070`, `RX 5000–7000`, `Apple M1–M9`, `Intel Arc`) and adding a `CONSTRAINED_GPU_PATTERNS` check (GTX 6xx–9xx, GT xxx, Intel HD/UHD older IGPs, Mali-4xx/Txxx, Adreno 3xx–5xx) ensures GTX 960 2GB / i5-3330 (4 cores, 8GB RAM) and lower-end mobile GPUs stay safely within **Performance (`tier-1`)** or **Balanced (`tier-2`)** without shadows or 4K textures, while exposing clear `AdaptiveRenderPreset` labels (`high` / `balanced` / `performance` / `eco`).

---

### 2.10 Bundle & Code-Splitting Dependency Graph Findings

From preflight analysis of `dist/assets`:
1. **`index-Bf-keIks.js` (`553.22 kB` / `173.43 kB` gz — >500 kB advisory)**:
   - `ProfileSurface` is imported synchronously in `src/App.tsx` instead of `lazy()`.
   - Vite 8 / Rolldown had no `build.rolldownOptions.output.codeSplitting` (manual vendor grouping), merging React core, i18next + English locale, Supabase SDK, and workspace shell code into a single monolithic 553 kB entry chunk.
2. **`ChatSurface-CF1jNJxG.js` (`655.93 kB` / `189.42 kB` gz — >500 kB advisory)**:
   - `src/workspace/chat/MessageBody.tsx` statically imports `rehype-highlight`, which pulls the full `highlight.js` common-language grammar bundle directly into `ChatSurface` synchronously on route entry — even when the user hasn't received a message with fenced code blocks yet!
   - Dynamically loading `rehype-highlight` only when a message contains fenced code blocks (`` ``` ``) AND splitting vendor markdown/highlight chunks removes >300 kB from `ChatSurface`'s immediate load without losing any syntax highlighting functionality.
3. **`three.module-D8_dohFP.js` (`716.39 kB` / `182.88 kB` gz — >500 kB advisory)**:
   - Already 100% lazy-loaded (never enters `index-*.js`, verified by `index.includes('three') === false`). It is a single upstream ES module (`three/build/three.module.js`) that cannot be safely fractured without breaking Three.js / R3F module identity — we will preserve its lazy isolation and module identity strictly.
4. **Duplicate unused source texture**: `src/assets/images/mars_surface_texture_1790781606767.jpg` (`882 KB`) duplicates `public/textures/mars.jpg` (`882 KB`) and has zero `import` references (does not enter `dist/` or `sw.js`, left untouched to avoid risky deletions outside active code).
