import test from 'node:test';
import assert from 'node:assert/strict';
import { createDurableChat, workspaceOutbox, workspaceSyncEngine } from '../src/data/durableChat.ts';
import { messageRepo } from '../src/data/repositories.ts';
import { Outbox } from '../src/data/outbox.ts';
import { SyncEngine } from '../src/data/sync.ts';

function memory() {
  const values = new Map();
  return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) };
}
function cloud() {
  const state = { online: false, user: 'alice', conversations: [], messages: [], writes: [] };
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: state.user } } } }) },
    from(table) {
      let conversationId;
      const query = {
        select: () => query, is: () => query, order: () => query, limit: () => query,
        eq: (key,value) => { if(key === 'conversation_id') conversationId=value; return query; },
        then: (yes,no) => (state.online ? Promise.resolve({ data: state[table].filter(r => !conversationId || r.conversation_id===conversationId), error:null }) : Promise.reject(new Error('offline'))).then(yes,no),
        async upsert(row) {
          if (!state.online) throw new Error('offline');
          state.writes.push({table,row});
          const index=state[table].findIndex(r=>r.id===row.id);
          const saved={seq:state[table].length+1,...row};
          if(index<0) state[table].push(saved); else state[table][index]=saved;
          return {error:null};
        },
        delete: () => ({eq: async (_key,id) => { if(!state.online) throw new Error('offline'); state[table]=state[table].filter(r=>r.id!==id); return {error:null}; }}),
      };
      return query;
    },
  };
  return {state,client};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));

test('signed-in conversation + messages survive offline reload, reconnect, and replay without duplicates', async () => {
  const storage=memory(); const {state,client}=cloud();
  const first=createDurableChat(client,'alice',storage);
  const conversation=await first.conversations.create('alice',{title:'Offline research'});
  await first.messages.create('alice',{conversationId:conversation.id,role:'user',content:'Keep this question'});
  await tick();
  assert.equal(state.writes.length,0);
  const reloaded=createDurableChat(client,'alice',storage);
  assert.equal((await reloaded.conversations.list())[0].title,'Offline research');
  assert.equal((await reloaded.messages.list(conversation.id))[0].content,'Keep this question');
  state.online=true;
  const summary=await workspaceSyncEngine(client,'alice',storage).flush();
  assert.equal(summary.pushed,2);
  assert.deepEqual(state.writes.map(w=>w.table),['conversations','messages']);
  assert.equal(workspaceOutbox('alice',storage).size(),0);
  await workspaceSyncEngine(client,'alice',storage).flush();
  assert.equal(state.messages.length,1);
  assert.equal(state.writes[1].row.seq,undefined);
});

test('account switching neither reads nor uploads another account\'s pending rows', async () => {
  const storage=memory(); const {state,client}=cloud();
  const alice=createDurableChat(client,'alice',storage);
  await alice.conversations.create('alice',{title:'Private Alice'}); await tick();
  state.user='bob';
  const bob=createDurableChat(client,'bob',storage);
  assert.equal((await bob.conversations.list()).length,0);
  state.online=true;
  await workspaceSyncEngine(client,'bob',storage).flush();
  await workspaceSyncEngine(client,'alice',storage).flush();
  assert.equal(state.writes.length,0);
  assert.equal(workspaceOutbox('alice',storage).size(),1);
});

test('offline metadata edits and deletes survive reload and sync', async () => {
  const storage=memory(); const {state,client}=cloud();
  const chat=createDurableChat(client,'alice',storage);
  const c=await chat.conversations.create('alice',{title:'Original'});
  const m=await chat.messages.create('alice',{conversationId:c.id,role:'user',content:'Delete me'});
  await tick();
  await chat.conversations.update(c.id,{title:'Renamed',pinned:true});
  await chat.messages.remove(m.id); await tick();
  const reloaded=createDurableChat(client,'alice',storage);
  assert.equal((await reloaded.conversations.list())[0].title,'Renamed');
  assert.equal((await reloaded.messages.list(c.id)).length,0);
  state.online=true; await workspaceSyncEngine(client,'alice',storage).flush();
  assert.equal(state.conversations[0].pinned,true);
  assert.equal(state.messages.length,0);
});

test('storage quota failure rejects a save instead of claiming durability', async () => {
  const {client}=cloud();
  const storage={getItem:()=>null,setItem:()=>{throw new Error('QuotaExceededError');},removeItem:()=>{}};
  await assert.rejects(createDurableChat(client,'alice',storage).conversations.create('alice',{title:'Unsaved'}),/QuotaExceededError/);
});

test('repository drains keyset pagination including messages beyond 200', async () => {
  const all=Array.from({length:451},(_,i)=>({id:`m${i}`,seq:String(i+1),content:`turn ${i+1}`}));
  let requests=0;
  const client={from(){let after=0;let limit=0;const q={select:()=>q,eq:()=>q,order:()=>q,limit:n=>(limit=n,q),gt:(_key,n)=>(after=Number(n),q),then:(yes,no)=>{requests++;return Promise.resolve({data:all.filter(r=>Number(r.seq)>after).slice(0,limit),error:null}).then(yes,no);}};return q;}};
  const rows=await messageRepo(client).list('conversation');
  assert.equal(rows.length,451); assert.equal(rows.at(-1).content,'turn 451'); assert.equal(requests,3);
});

test('an in-flight upload cannot acknowledge or fail a newer mutation of the same row', async () => {
  const outbox=new Outbox(memory());
  outbox.enqueue({table:'tasks',id:'t',operation:'upsert',payload:{id:'t',title:'old'}});
  const old=outbox.take()[0];
  outbox.enqueue({table:'tasks',id:'t',operation:'delete'});
  outbox.ack([old]); outbox.fail(old.key,'old request failed',old.revision);
  assert.equal(outbox.take()[0].operation,'delete'); assert.equal(outbox.take()[0].attempts,0);
  const sent=[];
  const engine=new SyncEngine({outbox,transport:{fetchUpdatedAt:async()=>null,remove:async()=>sent.push('delete'),upsert:async()=>{}}});
  await engine.flush(); assert.deepEqual(sent,['delete']); assert.equal(outbox.size(),0);
});

test('edits made during a slow upload are uploaded in a subsequent batch, not lost', async () => {
  const outbox=new Outbox(memory()); const sent=[];
  outbox.enqueue({table:'tasks',id:'t',operation:'upsert',payload:{id:'t',title:'old'}});
  let release,started;
  const began=new Promise(r=>started=r); const hold=new Promise(r=>release=r);
  const engine=new SyncEngine({outbox,transport:{fetchUpdatedAt:async()=>null,remove:async()=>{},upsert:async(_table,row)=>{sent.push(row.title);if(row.title==='old'){started();await hold;}}}});
  const flushing=engine.flush(); await began;
  outbox.enqueue({table:'tasks',id:'t',operation:'upsert',payload:{id:'t',title:'new'}});
  release(); await flushing;
  assert.deepEqual(sent,['old','new']); assert.equal(outbox.size(),0);
});
