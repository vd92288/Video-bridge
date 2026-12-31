import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreAuthenticity} from '../scripts/score-authenticity.mjs';
const fixture=(id,label,assessment,extra={})=>({fixtureId:id,groundTruthLabel:label,labelBasis:'Independent source disclosure',revision:'rev1',model:'test',samplingFps:1,scopeMode:'whole',transport:'complete',assessment,...extra});
test('score includes abstentions and unavailable outcomes, not just convenient completed flags',()=>{
 const [r]=scoreAuthenticity([fixture('p1','ai_generated','possible_visual_anomaly'),fixture('p2','ai_generated','no_strong_visual_cues'),fixture('p3','ai_manipulated','inconclusive'),fixture('n1','camera_original','no_strong_visual_cues'),fixture('n2','conventional_edit_or_cgi','possible_visual_anomaly'),fixture('n3','camera_original',null,{transport:'failed'})]);
 assert.equal(r.positiveFlagRateAll,1/3);assert.equal(r.negativeFlagRateAll,1/3);
 assert.equal(r.positiveNoCueRateAll,1/3);assert.equal(r.inconclusiveRateAll,1/6);assert.equal(r.unavailableRateAll,1/6);assert.equal(r.flagPrecision,1/2);
});
test('separate revisions, models, rates and scopes; absent class metrics null',()=>{
 const groups=scoreAuthenticity([fixture('a','camera_original','no_strong_visual_cues'),fixture('a','camera_original','no_strong_visual_cues',{samplingFps:2}),fixture('a','camera_original','no_strong_visual_cues',{scopeMode:'window'}),fixture('a','camera_original','no_strong_visual_cues',{model:'second'})]);
 assert.equal(groups.length,4);assert.ok(groups.every(g=>g.positiveFlagRateAll===null&&g.trialCount===1));
});
test('unlabeled, invalid and repeated trial records cannot inflate metrics',()=>{
 const r=fixture('a','camera_original','no_strong_visual_cues');
 assert.throws(()=>scoreAuthenticity([r,r]),/Repeated fixture/);
 assert.throws(()=>scoreAuthenticity([{...r,labelBasis:''}]),/Invalid labeled/);
 assert.throws(()=>scoreAuthenticity([{...r,assessment:'real'}]),/Invalid labeled/);
});
