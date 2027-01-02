// Metadata only: fixed, reviewed independent publisher hosts. No video body
// is acquired, no redirects are followed, and no access refusal is bypassed.
import https from 'node:https';
import {YOUTUBE_PUBLISHER_CATALOG as catalog} from '../public/youtube-publisher-catalog.js';
const selected=['content-type','content-length','content-range','content-encoding','etag','last-modified','accept-ranges','x-cache','age','via'];
function probe(url,method,headers={}){
 return new Promise((resolve,reject)=>{
  const req=https.request(url,{method,headers:{'user-agent':'VideoBridge/1.1 (+link-based video review)','accept-encoding':'identity',...headers},timeout:10000},res=>{
   // Record response headers only, immediately discard the stream.
   const info={status:res.statusCode,headers:Object.fromEntries(selected.filter(k=>res.headers[k]!==undefined).map(k=>[k,res.headers[k]]))};
   res.destroy();resolve(info);
  });req.on('error',reject);req.on('timeout',()=>req.destroy(Error('Publisher metadata probe timed out')));req.end();
 });
}
for(const [id,item] of Object.entries(catalog)){
 console.log('REVIEWED',id,JSON.stringify({expectedTag:item.etag,expectedModified:item.modified,expectedBytes:item.bytes}));
 for(const [name,method,headers] of [['HEAD','HEAD',{}],['RANGE','GET',{range:'bytes=0-15'}],['PINNED-RANGE','GET',{range:'bytes=0-15','if-match':item.etag}]]){
  try{console.log('PROBE',id,name,JSON.stringify(await probe(item.source,method,headers)));}catch(e){console.log('PROBE',id,name,JSON.stringify({error:e.message}));}
 }
}
