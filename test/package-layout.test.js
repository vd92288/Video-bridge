import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
test('Docker image includes root server dependency and public module directory',async()=>{
 const f=await fs.readFile(new URL('../Dockerfile',import.meta.url),'utf8');
 assert.match(f,/COPY server\.js usgs-original\.js \.\//);
 assert.match(f,/COPY public \.\/public/);
});
