import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import prisma from '../../lib/prisma.ts';
import { createBjcpChatStore } from '../../lib/bjcp-chat-store.ts';
import { bjcpAnonymousLimits } from '@meadtools/bjcp-domain';
if (process.env.BJCP_MIGRATION_TEST !== '1' || !/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/(preview|production_direct|production_upgrade)$/.test(process.env.DATABASE_URL ?? '')) throw new Error('Isolated migration database required');
const db = new PrismaClient();
let now = new Date('2026-12-02T22:00:00Z');
const clock = () => now;
const store = createBjcpChatStore(db, clock);
const price = {model: 'fake', version: 'fake-pricing', input: BigInt(200000000000), output: BigInt(1200000000000)};
const origin = 'https://helper.example.test';
const reset = async () => {
  await db.bjcpChatTurn.deleteMany(); await db.bjcpChatSession.deleteMany(); await db.bjcpRateBucket.deleteMany();
  await db.bjcpChatControl.update({where:{id:true},data:{enabled:true}});
  now = new Date('2026-12-02T22:00:00Z');
};
const code = expected => error => error?.code === expected;
const response = (requestId, remainingTurns, expiresAt) => ({requestId, answer:'More details?', classification:null, questions:['More details?'],usage:{remainingTurns},expiresAt});
try {
  await assert.rejects(store.issue('ip-a',origin),code('CHAT_DISABLED'));
  await reset();
  const issued = await Promise.allSettled(Array.from({length:6},()=>store.issue('ip-a',origin)));
  assert.equal(issued.filter(x=>x.status==='fulfilled').length,5);
  assert.equal(issued.filter(x=>x.status==='rejected' && x.reason.code==='IP_QUOTA').length,1);
  console.log('Atomic cross-instance session issuance quotas passed.');
  await reset();
  const session = await store.issue('ip-a',origin);
  const id = randomUUID();
  const admissions = await Promise.allSettled([store.admit(session.token,'ip-a',origin,id,'Pear mead',price),store.admit(session.token,'ip-a',origin,randomUUID(),'Other request',price)]);
  assert.equal(admissions.filter(x=>x.status==='fulfilled').length,1);
  const admitted = admissions.find(x=>x.status==='fulfilled').value;
  assert.ok(admitted.turn);
  const usedId = admitted.turn.request_id;
  const message = usedId===id ? 'Pear mead' : 'Other request';
  await assert.rejects(store.admit(session.token,'ip-a',origin,usedId,message,price),code('REQUEST_IN_PROGRESS'));
  await assert.rejects(store.admit(session.token,'ip-a',origin,usedId,'Changed',price),code('REQUEST_CONFLICT'));
  await store.finish(admitted.turn.id,response(usedId,9,session.expiresAt),admitted.history,BigInt(1000));
  const replay=await store.admit(session.token,'ip-a',origin,usedId,message,price);
  assert.equal(replay.replay.requestId,usedId);
  assert.equal((await db.bjcpChatSession.findFirst()).turn_count,1);
  assert.equal(replay.replay.usage.remainingTurns,2);
  // A response/session created under the former 10-turn allowance still replays
  // with current metadata, without admitting a fourth message or returning negatives.
  await db.bjcpChatSession.update({where:{id:admitted.session.id},data:{turn_count:5}});
  const legacyReplay=await store.admit(session.token,'ip-a',origin,usedId,message,price);
  assert.equal(legacyReplay.replay.usage.remainingTurns,0);
  await assert.rejects(store.admit(session.token,'ip-a',origin,randomUUID(),'New after old allowance',price),code('SESSION_QUOTA'));
  await assert.rejects(store.admit(session.token,'ip-b',origin,randomUUID(),'Other',price),code('INVALID_SESSION'));
  await assert.rejects(store.admit(session.token,'ip-a','https://evil.test',randomUUID(),'Other',price),code('INVALID_SESSION'));
  await store.remove(session.token,'ip-a',origin);
  const ledger=await db.bjcpChatTurn.findFirst();
  assert.equal(ledger.session_id,null); assert.equal(ledger.response,null); assert.equal(ledger.actual_picousd,BigInt(1000));
  assert.equal(await db.bjcpRateBucket.count({where:{key:{startsWith:'turn-hour:ip-a:'}}}),1);
  console.log('Concurrency, replay, request conflicts, identity binding and deletion without quota/spend refunds passed.');
  await reset();
  const s=await store.issue('ip-a',origin);
  const a=await store.admit(s.token,'ip-a',origin,randomUUID(),'First',price);
  await store.fail(a.turn.id);
  assert.equal((await db.bjcpChatTurn.findFirst()).actual_picousd,null);
  await assert.rejects(store.admit(s.token,'ip-a',origin,randomUUID(),'Too early',price),code('BUSY'));
  now=new Date(+now+36000);
  await store.admit(s.token,'ip-a',origin,randomUUID(),'After lease',price);
  assert.equal(await db.bjcpChatTurn.count(),2);
  assert.ok((await db.bjcpChatTurn.findFirst({where:{id:a.turn.id}})).reserved_picousd>BigInt(0));
  console.log('Expired concurrency leases retain unresolved spend reservations.');
  await reset();
  const b=await store.issue('ip-a',origin);
  const debt=await db.bjcpChatTurn.create({data:{request_id:randomUUID(),request_hash:'',ip_hash:'',model:'fake',pricing_version:'fake',reserved_picousd:bjcpAnonymousLimits.dailyPicousd,accounted_at:now,created_at:now,lease_expires_at:new Date(+now-1000)}});
  await assert.rejects(store.admit(b.token,'ip-a',origin,randomUUID(),'Budget test',price),code('BUDGET_EXHAUSTED'));
  await db.bjcpChatTurn.update({where:{id:debt.id},data:{actual_picousd:bjcpAnonymousLimits.monthlyPicousd,accounted_at:new Date('2026-12-01T00:00:00Z'),created_at:new Date('2026-12-01T00:00:00Z'),reserved_picousd:bjcpAnonymousLimits.monthlyPicousd}});
  await assert.rejects(store.admit(b.token,'ip-a',origin,randomUUID(),'Monthly test',price),code('BUDGET_EXHAUSTED'));
  console.log('Daily and monthly hard caps include outstanding reservations after session deletion.');
  await reset();
  const sessions=await Promise.all(Array.from({length:6},(_,i)=>store.issue(`global-ip-${i}`,origin)));
  const simultaneous=await Promise.allSettled(sessions.map((x,i)=>store.admit(x.token,`global-ip-${i}`,origin,randomUUID(),'Concurrent',price)));
  assert.equal(simultaneous.filter(x=>x.status==='fulfilled').length,5);
  assert.equal(simultaneous.filter(x=>x.status==='rejected' && x.reason.code==='BUSY').length,1);
  console.log('Global concurrency admission is capped atomically at five.');
  await reset();
  for(let n=0;n<5;n++) {
    const renewed=await store.issue('renewed-ip',origin);
    for(let i=0;i<bjcpAnonymousLimits.turnsPerSession;i++) {
      now=new Date(+now+13000);
      const requestId=randomUUID();
      const turn=await store.admit(renewed.token,'renewed-ip',origin,requestId,`Renewal ${n} turn ${i}`,price);
      await store.finish(turn.turn.id,response(requestId,bjcpAnonymousLimits.turnsPerSession-1-i,renewed.expiresAt),turn.history,BigInt(100));
    }
    await store.remove(renewed.token,'renewed-ip',origin);
  }
  await assert.rejects(store.issue('renewed-ip',origin),code('IP_QUOTA'));
  assert.equal((await db.bjcpRateBucket.findFirst({where:{key:{startsWith:'turn-hour:renewed-ip:'}}})).count,15);
  assert.equal(await db.bjcpChatTurn.count(),15);
  console.log('Session renewal/deletion retains used turns/spend and cannot bypass hourly issuance quotas.');
  await reset();
  const q=await store.issue('ip-a',origin);
  for(let i=0;i<bjcpAnonymousLimits.turnsPerSession;i++) {
    const requestId=randomUUID();
    const turn=await store.admit(q.token,'ip-a',origin,requestId,`Turn ${i}`,price);
    await store.finish(turn.turn.id,response(requestId,bjcpAnonymousLimits.turnsPerSession-1-i,q.expiresAt),turn.history,BigInt(100));
  }
  await assert.rejects(store.admit(q.token,'ip-a',origin,randomUUID(),'Fourth',price),code('SESSION_QUOTA'));
  await db.bjcpChatControl.update({where:{id:true},data:{enabled:false}});
  await assert.rejects(store.checkEnabled(),code('CHAT_DISABLED'));
  now=new Date(+now+31*60000);
  await store.purge();
  assert.equal(await db.bjcpChatSession.count(),0);
  assert.equal(await db.bjcpChatTurn.count({where:{NOT:{response:{equals:null}}}}),0);
  assert.equal(await db.bjcpChatTurn.count(),bjcpAnonymousLimits.turnsPerSession);
  console.log('Turn limits, central disable switch and expiry purge preserve cost-only accounting.');
  await reset();
  process.env.BJCP_OPENAI_API_KEY='synthetic-bjcp-key';
  process.env.OPENAI_API_KEY='synthetic-account-key';
  process.env.BJCP_CHAT_ENABLED='true';
  process.env.BJCP_CHAT_ABUSE_SECRET='synthetic-abuse-secret-at-least-32-characters';
  process.env.BJCP_CHAT_ALLOWED_ORIGINS=origin;
  process.env.BJCP_OPENAI_MODEL='fake';
  process.env.NODE_ENV='test';
  await db.credit_pricing_versions.create({data:{provider:'openai',model:'fake',version:'fake',uncached_input_picousd_per_million_tokens:price.input,cached_input_picousd_per_million_tokens:price.input,output_picousd_per_million_tokens:price.output,effective_at:new Date('2020-01-01')}});
  let dispatches=0;
  globalThis.fetch=async(url,init)=>{
    assert.equal(String(url),'https://api.openai.com/v1/responses');
    assert.equal(init.headers.authorization,'Bearer synthetic-bjcp-key');
    const payload=JSON.parse(init.body);
    assert.equal(payload.store,false);
    assert.equal(payload.model,'fake');
    assert.equal(payload.max_output_tokens,600);
    dispatches++;
    if (!payload.tools?.length) {
      assert.equal(payload.tool_choice,undefined);
      return Response.json({id:'synthetic-explanation',model:'fake',status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'The noticeable pear is a pome fruit, which supports this category.'}]}],usage:{input_tokens:100,output_tokens:100,total_tokens:200}});
    }
    assert.equal(payload.tool_choice,'required');
    const facts={contractVersion:1,edition:'2026',compositionComplete:true,ingredients:[{kind:'custom',name:'Pear',group:'pome',prominence:'noticeable'}],attributes:{sweetness:'dry'}};
    return Response.json({id:'synthetic-response',model:'fake',status:'completed',output:[{type:'function_call',call_id:'call-1',name:'classify_bjcp_mead',arguments:JSON.stringify({inputJson:JSON.stringify(facts)})}],usage:{input_tokens:100,output_tokens:100,total_tokens:200}});
  };
  const sessionsRoute=await import('../../app/api/bjcp/chat/sessions/route.ts');
  const turnsRoute=await import('../../app/api/bjcp/chat/turns/route.ts');
  const classifyRoute=await import('../../app/api/bjcp/classify/route.ts');
  const {getIngredients}=await import('../../lib/db/bjcp-ingredients.ts');
  const preflight=sessionsRoute.OPTIONS(new Request('https://meadtools.test/api/bjcp/chat/sessions',{method:'OPTIONS',headers:{Origin:origin}}));
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  const rejected=await sessionsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/sessions',{method:'POST',headers:{Origin:'https://evil.test'}}));
  assert.equal(rejected.status,403);
  const nonempty=await sessionsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/sessions',{method:'POST',headers:{Origin:origin},body:'{}'}));
  assert.equal(nonempty.status,400);
  const issuedResponse=await sessionsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/sessions',{method:'POST',headers:{Origin:origin},body:new ReadableStream({start(controller){controller.close();}}),duplex:'half'}));
  assert.equal(issuedResponse.status,201);
  const httpSession=await issuedResponse.json();
  assert.equal(httpSession.remainingTurns,3);
  const requestId=randomUUID();
  const turnRequest=()=>new Request('https://meadtools.test/api/bjcp/chat/turns',{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${httpSession.token}`,'Content-Type':'application/json'},body:JSON.stringify({requestId,message:'Pear mead; all additions listed, no special processes.'})});
  const turnResponse=await turnsRoute.POST(turnRequest());
  assert.equal(turnResponse.status,200,await turnResponse.clone().text());
  const body=await turnResponse.json();
  assert.equal(body.classification.recommendation.code,'M2A');
  assert.equal(body.usage.remainingTurns,2);
  assert.ok(body.answer.includes('https://www.bjcp.org/style/2026/M2/M2A/cyser/'));
  assert.ok(body.answer.includes('The noticeable pear is a pome fruit'));
  assert.equal(turnResponse.headers.get('Cache-Control'),'no-store');
  assert.equal((await turnsRoute.POST(turnRequest())).status,200);
  assert.equal(dispatches,2);
  const pricedTurn=await db.bjcpChatTurn.findFirst({where:{request_id:requestId}});
  assert.equal(pricedTurn.actual_picousd,290000000n); // Both 100-in/100-out calls, including cache-write input bound.
  assert.equal(pricedTurn.reserved_picousd,14880000000n); // Four calls, each reserving 12k input and 600 output tokens.
  const deterministic=await classifyRoute.POST(new Request('https://meadtools.test/api/bjcp/classify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contractVersion:1,edition:'2026',compositionComplete:true,ingredients:[],attributes:{sweetness:'dry'}})}));
  assert.equal(deterministic.status,200);
  assert.equal((await deterministic.json()).recommendation.code,'M1A');
  assert.equal(dispatches,2);
  for (let i=1;i<=2;i++) {
    const followUp=await turnsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/turns',{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${httpSession.token}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:randomUUID(),message:`Follow-up ${i}`})}));
    assert.equal(followUp.status,200,await followUp.clone().text());
    assert.equal((await followUp.json()).usage.remainingTurns,2-i);
  }
  const exhausted=await turnsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/turns',{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${httpSession.token}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:randomUUID(),message:'Fourth message'})}));
  assert.equal(exhausted.status,429);assert.equal((await exhausted.json()).error.code,'SESSION_QUOTA');
  assert.equal(dispatches,6);
  const finalReplay=await turnsRoute.POST(turnRequest());
  assert.equal(finalReplay.status,200);assert.equal((await finalReplay.json()).usage.remainingTurns,0);
  assert.equal(dispatches,6);
  const legacy=await getIngredients();
  const pear=legacy.find(x=>x.label==='Pear');
  assert.equal(pear.category,'Melomel'); assert.equal(pear.category2026,'pome');
  const {writeFile}=await import('node:fs/promises');
  await writeFile('/tmp/meadtools-620-legacy-bridge.json',JSON.stringify(legacy));
  await db.bjcpChatControl.update({where:{id:true},data:{enabled:false}});
  const disabled=await turnsRoute.POST(new Request('https://meadtools.test/api/bjcp/chat/turns',{method:'POST',headers:{Origin:origin,Authorization:`Bearer ${httpSession.token}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:randomUUID(),message:'Other'})}));
  assert.equal(disabled.status,503); assert.equal(dispatches,6);
  console.log('Actual HTTP routes, CORS, dedicated-key transport, deterministic category/link, replay and disabled-service paths passed with a fake provider.');

} finally { await db.$disconnect(); await prisma.$disconnect(); }
