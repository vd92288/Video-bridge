import {canonicalCommonsPage} from './commons-link.js?v=1.5.102';
import {canonicalPublisherPage,canonicalNasaPage} from './usgs-link.js?v=1.5.102';
import {approvedOriginalDestination,approvedRebuildDestination} from './frame-core.js?v=1.5.102';
import {rebuildLinkPath} from './rebuild-entry.js?v=1.5.102';
import {playerSharePath} from './public-embed.js?v=1.5.102';

// Navigation is local and canonical; it never calls a provider or analysis API.
export function watchDestination(raw){
 return approvedOriginalDestination(raw)||publisherDestination(raw)||playerSharePath(raw);
}
function publisherDestination(raw){const commons=canonicalCommonsPage(raw);if(commons)return '/commons-original.html?'+new URLSearchParams({source:commons});const source=canonicalPublisherPage(raw);return source?'/publisher-original.html?'+new URLSearchParams({source}):null;}
export function exactCopyDestination(raw){
 const target=approvedOriginalDestination(raw)||publisherDestination(raw);
 if(!target)throw Error('This link is not a verified downloadable source yet. Use Option 1 for public embedded playback; a viewable social link does not supply the original frames.');
 return target;
}
export function rebuildDestination(raw){
 const target=approvedRebuildDestination(raw);
 if(!target&&(approvedOriginalDestination(raw)||publisherDestination(raw)))throw Error('Use Save exact original for this source. Separate re-encoding has not been verified.');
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
   try{destination=form.hasAttribute('data-rebuild-entry')?(event.submitter?.value==='rebuild'?rebuildDestination(input.value):exactCopyDestination(input.value)):(event.submitter?.value==='check-rebuild'?rebuildLinkPath(input.value):watchDestination(input.value));}catch(error){status.textContent=error.message;status.hidden=false;return;}
   location.assign(destination);
  });
 }
}
