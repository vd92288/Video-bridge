import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {formatResults,TEST_NAMES} from '../public/playback-checklist.js';
import {publicPlayerPrefill,playerSharePath} from '../public/public-embed.js';
test('device report distinguishes guest and signed playback from stills and unavailable',()=>{
 const result=formatResults({youtube:'signed',facebook:'guest',instagram:'still',tiktok:'blocked',x:'unknown',boat:'error',nasa:'fake'});
 assert.match(result,/YouTube: played signed in/);assert.match(result,/Facebook: played without an account/);
 assert.match(result,/Instagram: still \/ Play only/);assert.match(result,/TikTok: unavailable \/ login required/);
 assert.match(result,/NASA original: not tried/);assert.equal(result.split('\n').length,8);
 assert.equal((formatResults({}).match(/not tried/g)||[]).length,7);
});
test('checklist is same-origin navigation only, seven distinct explicit tests with no embedded media',async()=>{
 const html=await readFile(new URL('../public/playback-checklist.html',import.meta.url),'utf8');
 const hrefs=[...html.matchAll(/href="([^"]+)" target="_blank" rel="noopener noreferrer"/g)].map(m=>m[1]);
 assert.equal(hrefs.length,9);assert.equal(new Set(hrefs).size,9);assert.match(html,/Optional X animation test/);assert.match(html,/1719399808123765003/);
 for(const href of hrefs){
  const url=new URL(href,'https://test.local');
  assert.equal(url.origin,'https://test.local');
  if(url.pathname==='/public-player.html'){const prefill=publicPlayerPrefill(url.search);assert.ok(prefill);assert.equal(playerSharePath(prefill),href);}
  else if(url.pathname==='/reconstruction.html'){assert.equal(url.searchParams.get('source'),'boat');}
  else {assert.equal(url.pathname,'/original-player.html');assert.ok(['boat','nasa'].includes(url.searchParams.get('source')));}
 }
 assert.deepEqual([...html.matchAll(/data-test-result="([^"]+)"/g)].map(m=>m[1]),Object.keys(TEST_NAMES));
 assert.match(html,/Load verified original, then Play original or Save exact original/);
 assert.match(html,/latest showed only a still\. Motion not confirmed/);
 assert.match(html,/changed fine water detail\. Neither uses AI/);
 assert.doesNotMatch(html,/<iframe|<video|<form|autoplay=|src="https?:/i);
});
