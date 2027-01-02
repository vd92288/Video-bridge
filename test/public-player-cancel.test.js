import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {verifyPublicEmbed,PUBLIC_EMBED_BUDGET_MS} from '../public/public-embed.js';
import {server} from '../server.js';

const share='https://www.facebook.com/share/v/181GduKLPn/';
const reel='https://www.facebook.com/reel/1259297086299723/';
const yt='https://www.youtube.com/watch?v=jfmXknX3t_4';
const redirect=location=>new Response(null,{status:302,headers:{location}});
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};

test('cancelled verification does not start a provider call even for deterministic sources',async()=>{
 const c=new AbortController();c.abort();
 for(const link of [share,reel,yt])await assert.rejects(verifyPublicEmbed(link,async()=>assert.fail('unexpected provider call'),c.signal),/cancelled or timed out/);
 assert.equal(PUBLIC_EMBED_BUDGET_MS,25000);
});
test('cancel during HEAD propagates to the real fetch signal',async()=>{
 const c=new AbortController();let calls=0,observed=false;
 const pending=verifyPublicEmbed(share,async(url,opts)=>{
  calls++;assert.equal(opts.method,'HEAD');return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>{observed=true;reject(opts.signal.reason);},{once:true}));
 },c.signal);
 c.abort();await assert.rejects(pending,/cancelled or timed out/);assert.equal(calls,1);assert.ok(observed);
});
test('late redirect after a cancelled HEAD cannot start a new hop or Meta call',async()=>{
 const c=new AbortController(),d=deferred();let calls=0;
 const pending=verifyPublicEmbed(share,async()=>{calls++;return d.promise;},c.signal);
 c.abort();d.resolve(redirect(reel));await assert.rejects(pending,/cancelled or timed out/);assert.equal(calls,1);
});
test('cancel after response headers but before response body blocks late embed markup',async()=>{
 const c=new AbortController(),d=deferred(),started=deferred();let signal;
 let cancelled=false;
 const pending=verifyPublicEmbed(reel,async(url,opts)=>{signal=opts.signal;assert.equal(opts.credentials,'omit');return new Response(new ReadableStream({pull(){started.resolve();return d.promise;},cancel(){cancelled=true;}}),{headers:{'content-type':'application/json'}});},c.signal);
 await started.promise;c.abort();assert.ok(signal.aborted);d.resolve();await assert.rejects(pending,/cancelled or timed out/);assert.equal(cancelled,true);
});
test('server cancels active provider fetch after HTTP client disconnects',async t=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const original=globalThis.fetch,started=deferred(),aborted=deferred();
 t.after(async()=>{globalThis.fetch=original;await new Promise(r=>server.close(r));});
 globalThis.fetch=async(url,opts)=>{assert.match(url,/graph\.facebook\.com/);return new Promise((resolve,reject)=>{opts.signal.addEventListener('abort',()=>{aborted.resolve();reject(opts.signal.reason);},{once:true});started.resolve();});};
 const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/api/public-embed',method:'POST',headers:{'content-type':'application/json'}});req.on('error',()=>{});
 req.end(JSON.stringify({url:reel}));await started.promise;req.destroy();
 let timeout;try{await Promise.race([aborted.promise,new Promise((_,rej)=>{timeout=setTimeout(()=>rej(Error('provider not cancelled')),2000);})]);}finally{clearTimeout(timeout);}
});

