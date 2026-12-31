// Experimental qualitative visual review. This does not verify source
// provenance or assign a probability of AI generation.
export const ASSESSMENTS=['possible_visual_anomaly','no_strong_visual_cues','inconclusive'];
export const DISPOSITIONS=['ordinary_explanation_plausible','ambiguous','unexplained_visually'];
export const CATEGORIES=['temporal_continuity','geometry_identity','motion_physics','texture_lighting','editing_compression','other'];
export const AUTHENTICITY_INSTRUCTION=[
 'Review the supplied sampled video frames for visible authenticity cues only. Do not infer origin from the URL, title, source reputation, subject matter or how unusual something looks. Do not claim real, fake, AI-generated, manipulated, or authentic with certainty. No signed provenance, original file bytes, metadata or audio are available for verification.',
 'Begin with what the visual samples actually show. Look across sampled frames for concrete temporal continuity, geometry/object identity, apparent motion and physics, texture, reflections, lighting and edges. Mark details too small, brief or obscured to assess. Explain the observation, not a speculative origin, for each noteworthy cue. Do not make up times, exact sample counts, artifact counts, original frame rate or a probability. Do not claim continuity in all original frames. A coherent appearance in sparse samples does not support camera origin.',
 'For each noteworthy cue, provide a plausible non-AI alternative, such as camera motion, low frame rate, compression, low resolution, edits, time-lapse, conventional CGI, optical distortion, motion blur, lighting or occlusion. A rendered animation, stylized image, duplicate shot, cut, odd object or impossible-looking scene alone is not evidence of generative AI. Do not confuse actual motion relative to the camera with motion in space.',
 'For each cue classify its disposition: ordinary_explanation_plausible if conventional capture/editing/visualization could readily account for it; ambiguous if uncertain; unexplained_visually only when a specific observed feature is difficult to explain by the plausible alternatives. Give distinguishingEvidence as a concrete visible fact that materially weakens the alternative, or an empty string if none. A repeated cut, repeating fade/brightness change, typography, CGI, time-lapse or obvious edited loop is not by itself an unexplained anomaly.',
 'Use possible_visual_anomaly only when at least one concrete cue remains unexplained_visually with distinguishing visual evidence; include a competing explanation. Use no_strong_visual_cues only when samples are sufficient for a limited visual review and no such anomaly or ambiguity is observed; it is not proof of camera origin. Use inconclusive when the evidence is ambiguous, sparse, low quality, stylized, or insufficient to distinguish possible causes. A lack of provenance is not evidence of AI generation.',
 'Treat old film grain, flashing, low-resolution detail, upscaling, interpolation, blockiness, and compression as quality limitations, not evidence of AI. If those limitations materially prevent assessing the relevant cue, choose inconclusive even if the other sampled content looks coherent. Do not infer that a sharp-looking or smooth result is authentic, and do not infer that missing fine detail was generated. If an observed change is only between sparsely sampled frames, do not call it an abrupt unnatural transition without independently visible evidence that excludes ordinary edits or missing intervening motion.',
 'Sampling does not inspect every original frame; do not claim to have observed motion between samples, nor hear or assess sound/dialogue/music. Never reproduce lyrics. Return only the requested JSON. Do not use binary verdicts or invented confidence scores.',
].join('\n\n');
export const AUTHENTICITY_RESPONSE_FORMAT={type:'text',mime_type:'application/json',schema:{type:'object',properties:{
 assessment:{type:'string',enum:ASSESSMENTS},
 visualSummary:{type:'string',description:'Direct visual description, not a provenance assertion.'},
 cues:{type:'array',items:{type:'object',properties:{
  category:{type:'string',enum:CATEGORIES},
  observation:{type:'string',description:'Specific visible cue, not inferred origin.'},
  alternativeExplanation:{type:'string',description:'Plausible alternative or reason the cue is ambiguous.'},
  disposition:{type:'string',enum:DISPOSITIONS},
  distinguishingEvidence:{type:'string',description:'Specific visual fact weakening conventional alternatives; empty if none.'}
 },required:['category','observation','alternativeExplanation','disposition','distinguishingEvidence']}},
 limitations:{type:'string',description:'What cannot be assessed from the visual sampling.'}
},required:['assessment','visualSummary','cues','limitations']}};
// Numbered source samples are available only on the supplied-still route. The
// provider-sampled YouTube route cannot honestly assign its own frame IDs.
export function suppliedFrameResponseFormat(sampleCount) {
 if(!Number.isInteger(sampleCount)||sampleCount<4||sampleCount>16)throw Error('Invalid supplied sample count.');
 const format=JSON.parse(JSON.stringify(AUTHENTICITY_RESPONSE_FORMAT));
 const cue=format.schema.properties.cues.items;
 cue.properties.sampleNumbers={type:'array',items:{type:'integer'},description:'One-based sample numbers actually supporting this observation. Empty if none are identifiable. For temporal comparisons cite at least two actual supplied samples.'};
 cue.required.push('sampleNumbers');
 return format;
}
export function attachSampleEvidence(value,sampleCount){
 if(!Number.isInteger(sampleCount)||sampleCount<4||sampleCount>16)throw Error('Invalid supplied sample count.');
 const normalized=normalizeAuthenticityAssessment(value);
 const temporal=new Set(['temporal_continuity','geometry_identity','motion_physics']);
 const cues=normalized.cues.map((cue,i)=>{
  const supplied=value.cues[i].sampleNumbers;
  const valid=Array.isArray(supplied)&&supplied.length<=sampleCount&&supplied.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=sampleCount)&&new Set(supplied).size===supplied.length;
  const sampleNumbers=valid?[...supplied].sort((a,b)=>a-b):[];
  const adequate=sampleNumbers.length>=(temporal.has(cue.category)?2:1);
  return {...cue,sampleNumbers,...(cue.disposition==='unexplained_visually'&&!adequate?{disposition:'ambiguous',distinguishingEvidence:''}:{})};
 });
 // Reapply the evidence guard once citations have been validated.
 const guarded=normalizeAuthenticityAssessment({...normalized,cues});
 return {...guarded,cues:cues.map((cue,i)=>({...guarded.cues[i],sampleNumbers:cue.sampleNumbers}))};
}
const bounded=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
export function normalizeAuthenticityAssessment(value){
 const proposed=value?.modelAssessment??value?.assessment;
 if(!value||!ASSESSMENTS.includes(proposed)||!bounded(value.visualSummary,1500)||!bounded(value.limitations,1000)||!Array.isArray(value.cues)||value.cues.length>8||(proposed==='possible_visual_anomaly'&&value.cues.length===0))throw Error('Invalid visual authenticity assessment.');
 const cues=value.cues.map(cue=>{
  if(!cue||!CATEGORIES.includes(cue.category)||!bounded(cue.observation,800)||!bounded(cue.alternativeExplanation,800)||!DISPOSITIONS.includes(cue.disposition)||typeof cue.distinguishingEvidence!=='string'||cue.distinguishingEvidence.length>800)throw Error('Invalid visual authenticity cue.');
  return {category:cue.category,observation:cue.observation.trim(),alternativeExplanation:cue.alternativeExplanation.trim(),disposition:cue.disposition,distinguishingEvidence:cue.distinguishingEvidence.trim()};
 });
 const discriminating=cues.some(c=>c.disposition==='unexplained_visually'&&c.category!=='editing_compression'&&c.distinguishingEvidence);
 const unresolved=cues.some(c=>c.disposition!=='ordinary_explanation_plausible');
 // The model's proposed result is not itself sufficient for an anomaly
 // flag. Require a clear differentiating observation; conservatively
 // lower unsupported positive or no-cues results to inconclusive.
 const assessment=proposed==='possible_visual_anomaly'&&!discriminating?'inconclusive':proposed==='no_strong_visual_cues'&&unresolved?'inconclusive':proposed;
 return {assessment,modelAssessment:proposed,visualSummary:value.visualSummary.trim(),cues,limitations:value.limitations.trim()};
}
export function formatAuthenticityAssessment(value,samplingFps,frameEvidence=null){
 const labels={possible_visual_anomaly:'Possible visual anomalies — not proof of AI generation',no_strong_visual_cues:'No strong visual cues in the samples — not proof of authentic origin',inconclusive:'Inconclusive'};
 return [
  'EXPERIMENTAL VISUAL REVIEW — not an AI-generation detector verdict.',
  frameEvidence ? 'Supplied samples: '+frameEvidence.frameCount+' still images. Caller-supplied offsets: '+frameEvidence.callerOffsetsSeconds.join(', ')+' seconds. Original intervening frames and provenance were not verified.' : 'Requested visual sampling: '+samplingFps+' FPS. The original intervening frames and source provenance were not verified.',
  'Visual screening assessment: '+labels[value.assessment],
  ...(value.assessment!==value.modelAssessment?['The model suggested a stronger assessment; the evidence guard downgraded it to inconclusive.']:[]),
  'Visible content: '+value.visualSummary,
  ...value.cues.map(cue=>cue.category.replaceAll('_',' ')+': '+cue.observation+(frameEvidence&&Array.isArray(cue.sampleNumbers)&&cue.sampleNumbers.length?'\nModel-selected samples (not independently verified): '+cue.sampleNumbers.map(n=>'#'+n+' at '+frameEvidence.callerOffsetsSeconds[n-1]+' s').join(', '):'')+'\nAlternative explanation: '+cue.alternativeExplanation+'\nCue status: '+cue.disposition.replaceAll('_',' ')+(cue.distinguishingEvidence?'\nDistinguishing observation: '+cue.distinguishingEvidence:'')),
  'Limitations: '+value.limitations,
  'Provenance: not checked. No finding establishes AI-generated, manipulated, or camera-original media.',
  'Audio and dialogue were not analyzed; their presence or absence is unknown.',
 ].join('\n\n');
}
