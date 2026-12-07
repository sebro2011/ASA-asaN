import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import express from 'express';
import { assertProductionBuild } from '../server/runtimeConfig.ts';
import { resolveArenaEndpoint } from '../server/arenaEndpoint.js';
import { createArenaProvider } from '../server/earth/providers.ts';
import { createForgeProviders } from '../server/forge/projectAssistant.ts';
import { setupNasaRoutes, groundedSearchCache } from '../server/nasaRoutes.ts';
import { createForgeRouter } from '../server/forgeRoutes.ts';
import { createSpaceNewsRouter } from '../server/spaceNews.ts';
import { RATE_MAX_ENTRIES } from '../server/requestRateLimit.ts';
import { loadCloudConfig, resetCloudConfigCache } from '../src/data/config.ts';
import { getCloudClient, resetCloudClient } from '../src/data/supabaseClient.ts';

async function listen(app) {
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  return {server,base:`http://127.0.0.1:${server.address().port}`};
}

test('Arena endpoint accepts origins, API bases, full endpoints and trailing slashes exactly once', () => {
  for (const value of ['https://arena.example','https://arena.example/','https://arena.example/v1','https://arena.example/v1/','https://arena.example/v1/chat/completions','https://arena.example/v1/chat/completions/']) {
    assert.equal(resolveArenaEndpoint(value),'https://arena.example/v1/chat/completions');
  }
  assert.equal(resolveArenaEndpoint('https://arena.example/proxy/v1'),'https://arena.example/proxy/v1/chat/completions');
  for(const value of ['http://arena.example','https://user:pass@arena.example','https://arena.example?key=x','garbage']) assert.throws(()=>resolveArenaEndpoint(value));
});

test('retry resets both configuration and cloud-client initialization after an initial failure', async () => {
  const realFetch=globalThis.fetch;
  let calls=0;
  try {
    resetCloudConfigCache(); resetCloudClient();
    globalThis.fetch=async()=>{calls++;throw new Error('initial timeout');};
    assert.equal(await getCloudClient(),null);
    // Same reset sequence used by AuthProvider.retryConnection.
    resetCloudConfigCache(); resetCloudClient();
    globalThis.fetch=async()=>{calls++;return {ok:true,headers:{get:()=> 'application/json'},json:async()=>({enabled:true,url:'https://project.supabase.co',publishableKey:'sb_publishable_unit_only_1234567890'})};};
    const client=await getCloudClient();
    assert.ok(client); assert.equal(calls,2); assert.equal((await loadCloudConfig()).enabled,true);
    client.auth.stopAutoRefresh();
  } finally {globalThis.fetch=realFetch;resetCloudClient();resetCloudConfigCache();}
});

