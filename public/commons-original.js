import {canonicalCommonsPage} from './commons-link.js?v=1.5.89';
import {readVerifiedCopy} from './verified-copy.js?v=1.5.89';
export async function verifyPublisherSha1(bytes,expected){
 if(!/^[a-f0-9]{40}$/.test(expected||''))throw Error('Publisher checksum unavailable.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==expected)throw Error('Publisher checksum mismatch. No copy made.');
 return hash;
}
if(typeof document!=='undefined'&&document.getElementById('commonsLoad')){
 const $=id=>document.getElementById(id);
 const values=new URLSearchParams(location.search).getAll('source'),page=values.length===1?canonicalCommonsPage(values[0]):null;
 const load=$('commonsLoad'),cancel=$('commonsCancel'),status=$('commonsStatus'),wrap=$('commonsWrap'),save=$('commonsSave'),watch=$('commonsWatch'),video=$('commonsVideo'),credit=$('commonsCredit'),details=$('commonsDetails');
 let generation=0,controller=null,objectUrl=null;
 function show(s,c=''){status.textContent=s;status.className='status '+c;}
 function reset(){
  generation++;controller?.abort();controller=null;video.pause();video.removeAttribute('src');video.load();video.hidden=true;
  if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;
  save.hidden=true;save.removeAttribute('href');save.removeAttribute('download');watch.disabled=true;wrap.hidden=true;credit.textContent='';details.textContent='';cancel.hidden=true;load.disabled=!page;
 }
 if(page){$('commonsSource').href=page;$('commonsSource').textContent=page;load.disabled=false;show('Ready. No publisher request made.');}
 else show('Enter one qualifying Commons file page.','error');
 cancel.addEventListener('click',()=>{reset();show('Cancelled. No copy made.');});
 $('commonsClose').addEventListener('click',()=>{reset();show('Publisher file closed.');});
 watch.addEventListener('click',()=>{if(!objectUrl)return;video.src=objectUrl;video.hidden=false;watch.disabled=true;show('Press Play to watch the verified file.','good');});
 video.addEventListener('error',()=>{if(objectUrl)show('This browser cannot play the original format. The verified download remains available.','good');});
 video.addEventListener('loadedmetadata',()=>{if(objectUrl&&video.currentSrc===objectUrl)show(video.videoWidth+'×'+video.videoHeight+' · '+video.duration.toFixed(2)+'s · Press Play to watch.','good');});
 load.addEventListener('click',async()=>{
  if(!page)return;reset();const token=generation,abort=new AbortController();controller=abort;load.disabled=true;cancel.hidden=false;show('Checking creator permission, silent video track and both checksums…');
  const timer=setTimeout(()=>abort.abort(),85000);
  try{
   const r=await fetch('/api/commons-original?'+new URLSearchParams({source:page}),{signal:abort.signal,cache:'no-store'});
   if(!r.ok){let error='Commons source could not be verified.';try{error=(await r.json()).error||error;}catch{}throw Error(error);}
   const {bytes,sha}=await readVerifiedCopy(r,'video/webm'),hash=await verifyPublisherSha1(bytes,r.headers.get('x-publisher-sha1'));
   if(token!==generation||abort.signal.aborted)return;
   const creator=r.headers.get('x-video-credit'),license=r.headers.get('x-video-license');if(!creator||license!=='CC0 1.0')throw Error('Publisher credit not verified.');
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));
   save.href=objectUrl;save.download=page.slice(page.lastIndexOf(':')+1);save.hidden=false;watch.disabled=false;wrap.hidden=false;
   credit.textContent='Creator: '+creator+' · CC0 1.0 public-domain dedication · Wikimedia Commons';
   details.textContent=bytes.length.toLocaleString('en-US')+' bytes · published SHA-1 checked: '+hash+' · transfer SHA-256: '+sha;
   show('Both checksums matched. Save or watch the unchanged file.','good');
  }catch(e){if(token===generation){const m=abort.signal.aborted?'Copy cancelled or timed out.':e.message;reset();show(m,'error');}}
  finally{clearTimeout(timer);if(token===generation){controller=null;load.disabled=false;cancel.hidden=true;}}
 });
 addEventListener('pagehide',reset);
}
