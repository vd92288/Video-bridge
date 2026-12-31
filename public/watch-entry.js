import {approvedOriginalDestination,approvedRebuildDestination} from './frame-core.js?v=1.5.60';
import {playerSharePath} from './public-embed.js?v=1.5.60';

// Navigation is local and canonical; it never calls a provider or analysis API.
export function watchDestination(raw){
 return approvedOriginalDestination(raw)||playerSharePath(raw);
}
export function rebuildDestination(raw){
 const target=approvedRebuildDestination(raw);
 if(!target)throw Error('This link is not a verified downloadable source yet. Use Option 1 for public embedded playback; a viewable social link does not supply the original frames.');
 return target;
}
if(typeof document!=='undefined'){
 for(const form of document.querySelectorAll('[data-watch-entry],[data-rebuild-entry]')){
  const input=form.querySelector('input'),status=form.querySelector('[data-watch-status]');
  input.addEventListener('input',()=>{status.hidden=true;status.textContent='';});
  form.addEventListener('submit',event=>{
   event.preventDefault();
   let destination;
   try{destination=form.hasAttribute('data-rebuild-entry')?rebuildDestination(input.value):watchDestination(input.value);}catch(error){status.textContent=error.message;status.hidden=false;return;}
   location.assign(destination);
  });
 }
}
