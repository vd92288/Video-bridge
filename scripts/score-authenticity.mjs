import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
export const LABELS=['camera_original','conventional_edit_or_cgi','ai_generated','ai_manipulated'];
const ASSESSMENTS=['possible_visual_anomaly','no_strong_visual_cues','inconclusive'];
const bounded=(x)=>typeof x==='string'&&x.trim().length>0;
const ratio=(a,b)=>b===0?null:a/b;
// Score screening flags, not forensic AI verdicts. Group different model,
// revision, sampling and scope modes separately; duplicate source IDs in
// a group are rejected to prevent counting repeated trials as independence.
export function scoreAuthenticity(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Provide independently labeled trial records.');
 const groups=new Map();
 for(const row of rows){
  if(!bounded(row?.fixtureId)||!LABELS.includes(row?.groundTruthLabel)||!bounded(row?.labelBasis)||!bounded(row?.revision)||!bounded(row?.model)||![1,2].includes(row?.samplingFps)||!['whole','window'].includes(row?.scopeMode)||!['complete','failed','unknown'].includes(row?.transport)||(row.transport==='complete'&&!ASSESSMENTS.includes(row?.assessment)))throw Error('Invalid labeled trial record.');
  const key=JSON.stringify([row.revision,row.model,row.samplingFps,row.scopeMode]);
  let group=groups.get(key);
  if(!group){group={revision:row.revision,model:row.model,samplingFps:row.samplingFps,scopeMode:row.scopeMode,seen:new Set(),positive:{flagged:0,noCues:0,inconclusive:0,unavailable:0},negative:{flagged:0,noCues:0,inconclusive:0,unavailable:0}};groups.set(key,group);}
  if(group.seen.has(row.fixtureId))throw Error('Repeated fixture in one comparison group; use a separate repeatability study.');
  group.seen.add(row.fixtureId);
  const c=row.groundTruthLabel.startsWith('ai_')?group.positive:group.negative;
  const outcome=row.transport!=='complete'?'unavailable':row.assessment==='possible_visual_anomaly'?'flagged':row.assessment==='no_strong_visual_cues'?'noCues':'inconclusive';
  c[outcome]++;
 }
 return [...groups.values()].map(({seen,...group})=>{
  const p=group.positive,n=group.negative,pt=Object.values(p).reduce((a,b)=>a+b,0),nt=Object.values(n).reduce((a,b)=>a+b,0);
  return {...group,trialCount:seen.size,positiveCount:pt,negativeCount:nt,positiveFlagRateAll:ratio(p.flagged,pt),negativeFlagRateAll:ratio(n.flagged,nt),positiveNoCueRateAll:ratio(p.noCues,pt),inconclusiveRateAll:ratio(p.inconclusive+n.inconclusive,pt+nt),unavailableRateAll:ratio(p.unavailable+n.unavailable,pt+nt),flagPrecision:ratio(p.flagged,p.flagged+n.flagged),scope:'Visual screening flags only; no-cues is not proof of authenticity; insufficient or mixed source labels cannot establish general accuracy.'};
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(!process.argv[2])throw Error('Usage: node scripts/score-authenticity.mjs <labeled-trials.json>');
  console.log(JSON.stringify(scoreAuthenticity(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
