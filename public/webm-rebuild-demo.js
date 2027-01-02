import {DEMO_BASE64,DEMO_SHA256} from './webm-demo-fixture.js?v=1.5.101';
import {verifySourceHash} from './frame-core.js?v=1.5.101';
import {rebuildBytes} from './rebuild-link.js?v=1.5.101';
const $=id=>document.getElementById(id),start=$('demoStart'),cancel=$('demoCancel'),status=$('demoStatus'),save=$('demoSave'),preview=$('demoVideo'),result=$('demoResult');
let active=null,url=null;
function clear(){preview.pause();preview.removeAttribute('src');preview.load();if(url)URL.revokeObjectURL(url);url=null;save.removeAttribute('href');result.hidden=true;}
cancel.addEventListener('click',()=>active?.abort());
start.addEventListener('click',async()=>{
 if(active)return;clear();const controller=new AbortController();active=controller;start.disabled=true;cancel.hidden=false;status.className='status';status.textContent='Verifying the test clip…';const timer=setTimeout(()=>controller.abort(),120000);
 try{
  const bytes=Uint8Array.from(atob(DEMO_BASE64),c=>c.charCodeAt(0));await verifySourceHash(bytes,DEMO_SHA256);
  const rebuilt=await rebuildBytes(bytes,await import('/mediabunny-1.66.8.js'),$('demoCanvas'),controller.signal,p=>status.textContent=p,null,30,'webm');
  if(controller.signal.aborted)throw Error('Rebuild cancelled.');
  url=URL.createObjectURL(rebuilt.blob);save.href=url;save.download='VideoBridge-WebM-demo.'+(rebuilt.blob.type==='video/mp4'?'mp4':'webm');preview.src=url;
  $('demoDetails').textContent=rebuilt.frames+' frames · '+rebuilt.width+' × '+rebuilt.height+' · '+rebuilt.duration.toFixed(2)+' seconds · '+rebuilt.codec.toUpperCase()+' · verified timing and sampled color similarity, not pixel-identical.';
  result.hidden=false;status.className='status good';status.textContent='New video verified. Download or preview it below.';
 }catch(error){clear();status.className='status error';status.textContent=controller.signal.aborted?'Rebuild cancelled or timed out.':error.message||'Rebuild failed.';}
 finally{clearTimeout(timer);active=null;start.disabled=false;cancel.hidden=true;}
});
addEventListener('pagehide',()=>{active?.abort();clear();});
