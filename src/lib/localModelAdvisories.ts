/**
 * Phase 8E — Local-Model Hardware / VRAM Advisories & Canonical Provider Order.
 *
 * Pure deterministic guidance for operators enabling optional loopback local
 * inference (Ollama, llama.cpp, or OpenAI-compatible local runtime).
 */

export const NOVA_CANONICAL_PROVIDER_PRIORITY = Object.freeze([
  'arena',
  'openrouter',
  'gemini',
  'local-loopback',
  'bundled-offline',
] as const);

export interface LocalModelHardwareTier {
  readonly id: 'cpu-or-4gb' | 'vram-8gb' | 'vram-16gb' | 'vram-24gb-plus';
  readonly hardwareLabel: string;
  readonly minVramGb: number;
  readonly recommendedParams: string;
  readonly quantization: string;
  readonly contextCapTokens: number;
  readonly guidance: string;
}

export const LOCAL_MODEL_HARDWARE_TIERS: readonly Readonly<LocalModelHardwareTier>[] =
  Object.freeze([
    Object.freeze({
      id: 'cpu-or-4gb',
      hardwareLabel: 'CPU-only or <= 4 GB VRAM',
      minVramGb: 0,
      recommendedParams: '1.5B–3B',
      quantization: 'Q4_K_M',
      contextCapTokens: 4096,
      guidance: 'Fast loopback Q&A with low memory overhead; keep thinking depth at Auto or Flash.',
    }),
    Object.freeze({
      id: 'vram-8gb',
      hardwareLabel: '6–8 GB VRAM GPU',
      minVramGb: 6,
      recommendedParams: '7B–8B',
      quantization: 'Q4_K_M',
      contextCapTokens: 8192,
      guidance: 'Balanced astronomy Q&A and structured summaries within a 15–30s loopback timeout.',
    }),
    Object.freeze({
      id: 'vram-16gb',
      hardwareLabel: '12–16 GB VRAM GPU',
      minVramGb: 12,
      recommendedParams: '14B',
      quantization: 'Q4_K_M',
      contextCapTokens: 16384,
      guidance: 'Strong multi-step synthesis for longer grounded transcripts and orbital calculations.',
    }),
    Object.freeze({
      id: 'vram-24gb-plus',
      hardwareLabel: '24+ GB VRAM / Unified Memory',
      minVramGb: 24,
      recommendedParams: '27B–32B',
      quantization: 'Q4_K_M / Q5_K_M',
      contextCapTokens: 32768,
      guidance: 'Deep local scientific reasoning on operator hardware while staying strictly on loopback.',
    }),
  ]);

export function recommendLocalModelTier(input: {
  vramGb?: number | null;
  ramGb?: number | null;
}): Readonly<LocalModelHardwareTier> {
  const vram = typeof input.vramGb === 'number' && Number.isFinite(input.vramGb) ? input.vramGb : 0;
  if (vram >= 24) return LOCAL_MODEL_HARDWARE_TIERS[3];
  if (vram >= 12) return LOCAL_MODEL_HARDWARE_TIERS[2];
  if (vram >= 6) return LOCAL_MODEL_HARDWARE_TIERS[1];
  return LOCAL_MODEL_HARDWARE_TIERS[0];
}
