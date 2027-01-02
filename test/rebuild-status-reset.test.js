import {test} from 'node:test';
import assert from 'node:assert/strict';

test('editing a rebuild link or rendition clears stale success/error and previous export',async()=>{
 const saved=Object.fromEntries(['document','addEventListener','Option'].map(k=>[k,globalThis[k]]));
 const els=new Map();
 const get=id=>{
  if(!els.has(id))els.set(id,{
   value:'',className:'status',textContent:'',hidden:false,attrs:{},events:{},children:[],
   addEventListener(k,fn){this.events[k]=fn;},pause(){this.paused=true;},load(){},
   removeAttribute(k){delete this.attrs[k];},replaceChildren(...args){this.children=args;}
  });
  return els.get(id);
 };
 try{
  globalThis.document={getElementById:get};
  globalThis.addEventListener=()=>{};
  globalThis.Option=class {constructor(text,value){this.text=text;this.value=value;}};
  await import('../public/rebuild-link.js?status-reset');
  const status=get('linkRebuildStatus'),field=get('linkRebuildUrl'),choice=get('linkRebuildChoice'),box=get('linkRebuildChoiceBox');
  const save=get('linkRebuildSave'),preview=get('linkRebuildPreview'),wrap=get('linkRebuildResult');
  const stale=()=>{status.textContent='New video verified. Preview or download it below.';status.className='status good';save.attrs.href='blob:previous';preview.attrs.src='blob:previous';wrap.hidden=false;};
  const empty=()=>{assert.equal(wrap.hidden,true);assert.equal(save.attrs.href,undefined);assert.equal(preview.attrs.src,undefined);assert.equal(status.className,'status');};
  stale(); get('linkRebuildExample').events.click();empty();assert.equal(field.value,'https://youtu.be/hPDyMO1wiPE');assert.match(get('linkRebuildEligibility').textContent,/Reviewed YouTube example/);
  stale();field.value='https://youtu.be/jfmXknX3t_4';field.events.input();empty();assert.match(status.textContent,/Link changed.*verify/);assert.equal(box.hidden,true);
  status.className='status error';status.textContent='Old link failed';field.value='';field.events.input();empty();assert.equal(status.textContent,'Ready. Paste an authorized video link.');
  stale();box.hidden=false;choice.value='a'.repeat(64);choice.events.change();empty();assert.match(status.textContent,/Publisher version changed.*verify/);assert.equal(box.hidden,false);
  stale();choice.value='';choice.events.change();empty();assert.match(status.textContent,/Choose a publisher version/);
 }finally{
  for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
 }
});
