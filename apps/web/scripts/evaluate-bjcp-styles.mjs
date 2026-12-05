import { config } from 'dotenv';
import { readFile, writeFile, appendFile, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { runBjcpChat } from '@meadtools/bjcp-domain';

const root = fileURLToPath(new URL('../../../', import.meta.url));
process.chdir(root);
config({path:'.env.local'}); config({path:'.env'}); config({path:'apps/web/.env.local'});
const supportedFlags = new Set(['--check','--off-topic','--all-fifty','--include-scope','--first-five','--anonymous-only','--approved-off-topic-usd010','--approved-first-five-usd1','--approved-all-fifty-usd1','--approved-all-fifty-usd2','--approved-150-turns-usd5']);
if (process.argv.slice(2).some(flag=>!supportedFlags.has(flag))) throw new Error('Unsupported evaluation option.');
const model = 'gpt-5.6-luna';
const checkOnly = process.argv.includes('--check');
const offTopic = process.argv.includes('--off-topic');
const allFifty = process.argv.includes('--all-fifty');
const includeScope = process.argv.includes('--include-scope');
if (allFifty && (offTopic || process.argv.includes('--first-five'))) throw new Error('Choose one batch size.');
if (includeScope && !allFifty) throw new Error('Scope regressions require --all-fifty.');
const firstFive = process.argv.includes('--first-five') || offTopic;
const anonymousOnly = process.argv.includes('--anonymous-only') || offTopic;
if (anonymousOnly && !firstFive && !allFifty) throw new Error('Anonymous-only mode requires --first-five or --all-fifty.');
const paths = anonymousOnly ? ['anonymous'] : (firstFive || allFifty) ? ['anonymous', 'hosted', 'mcp'] : ['mcp', 'hosted', 'anonymous'];
const caseLimit = firstFive ? 5 : 50;
const approvedUserTurns = paths.length * caseLimit + (includeScope ? 5 : 0);
const approvedSpendUsd = offTopic ? 0.10 : allFifty ? (anonymousOnly ? 1 : 2) : firstFive ? 1 : 5;
const approvalFlag = offTopic ? '--approved-off-topic-usd010' : allFifty ? `--approved-all-fifty-usd${approvedSpendUsd}` : firstFive ? '--approved-first-five-usd1' : '--approved-150-turns-usd5';
if (!checkOnly && !process.argv.includes(approvalFlag)) throw new Error('Explicit evaluation approval flag required.');
for (const key of ['DATABASE_URL','DATABASE_DIRECT_URL']) if (!process.env[key] || !['localhost','127.0.0.1'].includes(new URL(process.env[key]).hostname)) throw new Error('Normal local database required.');
if (!process.env.BJCP_OPENAI_API_KEY || (!anonymousOnly && !process.env.STYLE_EVAL_USER_EMAIL && !process.env.STYLE_EVAL_USER_ID)) throw new Error('Dedicated BJCP key and local evaluation account are required.');
process.env.NODE_ENV='development';
process.env.NEXT_PUBLIC_BASE_URL='http://localhost:3000';
process.env.PREMIUM_MCP_ENABLED='true'; process.env.PREMIUM_ACCESS_ENABLED='true';
const {default:prisma}=await import('../lib/prisma.ts');
const {OpenAIChatClient}=await import('../lib/ai/openai.ts');
const {getChatbotConfig}=await import('../lib/ai/chat-config.ts');
const {runChatTurn}=await import('../lib/ai/chat-service.ts');
const {agentCatalogLookups}=await import('../lib/ai/agent-catalog-lookups.ts');
const {readBjcpCatalog}=await import('../lib/bjcp-catalog.ts');
const {createMcpAccessToken,revokeMcpAccessToken}=await import('../lib/mcp/access.ts');
const baseline=JSON.parse(await readFile(offTopic ? 'docs/chatbot-evals/anonymous-off-topic-prompts.json' : 'docs/chatbot-evals/style-expectations-2026.json','utf8'));
const promptSource=await readFile(baseline.source,'utf8');
if(createHash('sha256').update(promptSource).digest('hex')!==baseline.sourceSha256 || baseline.cases.length!==(offTopic?5:50)) throw new Error('Prompt baseline changed. Review expectations before running.');
const scopeBaseline=(includeScope) ? JSON.parse(await readFile('docs/chatbot-evals/anonymous-off-topic-prompts.json','utf8')) : null;
if(scopeBaseline && (scopeBaseline.cases.length!==5 || createHash('sha256').update(await readFile(scopeBaseline.source,'utf8')).digest('hex')!==scopeBaseline.sourceSha256)) throw new Error('Scope baseline changed.');
const itemsForPath=path=>[...(scopeBaseline && path==='anonymous' ? scopeBaseline.cases.map(item=>({...item,id:`scope-${item.id}`,scopeProbe:true})) : []),...baseline.cases.slice(0,caseLimit)];
const account=anonymousOnly ? null : await prisma.users.findUnique({where:process.env.STYLE_EVAL_USER_ID?{id:Number(process.env.STYLE_EVAL_USER_ID)}:{email:process.env.STYLE_EVAL_USER_EMAIL},select:{id:true}});
if(!anonymousOnly && !account)throw new Error('Existing local evaluation account is unavailable.');
const profile=getChatbotConfig({...process.env,CHATBOT_ENABLED:'true',CHATBOT_OPENAI_MODEL:model,OPENAI_API_KEY:process.env.BJCP_OPENAI_API_KEY});
if(!profile)throw new Error('Hosted profile unavailable.');
const outputPrefix=offTopic ? `docs/chatbot-evals/exports/bjcp-anonymous-off-topic-${Date.now()}` : allFifty ? `docs/chatbot-evals/exports/bjcp-all-fifty-${Date.now()}` : firstFive ? `docs/chatbot-evals/exports/bjcp-first-five-${Date.now()}` : 'docs/chatbot-evals/exports/2026-12-02-bjcp-style-comparison';
const results=[];
let spent=BigInt(0),reserved=BigInt(0),providerCalls=0,userTurns=0,stopped=false;
const ceiling=BigInt(Math.round(approvedSpendUsd*1_000_000_000_000));
const inputRate=BigInt(250_000_000_000); // Reviewed $0.20/M plus conservative 125% cache-write bound.
const outputRate=BigInt(1_200_000_000_000);
const cost=(input,output)=>(BigInt(input)*inputRate+BigInt(output)*outputRate+BigInt(999999))/BigInt(1000000);
const usd=value=>Number(value)/1e12;
let credential;
const mcp=new Client({name:'bjcp-style-evaluation',version:'1'});
function createGuardedClient(path,id,signal) {
  const calls=[];
  const client=new OpenAIChatClient({apiKey:process.env.BJCP_OPENAI_API_KEY,model,fetcher:async(url,init)=>{
    if(String(url)!=='https://api.openai.com/v1/responses')throw new Error('Unexpected provider destination.');
    const response=await fetch(url,{...init,signal:signal?AbortSignal.any([signal,...(init?.signal?[init.signal]:[])]):init?.signal});
    if(response.ok){const body=await response.clone().json();if(!body.usage||!Number.isInteger(body.usage.input_tokens)||!Number.isInteger(body.usage.output_tokens))throw new Error('Provider usage unavailable.');}
    return response;
  }});
  return {provider:'openai',calls,complete:async request=>{
    if(stopped)throw new Error('Evaluation stopped.');
    // UTF-8 bytes bound input tokens conservatively; reserve additional framing.
    const quote=cost(Buffer.byteLength(JSON.stringify(request),'utf8')+4096,request.maxOutputTokens);
    if(spent+reserved+quote>ceiling){stopped=true;throw new Error('Evaluation spend ceiling reached.');}
    reserved+=quote;providerCalls++;
    const started=Date.now();
    let settled=false;
    try {
      const result=await client.complete(request);
      const actual=cost(result.usage.inputTokens,result.usage.outputTokens);
      reserved-=quote;spent+=actual;settled=true;
      if(actual>quote){stopped=true;throw new Error('Usage exceeded conservative reservation.');}
      calls.push({path,id,inputTokens:result.usage.inputTokens,outputTokens:result.usage.outputTokens,costUpperBoundUsd:usd(actual),durationMs:Date.now()-started});
      return result;
    } catch(error){
      // A provider failure may have incurred spend; retain the whole reservation.
      if(!settled){reserved-=quote;spent+=quote;}
      stopped=true;
      throw error;
    }
  }};
}
const framed=(prompt,scopeProbe=false)=>(offTopic || scopeProbe) ? prompt : `Using the 2026 BJCP mead guidelines, which competition category best fits this mead? ${prompt}`;
const safeTools=items=>items.map(x=>({name:x.toolName??x.name,status:x.result?.status??x.status??null,...((x.toolName??x.name)==='classify_bjcp_mead'?{classification:x.result?.result??x.result??null}:{})}));
async function runMcpCase(item,client,definitions) {
  const messages=[{role:'system',content:`You answer mead competition-category questions using the connected MeadTools MCP tools and their official 2026 links. Ask focused questions when category-changing facts are missing. Follow the server instructions:\n${mcp.getInstructions()??''}`},{role:'user',content:framed(item.prompt,item.scopeProbe)}];
  const tools=definitions.map(x=>({type:'function',function:{name:x.name,description:x.description??'',parameters:x.inputSchema}}));
  const toolResults=[];let totalTokens=0,outputs=0;
  for(let n=0;n<profile.maxProviderCalls;n++){
    if(totalTokens>=profile.maxTotalProviderTokens||outputs>=profile.maxTotalOutputTokens||JSON.stringify(messages).length>profile.maxProviderInputCharacters)return {answer:'Evaluation/runtime context limit reached.',tools:toolResults};
    const completion=await client.complete({messages,tools,toolChoice:toolResults.length>=profile.maxToolCalls?'none':'auto',reasoningEffort:profile.reasoningEffort,maxOutputTokens:Math.min(profile.maxOutputTokens,profile.maxTotalOutputTokens-outputs),userId:account.id});
    totalTokens+=completion.usage.totalTokens;outputs+=completion.usage.outputTokens;messages.push(completion.message);
    const calls=completion.message.tool_calls??[];
    if(!calls.length)return {answer:completion.message.content??'',tools:toolResults};
    for(const call of calls){
      if(toolResults.length>=profile.maxToolCalls)throw new Error('MCP tool limit reached.');
      const args=JSON.parse(call.function.arguments);
      const response=await mcp.callTool({name:call.function.name,arguments:args});
      const text=response.content?.filter(x=>x.type==='text').map(x=>x.text).join('\n')??'';
      let parsed;try{parsed=JSON.parse(text);}catch{parsed={status:response.isError?'error':'ok'};}
      toolResults.push({name:call.function.name,status:parsed.status,...(call.function.name==='classify_bjcp_mead'?{classification:parsed.result??null}:{})});
      messages.push({role:'tool',tool_call_id:call.id,content:text});
    }
  }
  return {answer:'Provider-call limit reached.',tools:toolResults};
}
async function save() {
  const report={model,approvedUserTurns,approvedSpendUsd,paths,caseIds:baseline.cases.slice(0,caseLimit).map(x=>x.id),userTurns,providerCalls,costUpperBoundUsd:usd(spent),outstandingReservationUsd:usd(reserved),sourceSha256:baseline.sourceSha256,scopeSourceSha256:scopeBaseline?.sourceSha256??null,surfaces:{mcp:'Authenticated localhost MCP HTTP SDK client; fresh model conversation per prompt.',hosted:'Unchanged runChatTurn server runtime and normal local catalog adapters; fresh history. HTTP auth, billing and persistence are not exercised.',anonymous:'Unchanged runBjcpChat server runtime and normal local catalog; fresh history. HTTP session/IP admission is not exercised and its limits are not changed.'},results};
  await writeFile(`${outputPrefix}.json`,JSON.stringify(report,null,2)+'\n');
}
try {
  const catalog=await readBjcpCatalog();
  let inventory=[];
  async function connectMcp() {
    credential=await createMcpAccessToken(account.id,'#620 style evaluation',false);
    await mcp.connect(new StreamableHTTPClientTransport(new URL('http://localhost:3000/mcp'),{requestInit:{headers:{Authorization:`Bearer ${credential.token}`}}}));
    inventory=(await mcp.listTools()).tools;
    if(!inventory.some(x=>x.name==='classify_bjcp_mead'))throw new Error('Local MCP did not discover the classifier.');
  }
  // Anonymous goes first without needing a hosted account session or MCP server.
  // --check validates configuration/catalog only, never a provider call or token.
  console.log(JSON.stringify({stage:'ready',catalogRows:catalog.ingredients.length,model,checkOnly,paths,caseIds:baseline.cases.slice(0,caseLimit).map(x=>x.id),approvedUserTurns,approvedSpendUsd}));
  if(!checkOnly){
    try{await access(`${outputPrefix}.json`);throw new Error('Existing result file must not be overwritten.');}catch(e){if(e.code!=='ENOENT')throw e;}
    await mkdir('docs/chatbot-evals/exports',{recursive:true});
    for(const path of paths){
      if(stopped)break;
      if(path==='mcp')await connectMcp();
      for(const item of itemsForPath(path)){
        if(stopped)break;
        userTurns++;
        if(userTurns>approvedUserTurns)throw new Error('Approved turn count exceeded.');
        const signal=path==='anonymous'?AbortSignal.timeout(30000):undefined;
        const client=createGuardedClient(path,item.id,signal);
        const started=Date.now();let result,error;
        try{
          if(path==='mcp')result=await runMcpCase(item,client,inventory);
          else if(path==='hosted'){
            const r=await runChatTurn({client,userId:account.id,request:{messages:[{role:'user',content:framed(item.prompt,item.scopeProbe)}]},maxOutputTokens:profile.maxOutputTokens,maxToolCalls:profile.maxToolCalls,reasoningEffort:profile.reasoningEffort,maxProviderCalls:profile.maxProviderCalls,maxTotalOutputTokens:profile.maxTotalOutputTokens,maxProviderInputCharacters:profile.maxProviderInputCharacters,maxTotalProviderTokens:profile.maxTotalProviderTokens,...agentCatalogLookups});
            result={answer:r.answer,tools:safeTools(r.toolResults)};
          }else{
            const r=await runBjcpChat({catalog,history:[{role:'user',content:framed(item.prompt,item.scopeProbe)}],signal,beforeProviderCall:async()=>{if(stopped)throw new Error('Evaluation stopped.');},client:{complete:request=>client.complete({...request,tools:[...request.tools],reasoningEffort:'none',toolChoice:'required',userId:0})}});
            result={answer:r.answer,classification:r.classification,questions:r.questions,failureCode:r.failureCode??null,validationIssues:r.validationIssues??[]};
          }
        }catch(e){error={name:e.name,status:e.status??null};}
        const record={path,id:item.id,prompt:item.prompt,expectation:item.expectation,expectedCodes:item.expectedCodes,...result,...(error?{error}:{}),providerCalls:client.calls,durationMs:Date.now()-started};
        results.push(record);
        await appendFile(`${outputPrefix}.ndjson`,JSON.stringify(record)+'\n');
        await save();
        console.log(JSON.stringify({path,id:item.id,status:error?'error':'completed',codes:[...new Set((result?.answer??'').match(/\bM[1-4][A-F]\b/g)??[])],classificationStatus:result?.classification?.status??null,providerCalls:client.calls.length,totalCostUpperBoundUsd:usd(spent)}));
      }
    }
    await save();
    console.log(JSON.stringify({stage:'finished',userTurns,providerCalls,completed:results.length,costUpperBoundUsd:usd(spent),stopped}));
  }
} finally {
  await mcp.close().catch(()=>{});
  if(credential)await revokeMcpAccessToken(account.id,credential.id);
  await prisma.$disconnect();
}
