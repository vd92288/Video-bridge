// One source/sample generation at a time. Late requests must not publish into a
// newer video's results. An abort is not permission to resubmit a paid request.
export function createReviewState(){
 let generation=0;const active=new Map();
 return {
  current:()=>generation,
  reset(){generation++;for(const controller of active.values())controller.abort();active.clear();return generation;},
  start(key){active.get(key)?.abort();const controller=new AbortController();active.set(key,controller);return {key,generation,controller};},
  valid(t){return t?.generation===generation&&active.get(t.key)===t.controller&&!t.controller.signal.aborted;},
  finish(t){if(!t||active.get(t.key)!==t.controller)return false;active.delete(t.key);return t.generation===generation;}
 };
}
export function sampleDimensions(width,height,maxEdge=320){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||!Number.isSafeInteger(maxEdge)||maxEdge<=0)throw Error('Video dimensions are unavailable.');
 const s=Math.min(1,maxEdge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*s)),height:Math.max(1,Math.round(height*s))};
}
export function sourceDimensions(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)return {text:'Pixel dimensions unavailable',warning:''};
 return {text:'Decoded video: '+width+' × '+height+' pixels',warning:Math.min(width,height)<=360?'Low-resolution video. Fine detail may be impossible to recover; visual screening can be inconclusive.':'Pixel dimensions do not verify sharpness or original quality.'};
}
export function sampleTimes(duration,interval,maxFrames=360){
 if(!Number.isFinite(duration)||duration<=0||duration>86400||!Number.isFinite(interval)||interval<=0||!Number.isInteger(maxFrames)||maxFrames<2)throw Error('Invalid sampling duration or interval.');
 const step=Math.max(interval,duration/(maxFrames-1)),last=Math.max(0,duration-.05),times=[];
 // Timestamp rounding happens once, before seeking; keep distinct offsets.
 for(let i=0;i<maxFrames-1;i++){const t=Math.min(last,Number((i*step).toFixed(3)));if(times.length&&t<=times.at(-1))break;times.push(t);if(t>=last)break;}
 if(!times.length||last>times.at(-1)){const t=Number(last.toFixed(3));if(t>=(times.at(-1)??-1)&&t!==times.at(-1))times.push(t);}
 return {times,step};
}
export function fitRect(width,height,targetW,targetH){
 if(![width,height,targetW,targetH].every(x=>Number.isFinite(x)&&x>0))throw Error('Invalid image dimensions.');
 const s=Math.min(targetW/width,targetH/height),w=width*s,h=height*s;
 return {x:(targetW-w)/2,y:(targetH-h)/2,w,h};
}
