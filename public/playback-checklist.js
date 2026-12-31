// Test results are voluntary, in-memory observations only. No network/storage.
export const TEST_NAMES=Object.freeze({youtube:'YouTube',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok',x:'X',boat:'USGS original',nasa:'NASA original'});
export const RESULT_NAMES=Object.freeze({guest:'played without an account',signed:'played signed in',unknown:'played; sign-in unknown',still:'still / Play only',blocked:'unavailable / login required',error:'other error'});
export function formatResults(results){
 const lines=Object.entries(TEST_NAMES).map(([id,name])=>{
  const result=results[id];
  return name+': '+(Object.hasOwn(RESULT_NAMES,result)?RESULT_NAMES[result]:'not tried');
 });
 return 'Video Bridge device playback test:\n'+lines.join('\n');
}
if(typeof document!=='undefined'){
 const selects=[...document.querySelectorAll('[data-test-result]')],report=document.querySelector('#checkReport'),status=document.querySelector('#checkStatus');
 const normal='Results stay in this tab only. Nothing is sent automatically. If Copy is unavailable, select and copy the text yourself.';
 let generation=0;
 const refresh=()=>{generation++;report.value=formatResults(Object.fromEntries(selects.map(s=>[s.dataset.testResult,s.value])));status.textContent=normal;};
 for(const select of selects)select.addEventListener('change',refresh);
 document.querySelector('#resetCheck').addEventListener('click',()=>{for(const select of selects)select.value='';refresh();});
 document.querySelector('#copyCheck').addEventListener('click',async()=>{
  const current=++generation;
  try{await navigator.clipboard.writeText(report.value);if(current===generation)status.textContent='Results copied. Paste them into chat if you want to share.';}
  catch{if(current===generation){report.focus();report.select();status.textContent='Copy was unavailable. Select and copy the results manually.';}}
 });
 refresh();
}