test('dotenv overrides are loaded before module configuration and npm start enforces production headers', async () => {
  const directory=await mkdtemp(join(tmpdir(),'cosmora-config-'));
  try {
    const file=join(directory,'.env');
    await writeFile(file,'NODE_ENV=development\nARENA_BASE_URL=https://arena.example/v1\nNOVA_UPSTREAM_TIMEOUT_MS=7000\nNOVA_AUTO_CHAIN_BUDGET_MS=12000\nNOVA_ANALYST_MODEL=unit-model\n');
    const env={...process.env,DOTENV_CONFIG_PATH:file,npm_lifecycle_event:'start'};
    for(const name of ['ARENA_BASE_URL','NOVA_UPSTREAM_TIMEOUT_MS','NOVA_AUTO_CHAIN_BUDGET_MS','NOVA_ANALYST_MODEL','NODE_ENV']) delete env[name];
    const result=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',`
      const {app}=await import('./server.ts');
      const chat=await import('./server/novaChat.js');
      const analyst=await import('./server/earth/providers.ts');
      if(chat.ARENA_BASE_URL!=='https://arena.example/v1/chat/completions'||chat.UPSTREAM_TIMEOUT_MS!==7000||chat.AUTO_CHAIN_BUDGET_MS!==12000||analyst.ANALYST_MODEL!=='unit-model') process.exit(2);
      const server=app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health',{headers:{Origin:'https://untrusted.example'}});
      if(response.headers.get('access-control-allow-origin')||response.headers.get('content-security-policy').includes('unsafe-eval')||!response.headers.get('strict-transport-security')) process.exitCode=3;
      await new Promise(r=>server.close(r));
    `],{cwd:process.cwd(),env,encoding:'utf8',timeout:20000});
    assert.equal(result.status,0,`${result.stdout}\n${result.stderr}`);
  } finally {await rm(directory,{recursive:true,force:true});}
});

test('Forge and news route limiters use the shared hard memory ceiling', () => {
  for(const router of [createForgeRouter(),createSpaceNewsRouter()]) {
    const limiters=router.stack.flatMap(layer=>layer.route?.stack.map(entry=>entry.handle).filter(handle=>handle.store)||[]);
    assert.ok(limiters.length>=2);
    const limiter=limiters[0];
    const res={setHeader(){},status(){return {json(){}};}};
    for(let i=0;i<RATE_MAX_ENTRIES+2;i++) limiter({ip:`client-${i}`},res,()=>{});
    assert.ok(limiter.store.size()<=RATE_MAX_ENTRIES);
  }
});

test('grounded search limits input, throttles requests and keeps a bounded cache', async () => {
  groundedSearchCache.clear();
  const app=express(); setupNasaRoutes(app,{models:{}});
  const {server,base}=await listen(app);
  try {
    assert.equal((await fetch(base+'/api/missions/grounded-search?q='+ 'x'.repeat(301))).status,400);
    assert.equal((await fetch(base+'/api/missions/grounded-search?q[]=bad')).status,400);
    assert.equal((await fetch(base+'/api/missions/grounded-search?q=mars')).status,200);
    for(let i=0;i<210;i++) groundedSearchCache.set(`key${i}`,[]);
    assert.equal(groundedSearchCache.size,200);
    let response;
    for(let i=0;i<60;i++) response=await fetch(base+'/api/missions/grounded-search?q=mars');
    assert.equal(response.status,429); assert.ok(response.headers.get('retry-after'));
  } finally {groundedSearchCache.clear();await new Promise(r=>server.close(r));}
});

test('translation deadline aborts the SDK request, and client disconnect aborts it too', async () => {
  const previous=process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY='unit-only';
  const signals=[]; let started;
  const ai={models:{generateContent:({config})=>new Promise((_resolve,reject)=>{
    signals.push(config.abortSignal);started?.();
    config.abortSignal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});
  })}};
  const app=express();app.use(express.json());setupNasaRoutes(app,ai);
  const {server,base}=await listen(app);
  const body=JSON.stringify({title:'Deadline test',explanation:'Content',targetLang:'si'});
  try {
    const response=await fetch(base+'/api/translate',{method:'POST',headers:{'content-type':'application/json'},body});
    assert.equal(response.status,503);assert.equal(signals[0].aborted,true);
    const began=new Promise(resolve=>started=resolve);
    const request=http.request(base+'/api/translate',{method:'POST',headers:{'content-type':'application/json'} });
    request.on('error',()=>{});request.end(body);
    await began;request.destroy();
    await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(signals[1].aborted,true);
  } finally {
    if(previous===undefined) delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=previous;
    await new Promise(r=>server.close(r));
  }
});

test('production refuses an absent build instead of starting Vite', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cosmora-missing-build-'));
  try {
    const index = join(root, 'index.html');
    assert.throws(() => assertProductionBuild(index), /npm run build/);
    await writeFile(index, '<!doctype html>');
    assert.doesNotThrow(() => assertProductionBuild(index));
  } finally { await rm(root, { recursive: true, force: true }); }
});


test('Earth and Forge Arena transports send to each normalized endpoint exactly once', async () => {
  const original = { key: process.env.ARENA_API_KEY, url: process.env.ARENA_BASE_URL };
  try {
    process.env.ARENA_API_KEY = 'unit-only';
    for (const baseUrl of ['https://arena.example', 'https://arena.example/v1/', 'https://arena.example/v1/chat/completions/']) {
      process.env.ARENA_BASE_URL = baseUrl;
      const calls = [];
      const fetchImpl = async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify({ choices: [{ message: { content: 'unit reply' } }] }), { status: 200 });
      };
      const earth = createArenaProvider({ apiKey: 'unit-only', baseUrl, fetchImpl });
      const forge = createForgeProviders({ fetchImpl }).find(provider => provider.id === 'arena');
      assert.ok(forge?.isConfigured());
      for (const provider of [earth, forge]) {
        assert.equal(await provider.generate({ question: 'Summarize', context: {}, lang: 'en', signal: new AbortController().signal, timeoutMs: 1000 }), 'unit reply');
      }
      assert.equal(calls.length, 2);
      for (const call of calls) {
        assert.equal(call.url, 'https://arena.example/v1/chat/completions');
        assert.equal(call.options.headers.Authorization, 'Bearer unit-only');
      }
    }
  } finally {
    for (const [name, value] of [['ARENA_API_KEY', original.key], ['ARENA_BASE_URL', original.url]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
