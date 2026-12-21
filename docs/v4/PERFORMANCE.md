# Performance comparison

Same Cloud checkout and lockfile, Node 24.22.3. The reference is a production build of 1542e2f made before application changes. Byte totals count the static dist directory and separate JS files in dist/assets. The per-file gzip sum uses level 6. Build log kB values are decimal. The PWA checker reports MiB.

| Metric | Reference | V4 preview |
| --- | ---: | ---: |
| Built directory, bytes | 27,472,566 | 27,562,829 |
| Asset JS files | 118 | 123 |
| All asset JS, bytes | 5,910,229 | 5,993,967 |
| Sum of individually gzipped JS, bytes | 1,701,026 | 1,738,236 |
| Main index JS, gzip kB | 95.75 | 96.95 |
| Explore route JS, gzip kB | 58.60 | 58.58 |
| Main CSS, gzip kB | 38.28 | 38.28 |
| Largest Three chunk, raw kB | 716.39 | 716.39 |
| Precache entries | 138 | 138 |
| PWA checker size | 4.42 MiB | 4.37 MiB |
| One observed npm run build wall time | 19.673 s | 11.049 s |

Aggregate JS increased by 83,738 bytes raw. The initial V4 install check failed at 4.51 MiB. Companion files for already on-demand views, including the exoplanet texture worker, moved to runtime caching. The cache now handles worker destinations. The original 4.5 MiB cap remains. The first online load of a deferred view can cost more. Universe X ran after a fresh production install and offline reload.

The lab controller and style chunks add 4.04 kB and 2.49 kB gzip when visited. Universe X adds a 4.19 kB gzip view, a 9.94 kB raw dedicated worker and shared chunks. These numbers exclude browser parse time and network protocol overhead. The new 3D scene is loaded only when requested or enabled by the quality tier. It uses procedural meshes, demand rendering and the existing pixel-ratio budget. The lensed view draws at 460 × 276 in Eco and 1000 × 600 otherwise. It recomputes on disk changes. The existing Three asset exceeds Vite's 500 kB warning threshold. No warning threshold was raised.

## Kernel benchmark

Run `node --import tsx scripts/benchmark-v4.mjs`. This compares the shared solver's original invocation with the new public invocation on the same four-body input, 730.5 days, 12-hour step and 501 target samples, alternating order with 5 warmups and 31 measured calls each.

| Invocation | Steps | Stored samples | Median | p95 | Peak sampled relative energy error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Legacy behavior | 1,461 | 732 | 1.583 ms | 5.634 ms | 9.555 × 10⁻⁹ |
| Universe X, swept contacts | 1,461 | 488 | 1.218 ms | 3.901 ms | 9.555 × 10⁻⁹ |

Different sample counts result from the legacy floor stride and V4 ceiling stride. The kernel comparison excludes worker startup, structured cloning, painting and network latency. It demonstrates the sampling tradeoff. Build time and sub-millisecond differences between medians are sensitive to load and cache warmth. No claim of a sustained speedup, phone frame rate, Web Vitals score or long-session memory stability follows from these runs.
