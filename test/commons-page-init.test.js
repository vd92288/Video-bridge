import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
test('Commons browser entry initializes with only its own page elements',()=>{
 const run=spawnSync(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const html=fs.readFileSync('./public/commons-original.html','utf8');
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  const elements=new Map(ids.map(id=>[id,{disabled:true,textContent:'',addEventListener(){}}]));
  globalThis.document={getElementById(id){return elements.get(id)||null}};
  const source='https://commons.wikimedia.org/wiki/File:Earthworm_video.webm';
  globalThis.location={search:'?'+new URLSearchParams({source})};
  globalThis.addEventListener=()=>{};
  await import('./public/commons-original.js');
  assert.equal(elements.get('commonsLoad').disabled,false);
  assert.equal(elements.get('commonsStatus').textContent,'Ready. No publisher request made.');
  assert.equal(elements.get('commonsSource').href,source);
 `],{cwd:root,encoding:'utf8',timeout:10000});
 assert.equal(run.status,0,run.stderr||run.error?.message);
});
