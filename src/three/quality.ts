/**
 * Adaptive 4-tier GPU quality engine for COSMORA 3D scenes.
 *
 * Pure, DOM-free classification so both React hooks and Node unit tests evaluate
 * identical tier decisions:
 *
 *   tier-0 — Eco / Poster fallback (no WebGL, software rasterizer, Save-Data,
 *            ultra-constrained hardware, or explicit user Eco selection)
 *   tier-1 — Mobile / Lite WebGL (capable phones & 4-core laptops; no shadows
 *            or postprocessing so frame pacing stays near 60 FPS)
 *   tier-2 — Standard Desktop WebGL (full shaders, subtle bloom, no MSAA)
 *   tier-3 — Ultra Cinematic WebGL (high-end multi-core desktop GPUs)
 */

export type GpuTier = 'tier-0' | 'tier-1' | 'tier-2' | 'tier-3';

export type AdaptiveRenderPreset = 'eco' | 'performance' | 'balanced' | 'high';

export type PerformanceMode = 'auto' | 'optimized' | 'high';

export interface HardwareProbe {
  cores: number;
  memoryGB: number | null;
  isMobile: boolean;
  supportsWebGL: boolean;
  supportsWebGL2: boolean;
  gpuRenderer: string;
  isSoftwareWebGL: boolean;
  saveData?: boolean;
}

export interface QualityProfile {
  readonly tier: GpuTier;
  readonly preset: AdaptiveRenderPreset;
  readonly label: string;
  readonly enableWebGL: boolean;
  readonly dpr: readonly [number, number];
  readonly sphereSegments: number;
  readonly atmosphereSegments: number;
  readonly starCount: number;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly enablePostprocessing: boolean;
  readonly postprocessingMultisampling: number;
  readonly enableClouds: boolean;
  readonly enableOrbitTrails: boolean;
  readonly anisotropy: number;
  readonly maxTextureSize: number;
  readonly environmentResolution: number;
}

export interface GpuClassification {
  readonly tier: GpuTier;
  readonly profile: Readonly<QualityProfile>;
  readonly reason: string;
}

const SOFTWARE_RENDERER_PATTERNS: readonly RegExp[] = [
  /swiftshader/i,
  /llvmpipe/i,
  /softpipe/i,
  /software/i,
  /basic render/i,
  /microsoft basic/i,
  /mesa offscreen/i,
];

/**
 * Legacy 2GB–4GB entry/mid-legacy GPUs (e.g. GTX 960, GTX 960M, GTX 1050 / Ti,
 * GTX 750 Ti, GT 710, MX150–MX450) and older integrated / mobile GPUs that
 * should remain capped at Balanced/Performance rather than enabling 4K
 * textures, 2048px shadow maps, or DPR 2.
 */
const CONSTRAINED_GPU_PATTERNS: readonly RegExp[] = [
  /\bgtx\s*(?:[456789]\d\d|1050)(?:m|\s*ti)?\b/i,
  /\bgt\s*\d{3,4}m?\b/i,
  /\bmx\s*[12345]\d0\b/i,
  /intel.*(?:hd|uhd)\s*graphics\s*(?:[23456]\d{2,3})\b/i,
  /intel.*iris\s*(?:plus|pro)?\s*graphics\s*[56]\d{2}\b/i,
  /amd\s*radeon(?:\(tm\))?\s*(?:r[23457]\b|vega\s*[368]\b|graphics\b(?!.*rx))/i,
  /mali-[4t]\d{2}/i,
  /adreno\s*(?:\(tm\)\s*)?[345]\d{2}\b/i,
  /powervr\s*sgx/i,
];

const MASKED_OR_GENERIC_GPU_PATTERNS: readonly RegExp[] = [
  /^mozilla$/i,
  /^webkit\s*webgl$/i,
  /^angle$/i,
  /^(?:generic|unknown|webgl)$/i,
];

const HIGH_TIER_GPU_PATTERNS: readonly RegExp[] = [
  /\brtx\b/i,
  /\bgtx\s*(16\d\d|10[78]\d)\b/i,
  /radeon\s*(rx\s*[56789]\d{3}|pro|vii)/i,
  /apple\s*m[1-9]/i,
  /apple\s*gpu/i,
  /quadro/i,
  /intel.*arc(?:\(tm\))?\s*[ab]/i,
];