// Exercise actual browser module handlers with local fake DOM, network and clock;
// zero external requests. A deliberately noncooperative mocked fetch can resolve
// after cancellation exactly as a delayed asynchronous response would.
test('player cancel, timeout, stale response and delayed frame states are race-safe',async t=>{
 const saved=Object.fromEntries(['document','window','location','history','fetch','setTimeout','clearTimeout'].map(k=>[k,globalThis[k]]));
 const elements=new Map(),timers=new Map(),requests=[];let serial=0,onMessage;
 function make(){
  return {contentWindow:{},value:'',hidden:false,disabled:false,textContent:'',className:'',children:[],listeners:{},attrs:{},
  classList:{remove(){},add(){},contains(){return false;}},
  addEventListener(k,fn){this.listeners[k]=fn;},
  setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];delete this[k];},
  replaceChildren(...ch){this.children=ch;},querySelector(){return this.children[0]||null;},contains(e){return this.children.includes(e);},focus(){},select(){}};
 }
 const el=id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id);};
 const fire=(id,event='click')=>el(id).listeners[event]({preventDefault(){}});
 const frame=()=>el('publicFrameHost').children[0];
 const empty=()=>{assert.equal(frame(),undefined);assert.equal(el('publicShareUrl').value,'');assert.equal(el('publicRebuildLink').href,undefined);assert.equal(el('publicRebuildLink').hidden,true);assert.equal(el('publicCopyBtn').disabled,true);assert.equal(el('publicCancelBtn').hidden,true);assert.equal(el('publicLoadBtn').disabled,false);};
 const response=(r,sourceUrl=yt)=>r.resolve({ok:true,json:async()=>({sourceUrl,eligibility:'provider_player_only'})});
 try{
  globalThis.document={getElementById:el,createElement:make};globalThis.window={addEventListener(k,fn){if(k==='message')onMessage=fn;}};
  globalThis.location={search:'?'+new URLSearchParams({url:yt}),origin:'https://test.local',assign(){assert.fail('unexpected navigation');}};
  globalThis.history={replaceState(){}};
  globalThis.fetch=async(url,opts)=>{const d=deferred();requests.push({...d,signal:opts.signal});return d.promise;};
  globalThis.setTimeout=(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;};
  globalThis.clearTimeout=id=>timers.delete(id);
  el('publicRebuildLink').hidden=true;el('publicLoadBtn').disabled=true;el('publicVideoUrl').disabled=true;el('publicCopyBtn').disabled=true;el('publicCancelBtn').hidden=true;el('publicPlayerWrap').hidden=true;
  await import('../public/public-player.js');
  assert.equal(el('publicVideoUrl').disabled,false);assert.equal(el('publicVideoUrl').value,yt);assert.match(el('publicPlayerStatus').textContent,/Link ready.*Nothing has been opened/);assert.equal(requests.length,0);empty();
  el('publicVideoUrl').value='';fire('publicVideoUrl','input');assert.match(el('publicPlayerStatus').textContent,/Paste a public video link/);assert.equal(requests.length,0);
  el('publicVideoUrl').value=yt;fire('publicVideoUrl','input');assert.match(el('publicPlayerStatus').textContent,/Link changed.*Load/);assert.equal(requests.length,0);
  const submit=()=>{el('publicVideoUrl').value=yt;return fire('publicPlayerForm','submit');};
  const first=submit();assert.equal(el('publicCancelBtn').hidden,false);assert.equal(el('publicLoadBtn').disabled,true);
  fire('publicCancelBtn');assert.equal(requests[0].signal.aborted,true);empty();assert.match(el('publicPlayerStatus').textContent,/Loading cancelled/);
  response(requests[0]);await first;empty();
  const second=submit();const timeout=[...timers.values()].find(x=>x.ms===30000);assert.ok(timeout);timeout.fn();assert.equal(requests[1].signal.aborted,true);empty();assert.match(el('publicPlayerStatus').textContent,/took too long/);
  const third=submit();response(requests[1]);await second;assert.equal(el('publicCancelBtn').hidden,false);assert.equal(el('publicLoadBtn').disabled,true);assert.equal(frame(),undefined);
  response(requests[2]);await third;assert.ok(frame());assert.equal(el('publicCancelBtn').hidden,true);assert.equal(el('publicLoadBtn').disabled,false);assert.match(el('publicShareUrl').value,/jfmXknX3t_4/);assert.equal(el('publicRebuildLink').hidden,false);assert.equal(new URL(el('publicRebuildLink').href,'https://test.local').searchParams.get('url'),yt);
  const slow=[...timers.values()].find(x=>x.ms===20000);assert.ok(slow);slow.fn();assert.match(el('publicPlayerStatus').textContent,/taking longer/);
  frame().listeners.load();assert.match(el('publicPlayerStatus').textContent,/Playback is not confirmed/);
  fire('publicCloseBtn');empty();assert.match(el('publicPlayerStatus').textContent,/closed.*try again/);assert.equal(timers.size,0);
  const offline=submit();requests[3].reject(new TypeError('Failed to fetch'));await offline;empty();assert.match(el('publicPlayerStatus').textContent,/Could not reach the video service/);assert.match(el('publicPlayerStatus').className,/error/);
  const tk='https://www.tiktok.com/@usiedu/video/7138075377909419310';
  el('publicVideoUrl').value=tk;const pending=fire('publicPlayerForm','submit');response(requests[4],tk);await pending;
  const old=frame(),msg=(type,value,source=old.contentWindow)=>onMessage({source,origin:'https://www.tiktok.com',data:{'x-tiktok-player':true,type,value}});
  msg('onPlayerError',{errorCode:1001},{});assert.doesNotMatch(el('publicPlayerStatus').textContent,/1001/);
  msg('onPlayerError',{errorCode:1001});assert.match(el('publicPlayerStatus').textContent,/unavailable.*1001/);assert.match(el('publicPlayerStatus').className,/error/);
  [...timers.values()].find(x=>x.ms===20000).fn();old.listeners.load();msg('onPlayerReady');msg('onStateChange',-1);
  assert.match(el('publicPlayerStatus').textContent,/unavailable.*1001/);assert.match(el('publicShareUrl').value,/7138075377909419310/);assert.equal(new URL(el('publicRebuildLink').href,'https://test.local').searchParams.get('url'),tk);
  msg('onStateChange',1);assert.match(el('publicPlayerStatus').textContent,/reports playing/);assert.equal(el('publicPlayerStatus').className,'status');
  fire('publicCloseBtn');msg('onPlayerError',{errorCode:1001});empty();assert.match(el('publicPlayerStatus').textContent,/closed/);assert.equal(el('publicPlaybackTelemetry').hidden,true);
 }finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
