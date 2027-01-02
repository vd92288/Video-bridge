import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareRebuildInputs,inspectRebuildSource,fetchRebuildSource,rebuildBytes} from '../public/rebuild-link.js';
const url='https://youtu.be/hPDyMO1wiPE',nasa='https://science.nasa.gov/asset/webb/arp-142-hubble-to-webb-fade/',info={social:true,kind:'publisher-parallel',version:'1'.repeat(64)};
const lib={Input:class {},canEncodeVideo:()=>true};
const no=()=>assert.fail('unexpected work');
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
test('codec loading failure never starts full transfer',async()=>await assert.rejects(prepareRebuildInputs(url,undefined,'',info,async()=>{throw Error('codec unavailable');},no),/codec unavailable/));
test('partial or missing codec bundle never starts full transfer',async()=>{for(const engine of [undefined,{}, {Input:class{}}])await assert.rejects(prepareRebuildInputs(url,undefined,'',info,async()=>engine,no),/engine is unavailable/);});
test('a slow codec load does not start source transfer in parallel',async()=>{const d=deferred(),order=[];const op=prepareRebuildInputs(url,undefined,'',info,()=>{order.push('load');return d.promise;},async()=>{order.push('transfer');return {bytes:new Uint8Array([1])};});assert.deepEqual(order,['load']);d.resolve(lib);assert.equal((await op).lib,lib);assert.deepEqual(order,['load','transfer']);});
test('cancelled before engine load makes no calls',async()=>{const a=new AbortController();a.abort();await assert.rejects(prepareRebuildInputs(url,a.signal,'',info,no,no),/cancelled/);});
test('cancel while engine is loading never starts media transfer',async()=>{const a=new AbortController(),d=deferred();const op=prepareRebuildInputs(url,a.signal,'',info,()=>d.promise,no);a.abort();d.resolve(lib);await assert.rejects(op,/cancelled/);});
test('transfer that resolves despite cancellation cannot reach rebuild',async()=>{const a=new AbortController(),d=deferred();const op=prepareRebuildInputs(url,a.signal,'',info,async()=>lib,()=>d.promise);await Promise.resolve();a.abort();d.resolve({bytes:new Uint8Array([1])});await assert.rejects(op,/cancelled/);});
test('transfer failures retain original error rather than fabricated success',async()=>await assert.rejects(prepareRebuildInputs(url,undefined,'',info,async()=>lib,async()=>{throw Error('source changed');}),/source changed/));
test('successful transfer forwards exact version, rendition, signal and codec',async()=>{const ac=new AbortController(),copy={bytes:new Uint8Array([1,2,3])},result=await prepareRebuildInputs(url,ac.signal,'rendition',info,async()=>lib,async(raw,sig,v,sourceInfo)=>{assert.equal(raw,url);assert.equal(sig,ac.signal);assert.equal(v,'rendition');assert.equal(sourceInfo,info);return copy;});assert.equal(result.copy,copy);assert.equal(result.lib,lib);});
test('pre-aborted status and transfer functions themselves make no network calls',async()=>{const old=globalThis.fetch,ac=new AbortController();ac.abort();try{globalThis.fetch=no;await assert.rejects(inspectRebuildSource(url,ac.signal),/cancelled/);await assert.rejects(fetchRebuildSource(url,ac.signal,'',info),/cancelled/);}finally{globalThis.fetch=old;}});
test('cancel during decoder track metadata closes input before further work',async()=>{const a=new AbortController();let disposed=0;const l={Input:class{async getVideoTracks(){a.abort();return [{}];}getAudioTracks(){no();}dispose(){disposed++;}},BufferSource:class{},MP4:{}};await assert.rejects(rebuildBytes(new Uint8Array(24),l,{},a.signal),/cancelled/);assert.equal(disposed,1);});
test('cancel during geometry closes input and skips duration probe',async()=>{const a=new AbortController();let disposed=0;const l={Input:class{async getVideoTracks(){return [{async getDisplayWidth(){a.abort();return 600;},getDisplayHeight:no}];}async getAudioTracks(){return [];}computeDuration(){no();}dispose(){disposed++;}},BufferSource:class{},MP4:{}};await assert.rejects(rebuildBytes(new Uint8Array(24),l,{},a.signal),/cancelled/);assert.equal(disposed,1);});
async function withForm(work){
 const keys=['document','addEventListener','Option','fetch','location','history'],saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]])),els=new Map(),win={};
 const get=id=>{if(!els.has(id))els.set(id,{value:'',className:'status',textContent:'',hidden:true,attrs:{},events:{},children:[],addEventListener(k,fn){this.events[k]=fn;},pause(){},load(){},removeAttribute(k){delete this.attrs[k];},replaceChildren(...args){this.children=args;}});return els.get(id);};
 try{globalThis.document={getElementById:get};globalThis.addEventListener=(k,fn)=>{win[k]=fn;};globalThis.Option=class{constructor(text,value){this.text=text;this.value=value;}};delete globalThis.location;delete globalThis.history;await import('../public/rebuild-link.js?lifecycle='+Math.random());await work(get,win);}
 finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
}
const submit=get=>get('linkRebuildForm').events.submit({preventDefault(){}});
const noOutput=get=>{assert.equal(get('linkRebuildSave').attrs.href,undefined);assert.equal(get('linkRebuildResult').hidden,true);assert.equal(get('linkRebuildStart').disabled,false);};
test('form codec load failure aborts controller and never requests source bytes',()=>withForm(async get=>{
 let calls=0,signal;globalThis.fetch=async(path,opts)=>{calls++;signal=opts.signal;assert.match(path,/social-rebuild-status/);return Response.json({ready:true,provider:'youtube',kind:'publisher-parallel',version:'1'.repeat(64),publisherPage:'https://science.nasa.gov/asset/webb/herbig-haro-4950-fade-spitzer-webb/',credit:'NASA, ESA, CSA, STScI, NASA-JPL, SSC'});};
 get('linkRebuildUrl').value=url;await submit(get);assert.equal(calls,1);assert.ok(signal.aborted);noOutput(get);assert.doesNotMatch(get('linkRebuildStatus').textContent,/cancelled/);
}));
test('late rendition choices after cancel do not get displayed',()=>withForm(async get=>{
 const d=deferred();globalThis.fetch=()=>d.promise;get('linkRebuildUrl').value=nasa;const op=submit(get);get('linkRebuildCancel').events.click();d.resolve(Response.json({choices:[{id:'a'.repeat(64),label:'1080p'}]}));await op;noOutput(get);assert.equal(get('linkRebuildChoiceBox').hidden,true);assert.match(get('linkRebuildStatus').textContent,/cancelled/);
}));
test('page hide during delayed checked source status cannot start media transfer',()=>withForm(async(get,win)=>{
 const d=deferred();let n=0;globalThis.fetch=()=>{n++;return d.promise;};get('linkRebuildUrl').value=nasa;const op=submit(get);win.pagehide();d.resolve(Response.json({size:1234,version:'a'.repeat(64),durationSeconds:3}));await op;assert.equal(n,1);noOutput(get);assert.match(get('linkRebuildStatus').textContent,/cancelled/);
}));
test('a cancelled form can be submitted again and receive new rendition choices',()=>withForm(async get=>{
 const d=deferred();let n=0;globalThis.fetch=()=>{n++;return n===1?d.promise:Promise.resolve(Response.json({choices:[{id:'b'.repeat(64),label:'720p'}]}));};
 get('linkRebuildUrl').value=nasa;const op=submit(get);get('linkRebuildCancel').events.click();d.resolve(Response.json({choices:[{id:'a'.repeat(64),label:'1080p'}]}));await op;await submit(get);assert.equal(n,2);assert.equal(get('linkRebuildChoiceBox').hidden,false);assert.equal(get('linkRebuildChoice').children.at(-1).value,'b'.repeat(64));noOutput(get);
}));
