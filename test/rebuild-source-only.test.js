import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sourceCheckMessage} from '../public/rebuild-link.js';
const yt='https://youtu.be/hPDyMO1wiPE',fb='https://www.facebook.com/reel/1234567890/',tt='https://www.tiktok.com/@fixture/video/1234567890',share='https://www.facebook.com/share/v/Example123/',nasa='https://science.nasa.gov/asset/webb/arp-142-hubble-to-webb-fade/',version='a'.repeat(64);
const got={ready:true,provider:'youtube',kind:'publisher-parallel',version,publisherPage:'https://science.nasa.gov/asset/webb/herbig-haro-4950-fade-spitzer-webb/',credit:'NASA, ESA, CSA, STScI, NASA-JPL, SSC'};
async function withForm(work){
 const keys=['document','addEventListener','Option','fetch','location','history'],saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]])),els=new Map(),win={};
 const get=id=>{if(!els.has(id))els.set(id,{value:'',className:'status',textContent:'',hidden:true,attrs:{},events:{},children:[],addEventListener(k,fn){this.events[k]=fn;},pause(){},load(){},removeAttribute(k){delete this.attrs[k];},replaceChildren(...args){this.children=args;}});return els.get(id);};
 try{globalThis.document={getElementById:get};globalThis.addEventListener=(k,fn)=>{win[k]=fn;};globalThis.Option=class{constructor(text,value){this.text=text;this.value=value;}};delete globalThis.location;delete globalThis.history;await import('../public/rebuild-link.js?source-only='+Math.random());await work(get,win);}
 finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
}
const submit=(get,value='check')=>get('linkRebuildForm').events.submit({preventDefault(){},submitter:{value}});
const input=(get,value)=>{const f=get('linkRebuildUrl');f.value=value;f.events.input();};
function noOutput(get){assert.equal(get('linkRebuildResult').hidden,true);assert.equal(get('linkRebuildSave').attrs.href,undefined);assert.equal(get('linkRebuildCheck').disabled,false);}
const expectStatus=(get,match)=>assert.match(get('linkRebuildStatus').textContent,match);
function statusFetch(result,expected,calls){return async path=>{calls.push(path);assert.match(path,/^\/api\/social-rebuild-status\?/);assert.equal(new URL(path,'https://test.invalid').searchParams.get('url'),expected);return Response.json(result);};}
test('reviewed YouTube source check makes only status request, does not start encoder',()=>withForm(async get=>{
 const calls=[];globalThis.fetch=statusFetch(got,'https://www.youtube.com/watch?v=hPDyMO1wiPE',calls);input(get,yt);await submit(get);assert.equal(calls.length,1);expectStatus(get,/separate publisher file.*No download yet/);noOutput(get);
}));
test('unapproved Facebook source check communicates missing approval without media fetch',()=>withForm(async get=>{
 const calls=[];globalThis.fetch=statusFetch({provider:'facebook',ready:false,reason:'This exact post has not been approved.'},fb,calls);input(get,fb);await submit(get);assert.equal(calls.length,1);expectStatus(get,/not been approved/);noOutput(get);
}));
test('unapproved TikTok source check communicates required registered original',()=>withForm(async get=>{
 const calls=[];globalThis.fetch=statusFetch({provider:'tiktok',ready:false,reason:'A creator-registered original is required.'},tt,calls);input(get,tt);await submit(get);assert.equal(calls.length,1);expectStatus(get,/creator-registered original is required/);noOutput(get);
}));
test('approved registered creator source still needs full-file verification',()=>withForm(async get=>{
 const calls=[];globalThis.fetch=statusFetch({provider:'facebook',ready:true,kind:'registered',version},fb,calls);input(get,fb);await submit(get);assert.equal(calls.length,1);expectStatus(get,/creator-registered file.*verify the entire silent file.*No download yet/);noOutput(get);
}));
test('official configured creator access is not a promise of source bytes or paid lookup',()=>withForm(async get=>{
 const calls=[];globalThis.fetch=statusFetch({provider:'facebook',ready:true,kind:'official'},fb,calls);input(get,fb);await submit(get);assert.equal(calls.length,1);expectStatus(get,/access is configured.*still need verification.*No download yet/);noOutput(get);
}));
test('known original test source is described as reviewed, not currently fetched',()=>withForm(async get=>{
 globalThis.fetch=()=>assert.fail('unexpected external call');input(get,'https://www.usgs.gov/media/videos/boat-near-sacramento');await submit(get);expectStatus(get,/reviewed original test link.*No download yet/);noOutput(get);
}));
test('Commons format eligibility explicitly does not claim permission or media verification',()=>withForm(async get=>{
 globalThis.fetch=()=>assert.fail('unexpected external call');input(get,'https://commons.wikimedia.org/wiki/File:Creator_test.webm');await submit(get);expectStatus(get,/Permission, silent video, and timing still need verification/);noOutput(get);
}));
test('publisher check requests only bounded inspect, not full source',()=>withForm(async get=>{
 let calls=0;globalThis.fetch=async path=>{calls++;assert.match(path,/^\/api\/publisher-rebuild-inspect\?/);return Response.json({size:1000,version,durationSeconds:3,provider:'NASA',credit:'NASA'});};input(get,nasa);await submit(get);assert.equal(calls,1);expectStatus(get,/publisher source is available.*No download yet/);noOutput(get);
}));
test('publisher rendition choices are presented without transferring any bytes',()=>withForm(async get=>{
 let calls=0;globalThis.fetch=async path=>{calls++;assert.match(path,/publisher-rebuild-inspect/);return Response.json({choices:[{id:version,label:'1080p'}]});};input(get,nasa);await submit(get);assert.equal(calls,1);assert.equal(get('linkRebuildChoiceBox').hidden,false);expectStatus(get,/Choose a publisher rendition/);noOutput(get);
}));
test('selected publisher rendition check sends chosen ID but not media request',()=>withForm(async get=>{
 let calls=0;globalThis.fetch=async path=>{calls++;assert.equal(new URL(path,'https://example.test').searchParams.get('variant'),version);return Response.json({variant:version,size:1000,version,durationSeconds:3,provider:'NASA',credit:'NASA'});};input(get,nasa);get('linkRebuildChoice').value=version;await submit(get);assert.equal(calls,1);expectStatus(get,/No download yet/);noOutput(get);
}));
test('shared link requires explicit resolution first and source-only appears after normalization',()=>withForm(async get=>{
 let calls=0;globalThis.fetch=async path=>{calls++;assert.equal(path,'/api/social-rebuild-normalize');return Response.json({provider:'facebook',sourceUrl:fb});};input(get,share);assert.equal(get('linkRebuildCheck').hidden,true);await submit(get,'rebuild');assert.equal(calls,1);assert.equal(get('linkRebuildUrl').value,fb);assert.equal(get('linkRebuildCheck').hidden,false);noOutput(get);
}));
test('wrong provider returned by readiness endpoint is refused even when not ready',()=>withForm(async get=>{
 globalThis.fetch=async()=>Response.json({provider:'facebook',ready:false,reason:'Different provider'});input(get,tt);await submit(get);expectStatus(get,/identity mismatch/);noOutput(get);
}));
test('cancel a late check only result and leave no stale readiness',()=>withForm(async get=>{
 let resolve;globalThis.fetch=()=>new Promise(r=>{resolve=r;});input(get,yt);const pending=submit(get);assert.equal(get('linkRebuildCheck').disabled,true);get('linkRebuildCancel').events.click();resolve(Response.json(got));await pending;expectStatus(get,/cancelled/);noOutput(get);
}));
test('editing after a successful status check removes old readiness',()=>withForm(async get=>{
 globalThis.fetch=async()=>Response.json(got);input(get,yt);await submit(get);expectStatus(get,/available/);input(get,fb);expectStatus(get,/Link changed/);noOutput(get);
}));
test('unsupported or malformed readiness status never produces eligibility message',()=>{for(const v of [null,{}, {social:true,kind:'unknown'}, {size:0}])assert.throws(()=>sourceCheckMessage(v));});
