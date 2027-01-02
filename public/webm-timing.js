// Narrow independent verifier for a fully bounded, fixed-duration, silent
// WebM/Matroska VP8/VP9 stream. Do not generalize to laced, encrypted,
// reordered, variable-duration, multi-track or truncated streams.
const fail=()=>{throw Error('WebM presentation timeline is ambiguous. No video created.');};
const MAX_FRAMES=1800;
function readVint(bytes,p,end,id=false){
 if(p>=end)fail();
 let w=1;while(w<=8&&!(bytes[p]&(0x100>>w)))w++;
 if(w>8||(id&&w>4)||p+w>end)fail();
 let val=0n;for(let i=0;i<w;i++)val=(val<<8n)|BigInt(bytes[p+i]);
 if(!id){val-=1n<<BigInt(w*7);if(val===(1n<<BigInt(w*7))-1n)fail();}
 if(val>BigInt(Number.MAX_SAFE_INTEGER))fail();return [Number(val),w];
}
function elements(bytes,start,end,max){
 const out=[];
 for(let p=start;p<end;){
  if(out.length>=max)fail();
  const [id,iw]=readVint(bytes,p,end,true);const [size,sw]=readVint(bytes,p+iw,end);
  const a=p+iw+sw,b=a+size;if(b>end||b<a)fail();out.push({id,start:a,end:b});p=b;
 }
 return out;
}
function one(rows,id,optional=false){
 const a=rows.filter(x=>x.id===id);if(a.length===0&&optional)return null;if(a.length!==1)fail();return a[0];
}
function uint(bytes,row){
 if(!row||row.end-row.start<1||row.end-row.start>8)fail();
 let n=0n;for(let p=row.start;p<row.end;p++)n=(n<<8n)|BigInt(bytes[p]);
 if(n>BigInt(Number.MAX_SAFE_INTEGER))fail();return Number(n);
}
function text(bytes,row){return String.fromCharCode(...bytes.subarray(row.start,row.end));}
function decimal(bytes,row){const n=row.end-row.start;const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(n===4)return v.getFloat32(row.start);if(n===8)return v.getFloat64(row.start);fail();}
function only(rows,allowed){if(rows.some(x=>!allowed.includes(x.id)))fail();}
export function readWebmTimeline(bytes,maxSeconds=30){
 if(!(bytes instanceof Uint8Array)||bytes.length<64||bytes.length>15_000_000||![30,45].includes(maxSeconds))fail();
 const roots=elements(bytes,0,bytes.length,2);if(roots.length!==2||roots[0].id!==0x1a45dfa3||roots[1].id!==0x18538067)fail();
 const ebml=elements(bytes,roots[0].start,roots[0].end,16);if(text(bytes,one(ebml,0x4282))!=='webm')fail();
 const seg=elements(bytes,roots[1].start,roots[1].end,MAX_FRAMES+12);
 only(seg,[0x114d9b74,0x1549a966,0x1654ae6b,0x1f43b675,0x1c53bb6b,0x1254c367,0xec,0xbf]);
 const info=one(seg,0x1549a966),tr=one(seg,0x1654ae6b);
 const inf=elements(bytes,info.start,info.end,24);
 // Restrict segment metadata to ordinary timing/title/creation fields.
 only(inf,[0x2ad7b1,0x4489,0x7ba9,0x4d80,0x5741,0x73a4,0x4461,0xec,0xbf]);
 const scaleRow=one(inf,0x2ad7b1,true),scale=scaleRow?uint(bytes,scaleRow):1_000_000;
 const ticks=decimal(bytes,one(inf,0x4489));const seconds=ticks*scale/1e9;
 if(scale<1||scale>1e9||!Number.isFinite(seconds)||seconds<=0||seconds>maxSeconds+.000001)fail();
 const entries=elements(bytes,tr.start,tr.end,8);only(entries,[0xae,0xec,0xbf]);const entry=one(entries,0xae);
 const fields=elements(bytes,entry.start,entry.end,32);
 // Forbid timestamp scale overrides, codec delay, seek pre-roll, content
 // encryption/compression, lacing and track variants rather than guessing.
 only(fields,[0xd7,0x73c5,0x83,0x9c,0x22b59c,0x86,0x23e383,0xe0,0x88,0xb9,0x55aa,0x536e,0xec,0xbf]);
 if(uint(bytes,one(fields,0x83))!==1||uint(bytes,one(fields,0xd7))!==1||!['V_VP8','V_VP9'].includes(text(bytes,one(fields,0x86))))fail();
 const defaultDuration=uint(bytes,one(fields,0x23e383))/1e9;
 if(!Number.isFinite(defaultDuration)||defaultDuration<=0||defaultDuration>seconds)fail();
 const lacing=one(fields,0x9c,true),enabled=one(fields,0xb9,true);if(lacing&&uint(bytes,lacing)!==0||enabled&&uint(bytes,enabled)!==1)fail();
 const video=one(fields,0xe0);const geometry=elements(bytes,video.start,video.end,24);
 // Only coded/display dimensions, colour metadata, and interlace flag zero
 // accepted. Actual decoder must still verify display dimensions.
 only(geometry,[0xb0,0xba,0x54b0,0x54ba,0x54b2,0x9a,0x55b0,0xec,0xbf]);
 const width=uint(bytes,one(geometry,0xb0)),height=uint(bytes,one(geometry,0xba));
 if(!width||!height||width>1920||height>1920||width*height>1920*1080)fail();
 const dw=one(geometry,0x54b0,true),dh=one(geometry,0x54ba,true),du=one(geometry,0x54b2,true),inter=one(geometry,0x9a,true);
 if(dw&&uint(bytes,dw)!==width||dh&&uint(bytes,dh)!==height||du&&uint(bytes,du)!==0||inter&&![0,2].includes(uint(bytes,inter)))fail();
 const times=[];let seenTracks=false,seenInfo=false,prior=-Infinity;
 for(const row of seg){
  if(row.id===0x1549a966)seenInfo=true;if(row.id===0x1654ae6b)seenTracks=true;
  if(row.id!==0x1f43b675)continue;
  if(!seenInfo||!seenTracks)fail();
  const cluster=elements(bytes,row.start,row.end,MAX_FRAMES+16);
  only(cluster,[0xe7,0xa3,0xab,0xa7,0xec,0xbf]);
  const c=uint(bytes,one(cluster,0xe7));
  for(const block of cluster.filter(x=>x.id===0xa3)){
   if(times.length>=MAX_FRAMES||block.end-block.start<5)fail();
   const [track,tw]=readVint(bytes,block.start,block.end);
   if(track!==1||tw!==1||block.start+tw+3>=block.end)fail();
   const pos=block.start+tw,v=new DataView(bytes.buffer,bytes.byteOffset+pos,3);
   const rel=v.getInt16(0),flags=v.getUint8(2);
   // Invisible/discardable or laced blocks cannot be assumed to present exactly one frame.
   if(flags&0x7f)fail();
   const time=(c+rel)*scale/1e9;
   if(!Number.isFinite(time)||time<0||time<=prior)fail();
   times.push({time,duration:defaultDuration});prior=time;
  }
 }
 if(!times.length)fail();
 const tolerance=Math.min(.001,scale/1e9+.000001);
 if(Math.abs(times[0].time)>1e-7)fail();
 // Fixed-duration constraint; refuse any gap, overlap, or ambiguous final duration.
 for(let i=1;i<times.length;i++)if(Math.abs(times[i].time-times[i-1].time-times[i-1].duration)>1e-7)fail();
 if(Math.abs(times.at(-1).time+defaultDuration-seconds)>1e-7)fail();
 return {seconds,tolerance,times,width,height};
}
export function compareWebmPackets(movie,packets,decoderDuration){
 if(!movie||!Array.isArray(packets)||packets.length!==movie.times.length||!Number.isFinite(decoderDuration)||Math.abs(decoderDuration-movie.seconds)>movie.tolerance)fail();
 for(let i=0;i<packets.length;i++){
  const a=packets[i],b=movie.times[i];if(!Number.isFinite(a.time)||!Number.isFinite(a.duration)||Math.abs(a.time-b.time)>1e-7||Math.abs(a.duration-b.duration)>1e-7)fail();
 }
 return movie.seconds;
}
