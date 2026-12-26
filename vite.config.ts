import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production' || process.env.NODE_ENV === 'production';
  return {
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-supabase',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-i18n',
                test: /node_modules[\\/](i18next|react-i18next)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-highlight',
                test: /node_modules[\\/](highlight\.js|lowlight|rehype-highlight)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-markdown',
                test: /node_modules[\\/](react-markdown|remark-|rehype-|unified|mdast-|hast-|micromark|unist-|vfile|property-information|comma-separated-tokens|space-separated-tokens|decode-named-character-reference|character-entities)/,
                priority: 15,
              },
              // Bundle split: isolate heavy route-level deps so initial Explore chunk stays lean
              {
                name: 'vendor-motion',
                test: /node_modules[\\/]framer-motion[\\/]/,
                priority: 18,
              },
              {
                name: 'vendor-leaflet',
                test: /node_modules[\\/]leaflet[\\/]/,
                priority: 18,
              },
              {
                name: 'vendor-recharts',
                test: /node_modules[\\/](recharts|d3-.*|victory-.*)[\\/]/,
                priority: 17,
              },
            ],
          },
        },
      },
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify(isProduction ? 'production' : (process.env.NODE_ENV || 'production')),
    },
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        // Prompt-driven updates (Phase 8B): VitePWA keeps registerType 'prompt'
        // and /registerSW.js is the single authoritative registrar. The runtime
        // layer (src/lib/pwaUpdate.ts) then activates a waiting worker
        // automatically when no unsaved drafts exist (default on,
        // `nova_auto_update=off` opts out) and shows the draft-safe banner when
        // it must not reload for the user.
        registerType: 'prompt',
        // `auto` injects an inline registration script into index.html, which is
        // the other reason script-src needed 'unsafe-inline'. An external
        // /registerSW.js keeps the CSP at 'self' and is the single authoritative
        // Service Worker registrar.
        injectRegister: 'script',
        // Keep the lightweight stills available offline; the ambient video is on demand.
        includeAssets: ['favicon.ico', 'manifest.json', 'media/nova-ai-poster.jpg', 'images/welcome-cosmos.webp', 'images/cosmora-nebula.webp', 'images/orb-*.webp'],
        manifest: false, // Use public/manifest.json directly
        workbox: {
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          // Navigations fall back to the cached app shell. That must never apply
          // to the API: otherwise opening /api/nova/config in a tab (or curling
          // it from a browser session) returns index.html instead of JSON, which
          // is exactly how a healthy endpoint looks broken.
          navigateFallbackDenylist: [/^\/api\//],
          // Exclude legacy `.woff` (superseded by `.woff2` on all evergreen browsers)
          // so mobile install does not download duplicate webfonts.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
          // Keep install-time precache lean (target <= 4.5 MiB):
          //  - crawler-only og-image, archived legacy brand icons, standalone.html
          //  - heavyweight on-demand 3D/AR/WebGL chunks (cached immediately on first
          //    use via the `cosmora-ondemand-assets` runtime CacheFirst route below).
          globIgnores: [
            '**/brand/og-image.png',
            '**/brand/legacy/**',
            'standalone.html',
            // Safari requests its installation icon online. Keep room for NOVA's
            // trilingual topic model without dropping route or language files.
            'apple-touch-icon.png',
            // Installation artwork is fetched by the OS from the manifest, never by
            // the shell. Two 512px PNGs are 280 KB of the install budget for no
            // offline capability, and the shell opening without them is identical.
            'brand/icon-512.png',
            'pwa-maskable-512x512.png',
            // Inter ships Cyrillic, Greek and Vietnamese subsets that this app can
            // never render: its only languages are English, Sinhala and Tamil, and
            // those scripts use Noto. They stay online-on-demand (the @font-face
            // unicode-range keeps them off the wire for our copy), so dropping them
            // from the precache costs no glyph the UI can display.
            'assets/inter-cyrillic*.woff2',
            'assets/inter-greek*.woff2',
            'assets/inter-vietnamese*.woff2',
            // Duplicate root icon copies already satisfied by brand/icon-192.png & brand/icon-512.png in manifest.json
            'logo.png',
            'pwa-512x512.png',
            'pwa-192x192.png',
            // Heavyweight on-demand 3D, AR, mapping, charting & syntax-highlighting chunks
            // (cached immediately on first use via `cosmora-ondemand-assets` CacheFirst below).
            // P0-A: vendor-supabase (216 KB) is dynamically imported via getCloudClient() only
            // when workspace/auth/community routes need it — never on initial home load.
            // Exclude from precache so home avoids 216 KB parse; runtimeCaching still caches it 30d.
            // Keep the home and chat routes, their static dependencies and both
            // other language bundles available after the first install. They
            // still load on demand at runtime. CI caps the precache at 4.5 MiB.
            'assets/three.module-*.js',
            'assets/model-viewer-*.js',
            'assets/Space3DViewer-*.js',
            'assets/react-three-fiber*.js',
            'assets/proceduralTextures-*.js',
            'assets/CelestialLab3D-*.js',
            'assets/SpaceLab3D-*.js',
            'assets/ARStarMap-*.js',
            'assets/ARPlanetViewer-*.js',
            'assets/ArModelViewer-*.js',
            'assets/AdvancedMarsGlobe-*.js',
            'assets/Globe3D-*.js',
            'assets/BarChart-*.js',
            'assets/leaflet-src-*.js',
            'assets/vendor-supabase-*.js',
            'assets/vendor-recharts-*.js',
            'assets/vendor-leaflet-*.js',
            // Heavy online tools stay on demand.
            'assets/EarthIntelligenceLabRoute-*.js',
            // Lab-only assets use the existing on-demand route. Each city
            // loads just its own network weights on first selection.
            'assets/CosmoraV3-*.*',
            'assets/colombo-*.js',
            'assets/jaffna-*.js',
            'assets/kandy-*.js',
            'assets/GravityLab-*.js',
            'assets/ForgeSurfaceRoute-*.js',
            'assets/CommunityPage-*.js',
            'assets/IntelligenceSurface-*.js',
            'assets/GuardianSurfaceRoute-*.js',
            'assets/MissionsTimeline-*.js',
            'assets/SpaceShortsPage-*.js',
            // Companion assets follow their already-on-demand routes.
            'assets/SpaceShortsPage-*.css',
            'assets/exoplanet.worker-*.js',
            'assets/ColonyScene-*.js',
            'assets/OrbitControls-*.js',
            'assets/ResearchCommunity-*.js',
            'assets/vendor-leaflet-*.css',
            'assets/ISSTrackerRoute-*.js',
            'assets/RocketLaunchSimulator-*.js',
            'assets/AsteroidRadar-*.js',
            'assets/ExoplanetLab-*.js',
            'assets/EPICViewer-*.js',
            'assets/MarsRoverPhotos-*.js',
            'assets/MarsArchiveExplorer-*.js',
            'assets/CosmicCalendar-*.js',
            'assets/SpaceQuizModule-*.js',
            'assets/SmartSpaceQuiz-*.js',
            'assets/ImageryMap-*.js',
            'assets/Globe3D-*.js',
            'assets/AiEarthViewer-*.js',
            'assets/ARPlanetViewer-*.js',
          ],
          runtimeCaching: [
            {
              // First match wins, so this must stay above every caching route.
              // 1) Home-page tiles (`/api/apod`, `/api/iss`, `/api/asteroids/neows`)
              //    keep their own provenance-aware cache (`withLastKnown`) that
              //    explicitly labels cached data and its retrieval time.
              // 2) Private, authenticated, AI, health, config, and live hotspot
              //    endpoints must NEVER be stored in Service Worker caches so
              //    private responses or stale health/hotspot states cannot leak
              //    or masquerade as live data.
              urlPattern: ({ url }) =>
                url.pathname === '/api/apod' ||
                url.pathname === '/api/iss' ||
                url.pathname === '/api/asteroids/neows' ||
                url.pathname === '/api/health' ||
                url.pathname === '/api/translate' ||
                url.pathname === '/api/gemini-live-token' ||
                url.pathname === '/api/earth/power' ||
                url.pathname === '/api/earth/health' ||
                url.pathname === '/api/earth/analyst' ||
                url.pathname.startsWith('/api/earth/firms') ||
                url.pathname.startsWith('/api/nova/') ||
                url.pathname.startsWith('/api/workspace/') ||
                url.pathname.startsWith('/api/community/') ||
                url.pathname.startsWith('/api/guardian/') ||
                url.pathname.startsWith('/api/forge/') ||
                url.pathname.startsWith('/api/observatory/') ||
                url.pathname.startsWith('/api/youtube/'),
              handler: 'NetworkOnly'
            },
            {
              // Hashed on-demand JS/CSS chunks excluded from install-time precache
              // (3D/AR/WebGL views) are immutable and cached immediately on first use
              // so returning offline works without bloating initial mobile install.
              urlPattern: ({ url, request }) =>
                url.origin === self.location.origin &&
                url.pathname.startsWith('/assets/') &&
                (request.destination === 'script' || request.destination === 'worker' || request.destination === 'style'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'cosmora-ondemand-assets',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              // POWER responses carry retrieval timestamps and have their own
              // provenance-aware cache. A service-worker fallback would return
              // old data without marking it cached, so do not cache it here.
              urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/api/earth/') && url.pathname !== '/api/earth/power',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'earth-intelligence-api',
                networkTimeoutSeconds: 12,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 3 // 3 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              // NASA GIBS imagery tiles: CacheFirst so panning/zooming back over
              // previously seen areas is instant and works offline.
              urlPattern: ({ url }) => url.hostname.endsWith('gibs.earthdata.nasa.gov'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'gibs-imagery-tiles',
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 21 // 21 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: ({ url }) => 
                url.pathname.startsWith('/api/iss') ||
                url.pathname.startsWith('/api/epic') ||
                url.pathname.startsWith('/api/asteroids') ||
                url.pathname.startsWith('/api/exoplanets') ||
                url.pathname.startsWith('/api/nasa-archive') ||
                url.pathname.startsWith('/api/missions'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'nasa-mission-telemetry',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 14 // 14 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              // Only image requests belong in this long-lived cache. Matching
              // hostnames also captured NASA JSON and made it stale for 60 days.
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: 'nasa-imagery-assets',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 60 // 60 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        },
        devOptions: {
          enabled: false,
          type: 'module'
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        // The default decoder instantiates WASM at import time, even for our
        // uncompressed GLBs. Use meshoptimizer's JS decoder under the strict CSP.
        'three/examples/jsm/libs/meshopt_decoder.module.js': path.resolve(__dirname, 'node_modules/meshoptimizer/meshopt_decoder_reference.js'),
        three: path.resolve(__dirname, 'node_modules/three'),
        '@react-three/fiber': path.resolve(__dirname, 'node_modules/@react-three/fiber'),
        '@react-three/drei': path.resolve(__dirname, 'node_modules/@react-three/drei'),
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
      dedupe: [
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        '@react-three/postprocessing',
        'postprocessing',
        'react',
        'react-dom',
        'react-i18next',
        'framer-motion'
      ],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-i18next',
        'i18next',
        'framer-motion',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        'lucide-react',
        '@react-three/postprocessing',
        'postprocessing',
        'three-stdlib',
        'gsap',
        'leaflet',
        'recharts',
        // C: @supabase/supabase-js is dynamically imported in getCloudClient — keep it
        // out of initial optimizeDeps so anonymous visitors don't pre-bundle 216KB
      ],
      dedupe: [
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        '@react-three/postprocessing',
        'postprocessing',
        'react',
        'react-dom',
        'react-i18next',
        'framer-motion'
      ],
    },
    server: {
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Allow proxied sandbox preview hosts (e.g. *.e2b.app) to reach the dev server
      allowedHosts: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
      },
    },
  };
});
