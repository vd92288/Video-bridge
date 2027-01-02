// A local handoff, never a claim of download readiness and never a provider call.
import {parsePlayerInput} from './public-embed.js?v=1.5.100';
import {canonicalPublisherPage} from './usgs-link.js?v=1.5.100';
import {canonicalCommonsPage} from './commons-link.js?v=1.5.100';
import {approvedOriginalDestination,ORIGINALS} from './frame-core.js?v=1.5.100';
const allowed=new Set(['youtube','facebook','tiktok','x']);
export function canonicalRebuildInput(raw){
 if(typeof raw!=='string'||raw.length>2048)return null;
 const exact=approvedOriginalDestination(raw);
 if(exact){const key=new URLSearchParams(exact.split('?')[1]).get('source');return Object.hasOwn(ORIGINALS,key)?ORIGINALS[key].reference:null;}
 const publisher=canonicalCommonsPage(raw)||canonicalPublisherPage(raw);
 if(publisher)return publisher;
 try{const parsed=parsePlayerInput(raw);if(allowed.has(parsed.provider)&&(!parsed.shareLink||['facebook','tiktok'].includes(parsed.provider)))return parsed.sourceUrl;}catch{}
 return null;
}
export function rebuildLinkPath(raw){
 const canonical=canonicalRebuildInput(raw);if(!canonical)throw Error('This link is not a supported rebuild check. Watching and downloading are separate.');
 return '/rebuild-link.html?'+new URLSearchParams({url:canonical});
}
export function inspectRebuildLinkPrefill(search){
 const query=new URLSearchParams(search);
 if(!query.has('url'))return {sourceUrl:'',invalid:false};
 if([...query.keys()].length!==1||query.getAll('url').length!==1)return {sourceUrl:'',invalid:true};
 const sourceUrl=canonicalRebuildInput(query.get('url'));
 return sourceUrl?{sourceUrl,invalid:false}:{sourceUrl:'',invalid:true};
}
