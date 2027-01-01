import {test} from 'node:test';
import assert from 'node:assert/strict';
import {describeEmbedReady} from '../public/public-embed.js';
import fs from 'node:fs';
test('Instagram preview status is not portrayed as confirmed video playback',()=>{
 const msg=describeEmbedReady('instagram','embed_markup_available');
 assert.match(msg,/Instagram preview opened/);
 assert.match(msg,/Some posts show only a picture/);
 assert.match(msg,/Open original post/);
 assert.match(msg,/Playback is not confirmed/);
});
test('Facebook and X keep their unconfirmed player status while TikTok keeps its own telemetry',()=>{
 assert.match(describeEmbedReady('facebook','embed_markup_available'),/may still be blocked/);
 assert.match(describeEmbedReady('x','provider_player_only'),/Playback is not confirmed/);
 const source=fs.readFileSync(new URL('../public/public-player.js',import.meta.url),'utf8');
 assert.match(source,/if\(!showProviderStatus\(\)\)show\(describeEmbedReady\(parsed.provider,data.eligibility\)\)/);
 assert.match(source,/frame.sandbox='allow-scripts allow-forms allow-popups allow-presentation'/);
});