export const QUALITY_PROFILES: Readonly<Record<GpuTier, Readonly<QualityProfile>>> = Object.freeze({
  'tier-0': Object.freeze({
    tier: 'tier-0',
    preset: 'eco',
    label: 'Eco Parallax',
    enableWebGL: false,
    dpr: [1, 1] as const,
    sphereSegments: 0,
    atmosphereSegments: 0,
    starCount: 0,
    enableShadows: false,
    shadowMapSize: 0,
    enablePostprocessing: false,
    postprocessingMultisampling: 0,
    enableClouds: false,
    enableOrbitTrails: false,
    anisotropy: 1,
    maxTextureSize: 1024,
    environmentResolution: 0,
  }),
  'tier-1': Object.freeze({
    tier: 'tier-1',
    preset: 'performance',
    label: 'WebGL Lite',
    enableWebGL: true,
    dpr: [1, 1.25] as const,
    sphereSegments: 48,
    atmosphereSegments: 36,
    starCount: 1800,
    enableShadows: false,
    shadowMapSize: 0,
    enablePostprocessing: false,
    postprocessingMultisampling: 0,
    enableClouds: true,
    enableOrbitTrails: false,
    anisotropy: 2,
    maxTextureSize: 1024,
    environmentResolution: 64,
  }),
  'tier-2': Object.freeze({
    tier: 'tier-2',
    preset: 'balanced',
    label: 'WebGL Standard',
    enableWebGL: true,
    dpr: [1, 1.5] as const,
    sphereSegments: 64,
    atmosphereSegments: 48,
    starCount: 5000,
    enableShadows: false,
    shadowMapSize: 1024,
    enablePostprocessing: true,
    postprocessingMultisampling: 0,
    enableClouds: true,
    enableOrbitTrails: true,
    anisotropy: 4,
    maxTextureSize: 2048,
    environmentResolution: 128,
  }),
  'tier-3': Object.freeze({
    tier: 'tier-3',
    preset: 'high',
    label: 'WebGL Ultra',
    enableWebGL: true,
    dpr: [1, 2] as const,
    sphereSegments: 96,
    atmosphereSegments: 64,
    starCount: 9000,
    enableShadows: true,
    shadowMapSize: 2048,
    enablePostprocessing: true,
    postprocessingMultisampling: 0,
    enableClouds: true,
    enableOrbitTrails: true,
    anisotropy: 8,
    maxTextureSize: 4096,
    environmentResolution: 256,
  }),
});

export function isSoftwareRendererName(renderer: string): boolean {
  if (!renderer) return false;
  return SOFTWARE_RENDERER_PATTERNS.some((pattern) => pattern.test(renderer));
}

export function isConstrainedGpuName(renderer: string): boolean {
  if (!renderer || isSoftwareRendererName(renderer)) return false;
  return CONSTRAINED_GPU_PATTERNS.some((pattern) => pattern.test(renderer));
}

