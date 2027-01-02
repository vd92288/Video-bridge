// Independent MP4 movie-duration check. The demuxer may expose coded frames
// outside an edit list; refuse ambiguous timelines instead of exporting them.
const fail=()=>{throw Error('Source presentation timeline is ambiguous. No video created.');};
function boxes(bytes,start,end){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
 let off=start;
 while(off<end){
  if(out.length>=128||end-off<8)fail();
  let size=view.getUint32(off),head=8;
  const type=String.fromCharCode(...bytes.subarray(off+4,off+8));
  if(size===1){if(end-off<16)fail();const big=view.getBigUint64(off+8);if(big>BigInt(end-off))fail();size=Number(big);head=16;}
  if(size===0)size=end-off;
  if(size<head||size>end-off)fail();
  out.push({type,start:off+head,end:off+size});off+=size;
 }
 return out;
}
export function readMovieTimeline(bytes,maxSeconds=30){
 if(!(bytes instanceof Uint8Array)||bytes.length<24)fail();
 const outer=boxes(bytes,0,bytes.length);
 const movies=outer.filter(x=>x.type==='moov');
 if(movies.length!==1||!outer.some(x=>x.type==='ftyp')||!outer.some(x=>x.type==='mdat')||outer.some(x=>x.type==='moof'))fail();
 const children=boxes(bytes,movies[0].start,movies[0].end).filter(x=>x.type==='mvhd');
 if(children.length!==1)fail();
 const {start,end}=children[0],v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),version=bytes[start];
 let scale,ticks;
 if(version===0&&end-start>=20){scale=v.getUint32(start+12);ticks=v.getUint32(start+16);}
 else if(version===1&&end-start>=32){scale=v.getUint32(start+20);const big=v.getBigUint64(start+24);if(big>BigInt(Number.MAX_SAFE_INTEGER))fail();ticks=Number(big);}
 else fail();
 const seconds=ticks/scale;
 if(!scale||!ticks||!Number.isFinite(seconds)||seconds<=0||![30,45].includes(maxSeconds))fail();
 if(seconds>maxSeconds+.002)throw Error('Video exceeds the '+maxSeconds+'-second rebuild limit. No video created.');
 return {seconds,tolerance:Math.min(.002,1/scale+.00005)};
}
export function validatePresentation(movie,decoderDuration,times){
 if(!movie||!Number.isFinite(decoderDuration)||!Array.isArray(times)||!times.length)fail();
 const tolerance=Math.min(.001,movie.tolerance);
 if(Math.abs(decoderDuration-movie.seconds)>movie.tolerance||Math.abs(times[0].time)>tolerance)fail();
 let prior=-Infinity,end=0;
 for(const frame of times){
  if(!Number.isFinite(frame.time)||!Number.isFinite(frame.duration)||frame.duration<=0||frame.time<=prior)fail();
  if(prior!==-Infinity&&Math.abs(frame.time-end)>tolerance)fail();
  prior=frame.time;end=frame.time+frame.duration;
 }
 if(Math.abs(end-movie.seconds)>movie.tolerance)fail();
 return end;
}
