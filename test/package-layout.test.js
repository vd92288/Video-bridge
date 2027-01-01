import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
test('Docker COPY-only runtime package starts and serves health and playback pages',async()=>{
 const recipe=await fs.readFile(path.join(root,'Dockerfile'),'utf8');
 const dest=await fs.mkdtemp(path.join(os.tmpdir(),'video-bridge-docker-layout-'));
 try {
  for(const line of recipe.split(/\r?\n/)){
   if(!line.startsWith('COPY '))continue;
   const pieces=line.trim().split(/\s+/).slice(1), target=pieces.pop();
   assert.ok(target==='./'||target==='./public','Unexpected COPY destination in package test');
   for(const p of pieces){
    assert.match(p,/^[a-zA-Z0-9._-]+$/,'Unexpected COPY source; update package test with Docker semantics');
    await fs.cp(path.join(root,p),target==='./public'?path.join(dest,'public'):path.join(dest,p),{recursive:true});
   }
  }
  const smoke=spawnSync(process.execPath,['--input-type=module','-e',`
     import assert from 'node:assert/strict';
     import {server} from './server.js';
     await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
     try {
      const base='http://127.0.0.1:'+server.address().port;
      const health=await fetch(base+'/api/health'); assert.equal(health.status,200);assert.equal((await health.json()).ok,true);
      for(const route of ['/viewer.html','/public-player.html','/publisher-original.html','/commons-original.html','/commons-link.js','/verified-copy.js','/rebuild-link.html','/rebuild-link.js']){
       const response=await fetch(base+route); assert.equal(response.status,200,route); await response.text();
      }
     }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  `],{cwd:dest,encoding:'utf8',timeout:15000,env:{PATH:process.env.PATH,PORT:'0'}});
  assert.equal(smoke.status,0,smoke.stderr||smoke.error?.message||smoke.stdout);
 } finally {await fs.rm(dest,{recursive:true,force:true});}
});
