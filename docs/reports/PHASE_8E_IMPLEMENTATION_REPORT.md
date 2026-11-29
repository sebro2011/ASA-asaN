# COSMORA — Phase 8E Implementation Report
## Grounded NOVA AI, Local-Model Resilience & Offline Truthfulness

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`

---

## 1. Summary of Changes

1. **Canonical Provider Priority & Security Boundary Preserved:**
   - Verified `server/novaChat.js` preserves the exact priority chain `Arena → OpenRouter → Gemini → Optional Local Loopback (127.0.0.0/8, ::1) → Bundled Offline`, `Cache-Control: no-store`, and server timeouts.
   - Aligned `src/workspace/settings/AiStatusCard.tsx` display order to `['arena', 'openrouter', 'gemini', 'local']`.
2. **Cached-NASA Offline Grounding with UTC Citations (`src/workspace/chat/offlineGrounding.ts`):**
   - Scans only genuinely cached, non-expired NASA envelopes already on device (`earth_intel_cache_v1:*`, `cosmora.nasa.cache.*`, `nasa_cache_*`) with explicit UTC timestamps (`[Cached UTC: ...; not live telemetry]`).
   - Attaches bounded relevant snapshots to NOVA chat evidence and prints UTC citation footers on fallback replies — emitting zero fabricated data when device cache is empty.
3. **Strict Markdown URL Allowlist (`src/workspace/chat/MessageBody.tsx`):**
   - Exported `safeMarkdownHref()` enforcing explicit `https:`, `http:`, and `mailto:` schemes only, blocking control-character smuggling (`java\tscript:`), protocol-relative (`//evil.example`), `javascript:`, `vbscript:`, `data:`, `blob:`, and `file:` URIs via both `urlTransform` and custom `a`/`img` renderers.
4. **Deterministic Conversation Compaction (`src/workspace/chat/chatClient.ts`):**
   - Added `compactHistoryWindow()` preserving recent turns inside `HISTORY_WINDOW` (`12`) and `23 KiB` serialized ceilings while prepending a verbatim topic summary of dropped user turns (zero fabrication, latest user turn never truncated).
5. **Trilingual Provider/Fallback Status Chips & Hardware/VRAM Advisories:**
   - Added `classifyProviderStatus()` + localized EN/SI/TA chips (`Live AI`, `Local Loopback`, `Offline Engine`, `Fallback`) on assistant messages in `ChatSurface.tsx`.
   - Added `src/lib/localModelAdvisories.ts` (`LOCAL_MODEL_HARDWARE_TIERS`, `recommendLocalModelTier`) surfaced in `AiStatusCard.tsx` for transparent VRAM/quantization/loopback guidance.

---

## 2. Verification Results

- `npm run build:api`, `npm run lint`, `npm run test:phase8e` (`5/5`), `npm run test:nova-chat`, `npm run test:nova-local-inference`, `npm run test:nova-diagnostics`, `npm run test:nova-resilience`, `npm run test:nova-routes`, `npm run test:workspace`, `npm run test:phase4-webgl-perf`, `npm run test:phase7-1`, `npm run test:a11y`, `npm run test:any-budget`, `npm run test:docs-links`: **`PASS`**.
- Live cloud provider & real Ollama loopback inference probes: **`NOT MEASURED`** in sandbox (no paid keys or local Ollama daemon; tracked in Phase 8H).
