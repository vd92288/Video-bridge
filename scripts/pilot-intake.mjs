// Offline administrator draft only. Do not change any live configuration or
// make up an ID. Obtain the exact public link and confirmation of the source
// association and permissions from the poster before approving this draft.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {socialPost,socialEligibility,fetchCreatorRebuild} from '../social-creator-source.js';
import {PILOT_MASTER} from '../public/pilot-proof.js';
const fields=['postUrl','reviewedByAdmin','creatorPermissionConfirmed','platformPermissionConfirmed','postedExactClipConfirmed','rightsEvidenceRef'];
export async function reviewPilot(manifest,existing={}){
 if(!manifest||Object.getPrototypeOf(manifest)!==Object.prototype||Object.keys(manifest).length!==fields.length||fields.some(k=>!Object.hasOwn(manifest,k)))throw Error('Supply a complete review manifest.');
 const post=socialPost(manifest.postUrl);
 if(post.provider!=='facebook')throw Error('Pilot requires one exact Facebook video post.');
 if(manifest.reviewedByAdmin!==true||manifest.creatorPermissionConfirmed!==true||manifest.platformPermissionConfirmed!==true||manifest.postedExactClipConfirmed!==true||typeof manifest.rightsEvidenceRef!=='string'||manifest.rightsEvidenceRef.trim().length<8||manifest.rightsEvidenceRef.length>400)throw Error('Independent review, consent, platform permission and exact clip association are required.');
 if(!existing||Object.getPrototypeOf(existing)!==Object.prototype||Object.entries(existing).some(([k,v])=>!['facebook','tiktok','youtube','x'].includes(k)||!Array.isArray(v)||v.some(id=>typeof id!=='string'))||existing.facebook&&new Set(existing.facebook).size!==existing.facebook.length)throw Error('Existing approval registry malformed; do not overwrite it.');
 const approved={...existing,facebook:[...new Set([...(existing.facebook||[]),post.id])]};
 const pilot={provider:'facebook',id:post.id,sha256:PILOT_MASTER.sha256,reviewedByAdmin:true,creatorPermissionConfirmed:true,platformPermissionConfirmed:true,postedExactClipConfirmed:true};
 const env={SOCIAL_REBUILD_APPROVED:JSON.stringify(approved),SOCIAL_REBUILD_PILOT:JSON.stringify(pilot)};
 if(socialEligibility(post,env).kind!=='registered-pilot')throw Error('Pilot gate did not accept the draft.');
 const noNetwork=()=>{throw Error('Unexpected external request.');};
 const copy=await fetchCreatorRebuild(post,env,noNetwork,AbortSignal.timeout(5000),noNetwork,noNetwork);
 if(copy.sha256!==PILOT_MASTER.sha256)throw Error('Pilot master proof mismatch.');
 return {status:'review-draft-only',post,pilotMaster:PILOT_MASTER,proposedEnvironment:env,limitations:['No source enabled or post created.','Confirm exact public post and permissions independently; master is not a visual match claim about the social rendition.','Merge only after administrator verifies existing approval settings.']};
}
async function main(){const [manifest,existing,...extra]=process.argv.slice(2);if(!manifest||!existing||extra.length)throw Error('Usage: node scripts/pilot-intake.mjs private-review.json current-approvals.json');console.log(JSON.stringify(await reviewPilot(JSON.parse(await readFile(manifest,'utf8')),JSON.parse(await readFile(existing,'utf8'))),null,2));}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
