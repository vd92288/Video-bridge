import test from 'node:test';
import assert from 'node:assert/strict';
import { validateYouTube, STAGING } from '../scripts/validate-youtube.mjs';
const revision = 'a'.repeat(40);
const url = 'https://www.youtube.com/watch?v=xyI59gYMNjs';
const health = {ok:true, revision, geminiConfigured:true, version:'1.5.4'};
const complete = {state:'complete',result:{sourceUrl:url,model:'test',outputText:'00:05: presenter\n07:15: closing'}};
function mock(responses) {
  let tick = 0; const calls = [];
  return {calls, dependencies:{
    now:()=>tick, wait:async n=>{tick+=n;}, maxWaitMs:12_000,
    fetchImpl:async (target,init)=>{
      assert.ok(target.startsWith(STAGING+'/'));
      calls.push([target,init.method || 'GET']);
      const item=responses.shift();
      if(item instanceof Error) throw item;
      return new Response(JSON.stringify(item), {status:200});
    }
  }};
}
test('single staging request records transport, elapsed, flags, and ungraded content', async ()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},{state:'pending'},complete]);
  const r=await validateYouTube({url,revision,durationSeconds:434.6},m.dependencies);
  assert.equal(r.transport,'complete');assert.equal(r.content,'ungraded');
  assert.equal(r.elapsedSeconds,8);assert.equal(r.anchorsBeyondReference.length,1);
  assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});
test('revision mismatch makes no model request', async ()=>{
  const m=mock([{...health,revision:'b'.repeat(40)}]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'not_started');assert.equal(m.calls.length,1);
});
test('unknown submit outcome never starts a second request', async ()=>{
  const m=mock([health,new Error('connection lost')]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'unknown');assert.equal(m.calls.length,2);
});
test('pending job stops at bounded deadline, without resubmitting', async ()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},{state:'pending'},{state:'pending'}]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'unknown');assert.equal(r.elapsedSeconds,12);
  assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});
test('rejects Shorts before any network access',async()=>{
 const m=mock([]);
 await assert.rejects(validateYouTube({url:'https://www.youtube.com/shorts/xyI59gYMNjs',revision},m.dependencies),/ordinary/);
 assert.equal(m.calls.length,0);
});

test('high-detail probe requires a bounded reference duration', async () => {
 const m=mock([]);
 await assert.rejects(validateYouTube({url,revision,detail:'high',durationSeconds:121},m.dependencies),/at most 120/);
 assert.equal(m.calls.length,0);
});
