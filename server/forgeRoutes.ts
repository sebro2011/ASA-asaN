/**
 * NOVA HYPOTHESIS FORGE — HTTP surface.
 *
 * Mounted at `/api/forge` (see server.ts). Endpoints:
 *   GET  /api/forge/catalogue    dataset registry + capability flags (no secrets)
 *   POST /api/forge/interpret    question → structured request, hypotheses, plan
 *   POST /api/forge/passport.pdf  render validated text blocks with embedded fonts
 *   POST /api/forge/investigate  full pipeline: retrieve → analyse → evidence → passport input
 *   POST /api/forge/assistant    contextual research assistant for one project
 *
 * Protections: per-IP rate limits per endpoint, strict body validation, no key
 * material in any response, `Cache-Control: no-store` on POSTs, and a bounded
 * request body (the global Express JSON limit).
 */

import { renderPassport, validBlocks } from './forge/pdf';
import { randomUUID } from 'node:crypto';
import { parseDesign, prepare } from '../src/lib/forge/study';
import { evaluateStudy } from '../src/lib/forge/studyAnalysis';
import { retrieveDatasets } from './forge/connectors';
import { nasaKeyMode } from './forge/investigate';
import express, { type Request, type Response } from 'express';
import { cataloguePayload, interpretQuestion, investigate, validateQuestion } from './forge/investigate';
import type { FetchLike } from './forge/connectors';
import {
  runProjectAssistant,
  validateAssistantQuestion,
  validateContextPayload,
  type AssistantRun,
} from './forge/projectAssistant';
import type { ProviderAdapter } from './earth/providerOrchestrator';

type Bucket = { count: number; resetAt: number };

