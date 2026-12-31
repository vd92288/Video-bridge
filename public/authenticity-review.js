// Experimental qualitative visual review. This does not verify source
// provenance or assign a probability of AI generation.
export const ASSESSMENTS=['possible_visual_anomaly','no_strong_visual_cues','inconclusive'];
export const CATEGORIES=['temporal_continuity','geometry_identity','motion_physics','texture_lighting','editing_compression','other'];
export const AUTHENTICITY_INSTRUCTION=[
 'Review the supplied sampled video frames for visible authenticity cues only. Do not infer origin from the URL, title, source reputation, subject matter or how unusual something looks. Do not claim real, fake, AI-generated, manipulated, or authentic with certainty. No signed provenance, original file bytes, metadata or audio are available for verification.',
 'Begin with what the visual samples actually show. Look across sampled frames for concrete temporal continuity, geometry/object identity, apparent motion and physics, texture, reflections, lighting and edges. Mark details too small, brief or obscured to assess. Explain the observation, not a speculative origin, for each noteworthy cue. Do not make up times, artifact counts or a probability.',
 'For each noteworthy cue, provide a plausible non-AI alternative, such as camera motion, low frame rate, compression, low resolution, edits, time-lapse, conventional CGI, optical distortion, motion blur, lighting or occlusion. A rendered animation, stylized image, duplicate shot, cut, odd object or impossible-looking scene alone is not evidence of generative AI. Do not confuse actual motion relative to the camera with motion in space.',
 'Use possible_visual_anomaly only when a specific unexplained visible anomaly is observed across the samples; include at least one corresponding cue and a competing explanation. Use no_strong_visual_cues only when samples are sufficient for a limited visual review and no such anomaly is observed; it is not proof of camera origin. Use inconclusive when the evidence is ambiguous, sparse, low quality, stylized, or insufficient to distinguish possible causes. A lack of provenance is not evidence of AI generation.',
 'Sampling does not inspect every original frame; do not claim to have observed motion between samples, nor hear or assess sound/dialogue/music. Never reproduce lyrics. Return only the requested JSON. Do not use binary verdicts or invented confidence scores.',
].join('\n\n');
export const AUTHENTICITY_RESPONSE_FORMAT={type:'text',mime_type:'application/json',schema:{type:'object',properties:{
 assessment:{type:'string',enum:ASSESSMENTS},
 visualSummary:{type:'string',description:'Direct visual description, not a provenance assertion.'},
 cues:{type:'array',items:{type:'object',properties:{
  category:{type:'string',enum:CATEGORIES},
  observation:{type:'string',description:'Specific visible cue, not inferred origin.'},
  alternativeExplanation:{type:'string',description:'Plausible alternative or reason the cue is ambiguous.'}
 },required:['category','observation','alternativeExplanation']}},
 limitations:{type:'string',description:'What cannot be assessed from the visual sampling.'}
},required:['assessment','visualSummary','cues','limitations']}};
const bounded=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
export function normalizeAuthenticityAssessment(value){
 if(!value||!ASSESSMENTS.includes(value.assessment)||!bounded(value.visualSummary,1500)||!bounded(value.limitations,1000)||!Array.isArray(value.cues)||value.cues.length>8||(value.assessment==='possible_visual_anomaly'&&value.cues.length===0))throw Error('Invalid visual authenticity assessment.');
 const cues=value.cues.map(cue=>{
  if(!cue||!CATEGORIES.includes(cue.category)||!bounded(cue.observation,800)||!bounded(cue.alternativeExplanation,800))throw Error('Invalid visual authenticity cue.');
  return {category:cue.category,observation:cue.observation.trim(),alternativeExplanation:cue.alternativeExplanation.trim()};
 });
 return {assessment:value.assessment,visualSummary:value.visualSummary.trim(),cues,limitations:value.limitations.trim()};
}
export function formatAuthenticityAssessment(value,samplingFps){
 const labels={possible_visual_anomaly:'Possible visual anomalies — not proof of AI generation',no_strong_visual_cues:'No strong visual cues in the samples — not proof of authentic origin',inconclusive:'Inconclusive'};
 return [
  'EXPERIMENTAL VISUAL REVIEW — not an AI-generation detector verdict.',
  'Requested visual sampling: '+samplingFps+' FPS. The original intervening frames and source provenance were not verified.',
  'Model assessment: '+labels[value.assessment],
  'Visible content: '+value.visualSummary,
  ...value.cues.map(cue=>cue.category.replaceAll('_',' ')+': '+cue.observation+'\nAlternative explanation: '+cue.alternativeExplanation),
  'Limitations: '+value.limitations,
  'Provenance: not checked. No finding establishes AI-generated, manipulated, or camera-original media.',
  'Audio and dialogue were not analyzed; their presence or absence is unknown.',
 ].join('\n\n');
}
