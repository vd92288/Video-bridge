import { normalizeAuthenticityAssessment } from '../public/authenticity-review.js';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { youtubeEvidenceLinks, validateSegmentWindows, normalizeSegmentObservations, planSegmentWindows, segmentRequestCoverage } from '../public/youtube-evidence.js';

export const STAGING = 'https://video-bridge-test.onrender.com';
export const PROMPT = 'Describe the visual sequence from beginning to end, with at least three distinct timestamps and specific visible details at each. Distinguish observed features from interpretation. Do not quote speech or music.';

// Explicit one-video staging probe. Never resubmit on errors; content grading
// requires independent human evidence. No credentials or original media needed.
export async function validateYouTube({ url, revision, durationSeconds = null, detail = 'standard', samplingFps = 1, thinkingLevel = 'minimal', evidenceWindow = null, evidenceClaim = null, evidenceWindows = null, authenticityReview = false }, {
  fetchImpl = fetch, now = () => performance.now(), wait = sleep,
  maxWaitMs = 200_000, pollMs = 4_000
} = {}) {
  const source = new URL(url);
  if (!((source.origin === 'https://www.youtube.com' && source.pathname === '/watch' &&
      /^[A-Za-z0-9_-]{11}$/.test(source.searchParams.get('v') || '')) ||
      (source.origin === 'https://youtu.be' && /^\/[A-Za-z0-9_-]{11}$/.test(source.pathname))) ||
      source.username || source.password) throw new Error('Use an ordinary public YouTube link.');
  if (!/^[a-f0-9]{40}$/i.test(revision || '')) throw new Error('Expected staging commit SHA is required.');
  if (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0))
    throw new Error('Reference duration must be positive.');
  if (!['standard','high'].includes(detail)) throw new Error('Invalid visual detail setting.');
  if (detail === 'high' && (durationSeconds === null || durationSeconds > 120)) throw new Error('High-detail experiments require a reference duration of at most 120 seconds.');
  if (![1,2].includes(samplingFps) || (detail === 'high' && samplingFps !== 1)) throw new Error('Invalid sampling FPS setting. Use 1 or 2; high detail requires 1 FPS.');
  if (samplingFps === 2 && (durationSeconds === null || durationSeconds > 120)) throw new Error('Two-FPS experiments require a reference duration of at most 120 seconds.');
  if (!['minimal','low'].includes(thinkingLevel) || (thinkingLevel === 'low' && (detail !== 'standard' || samplingFps !== 1))) throw new Error('Invalid thinking level: low requires standard detail and 1 FPS.');
  if (thinkingLevel === 'low' && (durationSeconds === null || durationSeconds > 120)) throw new Error('Low-thinking experiments require a reference duration of at most 120 seconds.');
  if (evidenceWindow !== null) {
    const {startSeconds,endSeconds} = evidenceWindow;
    if (!Number.isSafeInteger(startSeconds) || !Number.isSafeInteger(endSeconds) || startSeconds < 0 || endSeconds - startSeconds < 2 || endSeconds - startSeconds > 15 || detail !== 'standard' || samplingFps !== 1 || thinkingLevel !== 'minimal' || durationSeconds === null || endSeconds > durationSeconds) throw new Error('Invalid evidence window: use a 2–15 second whole-second interval within the reference duration, standard detail, 1 FPS and minimal thinking.');
  }
  if (evidenceClaim !== null && (evidenceWindow === null || typeof evidenceClaim !== 'string' || !evidenceClaim.trim() || evidenceClaim.trim().length > 500)) throw new Error('Evidence claim requires a bounded evidence window and 1–500 characters.');
  if (evidenceClaim !== null) evidenceClaim = evidenceClaim.trim();
  if(evidenceWindows!==null){
    if(evidenceWindow!==null||evidenceClaim!==null||detail!=='standard'||samplingFps!==1||thinkingLevel!=='minimal')throw Error('Segment review cannot be combined with another evidence mode or experimental settings.');
    if(durationSeconds===null)throw Error('Segment review requires a reference duration.');
    evidenceWindows=validateSegmentWindows(evidenceWindows,durationSeconds);
  }
  if(typeof authenticityReview!=='boolean'||(authenticityReview&&(evidenceClaim!==null||evidenceWindows!==null||detail!=='standard'||thinkingLevel!=='minimal'||durationSeconds===null||durationSeconds>(evidenceWindow===null?120:300)||(samplingFps===2&&durationSeconds>30))))throw Error('Visual authenticity review requires standard detail, minimal thinking and reference duration of at most 120 seconds (30 at 2 FPS or 300 for bounded 1 FPS window); no claim or multi-segment mode.');
  const expectedSegmentCoverage=evidenceWindows===null?null:segmentRequestCoverage(evidenceWindows,durationSeconds);
  const report = { requestedAuthenticityReview:authenticityReview, requestedSegmentCoverage:expectedSegmentCoverage, requestedEvidenceWindows:evidenceWindows, requestedEvidenceClaim:evidenceClaim, requestedEvidenceWindow:evidenceWindow, requestedThinkingLevel:thinkingLevel, requestedSamplingFps:samplingFps, requestedVisualDetail:detail, sourceUrl: source.href, expectedRevision: revision,
    checkedAt: new Date().toISOString(), referenceDurationSeconds: durationSeconds,
    transport: 'not_started', content: 'ungraded' };
  const call = async (path, init = {}, timeout = 25_000) => {
    const response = await fetchImpl(STAGING + path, { ...init, signal: AbortSignal.timeout(timeout), redirect: 'error' });
    let body;
    try { body = await response.json(); } catch { throw new Error('Unreadable HTTP ' + response.status + ' response'); }
    if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + String(body.error || 'Request failed'));
    return body;
  };
  let started = null;
  try {
    const health = await call('/api/health', {}, 60_000);
    report.revision = health.revision;
    report.version = health.version;
    if (!health.ok || health.revision !== revision || !health.geminiConfigured)
      throw new Error('Staging revision or configuration does not match; no submission made.');
    started = now();
    report.transport = 'unknown';
    const path = '/api/analyze-youtube/jobs';
    const job = await call(path, { method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({ url: source.href, prompt: PROMPT, detail, samplingFps, thinkingLevel, evidenceWindow, evidenceClaim, evidenceWindows, authenticityReview, referenceDurationSeconds:durationSeconds }) });
    if (!/^[A-Za-z0-9_-]{32}$/.test(job.jobId || '')) throw new Error('Invalid job ID; no resubmission.');
    while (now() - started < maxWaitMs) {
      const remaining = maxWaitMs - (now() - started);
      await wait(Math.min(pollMs, remaining));
      if (now() - started >= maxWaitMs) break;
      const state = await call(path + '/' + job.jobId, {}, Math.max(1, Math.min(25_000, maxWaitMs - (now() - started))));
      if (state.state === 'pending') continue;
      if (state.state === 'failed') {
        report.transport = 'failed';
        report.error = String(state.error || 'Analysis failed');
        return report;
      }
      if (state.state !== 'complete' || typeof state.result?.outputText !== 'string' || !state.result.outputText.trim())
        throw new Error('Unexpected or empty completion; no resubmission.');
      report.transport = 'complete';
      report.model = state.result.model;
      report.analysisMode = state.result.analysisMode || null;
      report.samplingFps = state.result.samplingFps || null;
      report.visualDetail = state.result.visualDetail || null;
      report.thinkingLevel = state.result.thinkingLevel || null;
      report.evidenceWindow = state.result.evidenceWindow ?? null;
      const windowMatched = evidenceWindow === null ? report.evidenceWindow === null :
        report.evidenceWindow?.startSeconds === evidenceWindow.startSeconds && report.evidenceWindow?.endSeconds === evidenceWindow.endSeconds;
      report.evidenceClaim = state.result.evidenceClaim ?? null;
      report.claimAssessment = state.result.claimAssessment ?? null;
      const claimMatched = report.evidenceClaim === evidenceClaim && (evidenceClaim === null ? report.claimAssessment === null : ['supported','contradicted','inconclusive'].includes(report.claimAssessment?.assessment) && typeof report.claimAssessment?.observations === 'string' && report.claimAssessment.observations.trim() && typeof report.claimAssessment?.limitations === 'string' && report.claimAssessment.limitations.trim());
      report.evidenceWindows=state.result.evidenceWindows??null;
      report.segmentObservations=state.result.segmentObservations??null;
      report.segmentCoverage=state.result.segmentCoverage??null;
      let segmentsMatched=evidenceWindows===null?report.evidenceWindows===null&&report.segmentObservations===null:JSON.stringify(report.evidenceWindows)===JSON.stringify(evidenceWindows);
      if(evidenceWindows!==null){try{
        const checked=normalizeSegmentObservations(evidenceWindows,report.segmentObservations);
        segmentsMatched=segmentsMatched&&JSON.stringify(checked)===JSON.stringify(report.segmentObservations)&&JSON.stringify(report.segmentCoverage)===JSON.stringify(expectedSegmentCoverage);
      }catch{segmentsMatched=false;}}
      report.authenticityReview=state.result.authenticityReview??false;
      report.authenticityAssessment=state.result.authenticityAssessment??null;
      report.provenanceStatus=state.result.provenanceStatus??null;
      let authMatched=report.authenticityReview===authenticityReview;
      if(authenticityReview){try{authMatched=authMatched&&report.provenanceStatus==='not_checked'&&JSON.stringify(normalizeAuthenticityAssessment(report.authenticityAssessment))===JSON.stringify(report.authenticityAssessment);}catch{authMatched=false;}}
      else authMatched=authMatched&&report.authenticityAssessment===null&&report.provenanceStatus===null;
      report.configurationMatched = authMatched && segmentsMatched && Boolean(claimMatched) && windowMatched && report.analysisMode === (authenticityReview?'sampled-visual-authenticity':evidenceWindows!==null?'sampled-visual-segments':evidenceWindow === null ? 'sampled-visual-frames' : 'sampled-visual-window') && report.samplingFps === samplingFps && report.visualDetail === detail && report.thinkingLevel === thinkingLevel;
      report.outputText = state.result.outputText;
      const anchors = !authenticityReview && evidenceWindow === null && evidenceWindows===null ? youtubeEvidenceLinks(state.result.sourceUrl, state.result.outputText) : [];
      report.anchors = anchors;
      if (durationSeconds !== null) report.anchorsBeyondReference = anchors.filter(a => a.seconds >= durationSeconds);
      return report;
    }
    report.error = 'Polling window ended; job completion remains unknown. No resubmission.';
    return report;
  } catch (error) {
    report.error = String(error.message || error);
    return report;
  } finally {
    if (started !== null) report.elapsedSeconds = Math.round((now() - started) / 10) / 100;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [flag, url, revision, duration, detail, fps, thinking, start, end, claim] = process.argv.slice(2);
  if (flag !== '--live' || !url || !revision) {
    console.error('Usage: node scripts/validate-youtube.mjs --live <ordinary-public-youtube-url> <expected-staging-sha> [reference-duration-seconds] [standard|high] [1|2] [minimal|low] [window-start-seconds window-end-seconds [evidence-claim] | --segments JSON-array | --planned-segments | --authenticity | --authenticity-window start end]');
    process.exitCode = 2;
  } else {
    try {
      const report = await validateYouTube({ url, revision, durationSeconds: duration === undefined ? null : Number(duration), detail:detail || 'standard', samplingFps:fps === undefined ? 1 : Number(fps), thinkingLevel:thinking || 'minimal', evidenceWindow:start==='--authenticity-window'?{startSeconds:Number(end),endSeconds:Number(claim)}:['--segments','--planned-segments','--authenticity'].includes(start)||(start===undefined&&end===undefined)?null:{startSeconds:Number(start),endSeconds:Number(end)}, evidenceClaim:start==='--authenticity-window'?null:claim??null,evidenceWindows:start==='--segments'?JSON.parse(end):start==='--planned-segments'?planSegmentWindows(Number(duration)):null,authenticityReview:['--authenticity','--authenticity-window'].includes(start) });
      console.log(JSON.stringify(report, null, 2));
      if (report.transport !== 'complete' || !report.configurationMatched) process.exitCode = 1;
    } catch (error) { console.error(error.message); process.exitCode = 2; }
  }
}
