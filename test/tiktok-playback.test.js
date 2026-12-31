import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialTikTokPlayback,acceptTikTokMessage,updateTikTokPlayback,describeTikTokPlayback} from '../public/tiktok-playback.js';
const source={};
const msg=(type,value,overrides={})=>({source,origin:'https://www.tiktok.com',data:{'x-tiktok-player':true,type,value},...overrides});
test('TikTok accepts only valid protocol events from current exact iframe origin and source',()=>{
 assert.deepEqual(acceptTikTokMessage(msg('onPlayerReady'),source),{kind:'ready'});
 for(const event of [msg('onPlayerReady',null,{source:{}}),msg('onPlayerReady',null,{origin:'https://tiktok.com'}),msg('onPlayerReady',null,{origin:'https://www.tiktok.com.evil.test'}),msg('onPlayerReady',null,{data:{type:'onPlayerReady'}}),msg('onStateChange','1'),msg('onCurrentTime',{currentTime:NaN,duration:10}),msg('onCurrentTime',{currentTime:11,duration:10}),msg('onCurrentTime',{currentTime:1,duration:0}),msg('onPlayerError',{errorCode:'1001'}),msg('onPlayerError',{errorCode:9999}),msg('onCurrentTime',{currentTime:-1,duration:10})])assert.equal(acceptTikTokMessage(event,source),null);
 assert.equal(acceptTikTokMessage(msg('onPlayerReady'),null),null);
});
test('readiness and a playing state are not playback progression; valid paced advancement is distinct',()=>{
 let s=initialTikTokPlayback();const apply=(type,value,now)=>s=updateTikTokPlayback(s,acceptTikTokMessage(msg(type,value),source),now);
 apply('onPlayerReady',null,0);assert.equal(s.state,'ready');assert.equal(s.advanced,false);
 apply('onStateChange',1,100);apply('onCurrentTime',{currentTime:0,duration:10},200);assert.equal(s.advanced,false);
 apply('onCurrentTime',{currentTime:0.2,duration:10},400);assert.equal(s.advanced,true);assert.match(describeTikTokPlayback(s),/not independently verified/);
 apply('onStateChange',2,600);assert.match(describeTikTokPlayback(s),/paused/);
 apply('onPlayerError',{errorCode:3001,errorType:'<script>'},700);assert.match(describeTikTokPlayback(s),/playback error/);assert.doesNotMatch(describeTikTokPlayback(s),/script/);
 assert.equal(initialTikTokPlayback().advanced,false);
});
test('seek jumps, duplicates, buffering, incompatible duration and isolated positions do not count',()=>{
 let s=initialTikTokPlayback();const apply=(type,value,now)=>s=updateTikTokPlayback(s,acceptTikTokMessage(msg(type,value),source),now);
 apply('onStateChange',1,0);apply('onCurrentTime',{currentTime:0,duration:20},100);apply('onCurrentTime',{currentTime:12,duration:20},200);assert.equal(s.advanced,false);
 apply('onCurrentTime',{currentTime:12,duration:20},700);assert.equal(s.advanced,false);
 apply('onStateChange',3,800);apply('onCurrentTime',{currentTime:13,duration:20},900);apply('onStateChange',1,1000);apply('onCurrentTime',{currentTime:14,duration:20},1100);assert.equal(s.advanced,false);
 apply('onCurrentTime',{currentTime:14.2,duration:21},1300);assert.equal(s.advanced,false);
});

test('late idle or ready events preserve an error until explicit recovery',()=>{
 const e=updateTikTokPlayback(initialTikTokPlayback(),{kind:'error',code:1001},0);
 for(const event of [{kind:'ready'},...[-1,0,2,3].map(value=>({kind:'state',value}))])assert.equal(updateTikTokPlayback(e,event,100),e);
 const r=updateTikTokPlayback(e,{kind:'state',value:1},200);assert.equal(r.state,'playing');assert.equal(r.errorCode,null);
});