export function isMaskedOrUnknownGpuName(renderer: string): boolean {
  const trimmed = (renderer || '').trim();
  if (!trimmed) return true;
  return MASKED_OR_GENERIC_GPU_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function isHighTierGpuName(renderer: string): boolean {
  if (
    !renderer ||
    isSoftwareRendererName(renderer) ||
    isConstrainedGpuName(renderer) ||
    isMaskedOrUnknownGpuName(renderer)
  ) {
    return false;
  }
  return HIGH_TIER_GPU_PATTERNS.some((pattern) => pattern.test(renderer));
}

export function getQualityProfile(tier: GpuTier): Readonly<QualityProfile> {
  return QUALITY_PROFILES[tier];
}

/**
 * Classifies hardware capabilities and user mode into one of the four quality
 * tiers while honouring explicit Eco/High user overrides safely.
 */
export function classifyGpuTier(
  probe: HardwareProbe,
  userMode: PerformanceMode = 'auto',
): GpuClassification {
  if (!probe.supportsWebGL) {
    return {
      tier: 'tier-0',
      profile: QUALITY_PROFILES['tier-0'],
      reason: 'WebGL unavailable',
    };
  }

  if (userMode === 'optimized') {
    return {
      tier: 'tier-0',
      profile: QUALITY_PROFILES['tier-0'],
      reason: 'Eco Parallax mode enabled',
    };
  }

  const software = probe.isSoftwareWebGL || isSoftwareRendererName(probe.gpuRenderer);
  const constrainedGpu = isConstrainedGpuName(probe.gpuRenderer);
  const maskedOrUnknownGpu = isMaskedOrUnknownGpuName(probe.gpuRenderer);
  const ultraLowHardware =
    (probe.memoryGB !== null && probe.memoryGB <= 2) || probe.cores <= 2;

  // Never blindly promote masked, empty, integrated, or unrecognized GPUs to
  // tier-3 Ultra solely because CPU cores >= 8 and WebGL2 is present.
  const highEndDesktop =
    !probe.isMobile &&
    !software &&
    !constrainedGpu &&
    !maskedOrUnknownGpu &&
    probe.supportsWebGL2 &&
    probe.cores >= 8 &&
    (probe.memoryGB === null || probe.memoryGB >= 8) &&
    isHighTierGpuName(probe.gpuRenderer);

  if (userMode === 'high') {
    if (software) {
      return {
        tier: 'tier-1',
        profile: QUALITY_PROFILES['tier-1'],
        reason: 'Manual WebGL override on software renderer',
      };
    }
    if (ultraLowHardware) {
      return {
        tier: 'tier-1',
        profile: QUALITY_PROFILES['tier-1'],
        reason: 'Manual WebGL override (low-memory/CPU safe cap)',
      };
    }
    const targetTier: GpuTier = highEndDesktop ? 'tier-3' : 'tier-2';
    return {
      tier: targetTier,
      profile: QUALITY_PROFILES[targetTier],
      reason: probe.isMobile
        ? 'Manual high-quality WebGL override (mobile)'
        : constrainedGpu
          ? 'Manual high-quality WebGL override (VRAM-capped Balanced)'
          : maskedOrUnknownGpu
            ? 'Manual high-quality WebGL override (unknown GPU Balanced cap)'
            : 'Manual high-quality WebGL override',
    };
  }

  // Auto mode classification.
  if (software) {
    return {
      tier: 'tier-0',
      profile: QUALITY_PROFILES['tier-0'],
      reason: 'Software WebGL rasterizer',
    };
  }

  if (probe.saveData) {
    return {
      tier: 'tier-0',
      profile: QUALITY_PROFILES['tier-0'],
      reason: 'Data Saver preference active',
    };
  }

  const ultraLowReasons: string[] = [];
  if (probe.memoryGB !== null && probe.memoryGB <= 2) {
    ultraLowReasons.push(`Low memory (${probe.memoryGB}GB RAM)`);
  }
  if (probe.cores <= 2) {
    ultraLowReasons.push(`Limited CPU (${probe.cores} cores)`);
  }
  if (ultraLowReasons.length > 0) {
    return {
      tier: 'tier-0',
      profile: QUALITY_PROFILES['tier-0'],
      reason: ultraLowReasons.join(' • '),
    };
  }

  const liteReasons: string[] = [];
  if (probe.isMobile) liteReasons.push('Mobile GPU');
  if (probe.memoryGB !== null && probe.memoryGB <= 4) liteReasons.push(`${probe.memoryGB}GB RAM`);
  if (probe.cores <= 4) liteReasons.push(`${probe.cores} CPU cores`);
  if (constrainedGpu && probe.cores <= 4) liteReasons.push('Legacy 2GB-class GPU');

  if (liteReasons.length > 0) {
    return {
      tier: 'tier-1',
      profile: QUALITY_PROFILES['tier-1'],
      reason: `${liteReasons.join(' • ')} (WebGL Lite)`,
    };
  }

  if (highEndDesktop) {
    return {
      tier: 'tier-3',
      profile: QUALITY_PROFILES['tier-3'],
      reason: 'High-end desktop GPU',
    };
  }

  return {
    tier: 'tier-2',
    profile: QUALITY_PROFILES['tier-2'],
    reason: constrainedGpu
      ? 'Legacy GPU (Balanced VRAM cap)'
      : maskedOrUnknownGpu
        ? 'Masked or unknown GPU renderer (conservative Balanced cap)'
        : 'Standard desktop GPU',
  };
}