/** Per-router limiter state, so two routers in one process cannot share a budget. */
function createRateLimit(buckets: Map<string, Bucket>, name: string, max: number, windowMs: number) {
  return (req: Request, res: Response, next: () => void) => {
    // Let Express resolve the address using the application's trust proxy policy.
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${name}:${ip}`;
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many investigation requests. Please wait before running another.',
        retryAfter,
      });
    }
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    return next();
  };
}

/**
 * Dependencies are injectable so the test suite can run the real routes against
 * fixture payloads without any outbound network access.
 */
export interface ForgeRouterDeps {
  fetchImpl?: FetchLike;
  now?: () => Date;
  nasaKey?: string | null;
  timeoutMs?: number;
  /** Isolated connector cache; tests pass a fresh map per server. */
  cache?: Map<string, never>;
  /** Injected provider chain for the research assistant; tests supply stubs. */
  assistantProviders?: ProviderAdapter[];
  assistantTimeoutMs?: number;
}

export function createForgeRouter(deps: ForgeRouterDeps = {}) {
  const router = express.Router();
  const buckets = new Map<string, Bucket>();
  const rateLimit = (name: string, max: number, windowMs: number) =>
    createRateLimit(buckets, name, max, windowMs);

  const nasaKey = () => {
    if (deps.nasaKey !== undefined) return deps.nasaKey;
    const configured = process.env.NASA_API_KEY;
    return configured && configured.trim() ? configured.trim() : 'DEMO_KEY';
  };

  router.get('/catalogue', rateLimit('forge-catalogue', 60, 60_000), (_req, res) => {
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.json(cataloguePayload(nasaKey()));
  });

  router.post('/interpret', rateLimit('forge-interpret', 40, 60_000), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const validation = validateQuestion(req.body?.question);
    if (validation) {
      return res.status(validation.status).json({
        ok: false,
        code: validation.code,
        error: validation.message,
      });
    }
    try {
      const now = (deps.now ?? (() => new Date()))();
      const outcome = interpretQuestion({
        question: String(req.body.question),
        language: req.body?.language,
        context: req.body?.context,
        now,
        nasaKey: nasaKey(),
      });
      return res.json({
        ok: true,
        request: outcome.request,
        hypotheses: outcome.hypotheses,
        plan: outcome.plan,
      });
    } catch {
      return res.status(500).json({
        ok: false,
        code: 'INTERNAL_ERROR',
        error: 'The question could not be interpreted. Please retry.',
      });
    }
  });

  router.post('/investigate', rateLimit('forge-investigate', 8, 60_000), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const validation = validateQuestion(req.body?.question);
    if (validation) {
      return res.status(validation.status).json({
        ok: false,
        code: validation.code,
        error: validation.message,
      });
    }
    try {
      if (req.body.design !== undefined) {
        const design = parseDesign(req.body.design);
        if (!design || design.question !== req.body.question)
          return res.status(400).json({ ok: false, code: 'INVALID_REQUEST' });
        const now = deps.now?.() ?? new Date();
        const language = req.body.language === 'si' || req.body.language === 'ta' ? req.body.language : 'en';
        const { request, plan, block } = prepare(design, language, now, nasaKeyMode(nasaKey()));
        if (block) return res.status(400).json({ ok: false, code: 'INVALID_REQUEST', block });
        const datasets = await retrieveDatasets(request, plan, {
          fetchImpl: deps.fetchImpl,
          now: deps.now,
          nasaKey: nasaKey(),
          timeoutMs: deps.timeoutMs,
          cache: deps.cache,
        });
        return res.json({
          ok: true,
          investigation: evaluateStudy(design, request, plan, datasets, now.toISOString(), 'INV-' + randomUUID()),
        });
      }
      const investigation = await investigate({
        question: String(req.body.question),
        language: req.body?.language,
        context: req.body?.context,
        hypothesisId: req.body?.hypothesisId,
        dependencies: {
          investigationId: 'INV-' + randomUUID(),
          fetchImpl: deps.fetchImpl,
          now: deps.now,
          nasaKey: nasaKey(),
          timeoutMs: deps.timeoutMs,
          cache: deps.cache as never,
        },
      });
      return res.json({ ok: true, investigation });
    } catch {
      // Do not echo upstream text, URLs or normalization exceptions.
      return res.status(502).json({ ok: false, code: 'SOURCE_UNAVAILABLE' });
    }
  });

  router.post('/passport.pdf', rateLimit('forge-pdf', 8, 60_000), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (!validBlocks(req.body?.blocks)) return res.status(400).json({ ok: false, code: 'INVALID_REPORT' });
      const bytes = await renderPassport(req.body.blocks);
      return res.attachment('NOVA-Evidence-Passport.pdf').type('application/pdf').send(Buffer.from(bytes));
    } catch {
      return res.status(500).json({ ok: false, code: 'PDF_FAILED' });
    }
  });

  router.post('/assistant', rateLimit('forge-assistant', 20, 60_000), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const questionValidation = validateAssistantQuestion(req.body?.question);
    if (questionValidation) {
      return res.status(questionValidation.status).json({
        ok: false,
        code: questionValidation.code,
        error: questionValidation.message,
      });
    }
    const contextValidation = validateContextPayload(req.body?.context);
    if (!contextValidation.ok) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_CONTEXT',
        error: `The project context was rejected: ${contextValidation.reason}`,
      });
    }
    try {
      const outcome: AssistantRun = await runProjectAssistant({
        context: contextValidation.context,
        question: String(req.body.question),
        language: typeof req.body?.language === 'string' ? req.body.language : 'en',
        providers: deps.assistantProviders,
        timeoutMs: deps.assistantTimeoutMs,
        now: deps.now ? () => deps.now!().getTime() : undefined,
      });
      return res.json({
        ok: true,
        mode: outcome.mode,
        noticeCode: outcome.noticeCode,
        provider: outcome.provider,
        providerLabel: outcome.providerLabel,
        answer: outcome.answer,
        brief: outcome.brief,
        rejectedCode: outcome.rejectedCode,
        attempts: outcome.attempts,
        retries: outcome.retries,
        durationMs: outcome.durationMs,
        deduped: outcome.deduped,
        providerChain: outcome.providerChain,
      });
    } catch {
      // Never leak a provider message: it can contain an upstream URL.
      return res.status(502).json({
        ok: false,
        code: 'ASSISTANT_UNAVAILABLE',
        error:
          'The research assistant could not answer. Your project data was not sent anywhere it could be modified.',
      });
    }
  });

  return router;
}

export const forgeRouter = createForgeRouter();
