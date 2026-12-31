// Passive, source-bound TikTok player telemetry. No commands, autoplay, content
// extraction or claims of independently decoded video. Official event protocol:
// https://developers.tiktok.com/docs/en/embed-player
export const initialTikTokPlayback=()=>({state:'waiting',prior:null,advanced:false,time:null,duration:null,errorCode:null});
export function acceptTikTokMessage(event,source){
 if(!source||event?.source!==source||event.origin!=='https://www.tiktok.com')return null;
 const data=event.data;
 if(!data||typeof data!=='object'||Array.isArray(data)||data['x-tiktok-player']!==true)return null;
 const {type,value}=data;
 if(type==='onPlayerReady')return {kind:'ready'};
 if(type==='onStateChange'&&[-1,0,1,2,3].includes(value))return {kind:'state',value};
 if(type==='onCurrentTime'&&value&&typeof value==='object'){
  const {currentTime,duration}=value;
  if(Number.isFinite(currentTime)&&Number.isFinite(duration)&&duration>0&&currentTime>=0&&currentTime<=duration+0.05)return {kind:'time',currentTime,duration};
 }
 if(type==='onPlayerError'&&Number.isInteger(value?.errorCode)&&value.errorCode>=1000&&value.errorCode<4000)return {kind:'error',code:value.errorCode};
 return null;
}
export function updateTikTokPlayback(previous,event,now){
 if(!event)return previous;
 if(event.kind==='ready')return previous.state==='waiting'?{...previous,state:'ready'}:previous;
 if(event.kind==='error')return {...previous,state:'error',prior:null,errorCode:event.code};
 if(event.kind==='state'){
  // Late idle/buffering reports cannot erase a provider error; an explicit
  // playing transition is evidence that the provider has recovered.
  if(previous.state==='error'&&event.value!==1)return previous;
  const state=({[-1]:'ready',0:'ended',1:'playing',2:'paused',3:'buffering'})[event.value];
  return {...previous,state,prior:state==='playing'&&previous.state==='playing'?previous.prior:null,errorCode:null};
 }
 if(event.kind==='time'&&previous.state==='playing'&&Number.isFinite(now)){
  const prior=previous.prior,delta=prior?event.currentTime-prior.time:0,elapsed=prior?(now-prior.now)/1000:0;
  // Require two advancing samples while playing, consistent with elapsed time.
  // Seeking, timer stalls, duplicate reports and a single reported position
  // cannot by themselves establish progression.
  const sameDuration=prior&&Math.abs(event.duration-prior.duration)<0.05;
  const advancing=sameDuration&&elapsed>=0.15&&elapsed<=10&&delta>=0.1&&delta<=elapsed*2+0.15;
  return {...previous,advanced:previous.advanced||Boolean(advancing),time:event.currentTime,duration:event.duration,prior:{time:event.currentTime,duration:event.duration,now}};
 }
 return previous;
}
export function describeTikTokPlayback(s){
 const progressed=s.advanced?' Provider reported advancing playback earlier.':'';
 if(s.state==='error'){
  const reasons={1001:'media unavailable or invalid',2001:'provider server error',3001:'playback error',3002:'autoplay blocked'};
  return 'TikTok reports '+(reasons[s.errorCode]||'an error')+' ('+s.errorCode+').'+progressed;
 }
 if(s.state==='playing')return s.advanced?'TikTok reports advancing playback. Actual visible content is not independently verified.':'TikTok reports playing; waiting for advancing time reports.';
 if(s.state==='paused'||s.state==='ended'||s.state==='buffering')return 'TikTok reports '+s.state+'.'+progressed;
 if(s.state==='ready')return 'TikTok reports the player is ready. Press Play to test.';
 return 'Waiting for TikTok player status; a visible frame does not confirm playback.';
}
