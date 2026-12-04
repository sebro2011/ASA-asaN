# COSMORA — Optional Real-Browser E2E & Accessibility Suite

`scripts/e2e/run-browser-qa.mjs` runs real-browser checks against a locally started production server (`NODE_ENV=production node --import tsx server.ts` serving `dist/`).

## Why Browsers Are Not Auto-Downloaded

Browser binaries (Chromium/Firefox/WebKit) are hundreds of megabytes and are intentionally **not** downloaded automatically during `npm install` or `npm test`. In environments without a browser runtime (such as headless CI containers or offline sandboxes), running `npm run test:e2e` reports an honest `NOT MEASURED` JSON payload without fabricating a passing result.

## Setup on a QA Workstation or Browser-Enabled CI Runner

```bash
# 1. Install Playwright and axe-core (free, open-source dev dependencies)
npm install -D playwright @axe-core/playwright

# 2. Install the Chromium browser binary explicitly
npx playwright install chromium

# 3. Build production artifacts and execute the strict browser gate
npm run build
npm run test:e2e -- --strict
```

## What `npm run test:e2e` Verifies

1. All core routes (`/`, `/explore`, `/explore/earth`, `/explore/ar`, `/workspace`, `/chat`, `/forge`, `/cosmovision`, `/settings`) return `200 OK` and mount `#root` with zero uncaught page errors.
2. Zero Content-Security-Policy (CSP) console violations under production headers.
3. Viewport reflow widths corresponding to `100%` (`1280px`), `200%` (`640px`), `300%` (`427px`), and `400%` (`320px`) check `document.documentElement.scrollWidth <= window.innerWidth`.
4. WCAG 2.1 A/AA critical & serious accessibility checks via `@axe-core/playwright` (when installed).
5. Workspace drawer navigation, close button and backdrop, plus command-palette input and Escape, using real pointer hit-testing at phone and tablet widths.
6. Workspace home composer interaction and reflow at phone and desktop widths, with a still poster instead of video under reduced motion.
7. APOD archive viewport reflow, date selection, Escape, and real pointer hit-testing over the image card using a mocked APOD record.
8. Welcome screen reflow and artwork plus the startup preference, begin action and Escape at phone and desktop widths.
