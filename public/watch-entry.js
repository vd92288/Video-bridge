import {approvedOriginalDestination} from './frame-core.js?v=1.5.47';
import {playerSharePath} from './public-embed.js?v=1.5.47';

// Navigation is local and canonical; it never calls a provider or analysis API.
export function watchDestination(raw){
 return approvedOriginalDestination(raw)||playerSharePath(raw);
}
if(typeof document!=='undefined'){
 for(const form of document.querySelectorAll('[data-watch-entry]')){
  const input=form.querySelector('input'),status=form.querySelector('[data-watch-status]');
  input.addEventListener('input',()=>{status.hidden=true;status.textContent='';});
  form.addEventListener('submit',event=>{
   event.preventDefault();
   let destination;
   try{destination=watchDestination(input.value);}catch(error){status.textContent=error.message;status.hidden=false;return;}
   location.assign(destination);
  });
 }
}
