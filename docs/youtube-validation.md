# Ordinary YouTube validation gate

Do not expand to Shorts until ordinary watch links are dependable. A successful
HTTP response is not proof of correct analysis. Use public, authorized or silent
material with independent ground truth. Never pass the answer key in the prompt.

For each distinct video, record the source URL, revision, elapsed time, model,
terminal reply, observed facts, claimed timestamps checked independently, and
any significant false or omitted claims. Grade transport and content separately.

Before declaring the first milestone reliable:
- Exercise at least ten independently chosen ordinary videos spanning short,
  medium and longer durations, talking scenes, motion, screen text, and silent
  footage. Use both watch and youtu.be URLs. Do not circumvent source restrictions.
- As an initial target, at least nine of ten accessible videos must complete
  within the bounded job window. Confirm failure paths locally, including quota,
  denial, expiry/restart, and connection failures.
- For a content pass, the summary must be broadly correct, with no material
  confident false statements; at least three checked timestamped observations
  must match the visible evidence when the video is long enough. Note uncertainty
  and sampling limitations. Aim for nine of ten content passes separately.
- If a major hallucination occurs, log it and fix or explicitly limit the
  relevant claim. Rerun the affected sample on a new revision within the free
  allowance before counting it as resolved. Don't confuse a successful retrieval
  with an accuracy pass or publish unvalidated changes to production.
- These are provisional engineering targets, not a promise that every link or
  analysis will work. Document supported duration/format limits from evidence.

## Observations on v1.5.2 (December 29–30, 2026)

| Clip | Transport | Independent content check |
|---|---|---|
| jNQXAC9IVRw | Complete ~35 s, 3.6 fallback | Correct enclosure and speaker details; detailed accuracy score not established. |
| jfmXknX3t_4 | Complete ~6 s, 3.5 primary | NASA Cassiopeia A silent time-lapse; three dates correctly identified, subtle filament motion missed. Not a clean content pass. |
| O0FiqaeaxIs | Complete ~7 s, 3.5 primary | NASA Zoom into Arp 107. Correct beginning constellations, star-field zoom, and final galaxy imagery; incorrectly named the subject Arp 273. Content fail. |

Independent references:
- https://science.nasa.gov/asset/webb/cassiopeia-a-light-echoes-time-lapse/
- https://science.nasa.gov/asset/webb/zoom-into-arp-107/

v1.5.3 tightens evidence and identification instructions and rejects incomplete
or thought-only model responses. Twelve local tests pass. Live accuracy remains
to be checked; prompt changes alone are not proof of resolution.

## v1.5.3 live retest and fourth independent sample

- Arp 107 retest: 6.4s, primary model. No misidentified exact name; correct
  visual intervals checked with official NASA still frames at 0, 4, 10, 20,
  23, 30 and 36 seconds. Estimated end 38s slightly exceeds source 36.97s.
- USGS Polar Bear POV Cams (2016), https://www.youtube.com/watch?v=-lmhapQ0Glk:
  completed in 11.4s, primary model. Actual duration 102.87s. Official
  public-domain source https://www.usgs.gov/media/videos/polar-bear-pov-cams-spring-2016.
  Confirmed 5s walking across broken ice with matching date; another bear at
  51s; walking/ice at 70s and closing credits by 97s. Model described swimming
  at 31s but this is a title card from approximately 25–31s; underwater footage
  is visible at 42s and 45s. Feeding behavior at 10s was not verified in
  that frame. Opening logo not visible at 0–1s. Core content broadly matches,
  but time anchors are approximate and no clean content pass is claimed.

v1.5.4 proposes ranges rather than unsupported exact times and adds safe
click-to-verify original YouTube links for timeline observations on both the
main page and the temporary review. Link generation is not evidence that the
model's descriptions are correct. No player, downloads or additional model
requests are needed. Live validation of the new revision is pending.

## v1.5.4 browser and longer-video validation

- USGS Caldera Demonstration Model, https://www.youtube.com/watch?v=BBGmXsZHInw,
  completed via the live browser interface in about 17 seconds. Ten safe
  source timestamp links rendered. Official public-domain reference:
  https://www.usgs.gov/media/videos/caldera-demonstration-model
  (132.47 s, 316×226). Fourteen independently sampled frames confirmed title,
  presenter, table and flour container, Crater Lake label, bulging flour and
  cracks, collapse and closing credits. Minor title transition ambiguity;
  meaningful content pass.
- USGS Mammoth Hot Springs monthly update, https://www.youtube.com/watch?v=xyI59gYMNjs,
  completed using the primary model on the verified v1.5.4 revision.
  Exact elapsed time was not recorded; the job completed during the initial
  polling sequence. Official public-domain reference:
  https://www.usgs.gov/media/videos/monthly-update-activity-yellowstone-volcano-august-1-2022-mammoth-hot-springs
  (434.63 s, 1280×720). Twenty-two independently sampled frames confirmed
  opening logo and speaker title; speaker beside Cupid Spring, terraces,
  geological graphics, July earthquake map at 2:23, deformation graphs at
  3:40–5:37, Steamboat Geyser at 5:38, temperature chart at 5:43 and final
  alert-level card at 7:07. Model incorrectly described a baseball cap on
  the bareheaded presenter; at 0:45 a hot spring is visible instead of
  diagrams, and at 3:10 the earthquake map remains visible instead of GPS
  graphs. At 6:42 the temperature chart is still transitioning. These
  precision errors mean content is partial, not a clean pass. Transport
  remains successful for this first seven-minute video.

## Repeatable staging probe

Run one explicitly authorized, independently verifiable public-domain or
silent ordinary video at a time. The probe checks the exact staging commit
and configuration before sending any inference request and never resubmits
a job automatically. It records elapsed seconds, model, result, and
candidate anchors (including out-of-duration anchors when a reference
duration is specified). Content always starts ungraded; compare against
independent ground truth before adding a pass. No original media is
downloaded by the probe. Example usage (replace SHA and URL):
```sh
node scripts/validate-youtube.mjs --live '<ordinary-watch-url>' '<staging-commit-sha>' 434.63
```
The `--live` flag is required to avoid accidental inference calls.
`npm test` exercises the probe with mocked requests; no external API calls.

## Seventh independent sample; visual-only input candidate

- NOAA Ocean Exploration, A Ghostly Find: Bigfin Squid,
  https://youtu.be/Z72Sji4sykE, completed in 10.49 seconds using the repeatable
  staging probe, exact revision 3703743d583b2e893e5ab2d3af1556217cf2a78f,
  primary model. Official public-domain reference (credit NOAA Ocean
  Exploration, Windows to the Deep 2021):
  https://oceanexplorer.noaa.gov/multimedia/video-playlist-ex2107-bigfinsquid/
  (93.46s, 640×360). Sixteen independent sampled frames confirmed the
  opening ridge and blue title at 0:04, long trailing filaments and fins
  throughout the water-column sequence, speaker attribution at 0:29,
  curling arms near 1:19, closing blue screen and specific NOAA credits
  at 1:32. Four canonical anchors were generated, none beyond the reference
  duration. Broad visual sequence passes; spoken details were not independently
  checked. Seven distinct videos completed transport; not seven content passes.

- v1.5.5 requests the documented static frames-only content layer at 1 FPS
  on both models. This makes input scope explicit, avoids requesting audio
  from arbitrary links, and disallows invented speech and uncertain small
  visual claims. It intentionally cannot analyze dialogue; display and
  review labeling describe this limitation. No higher FPS or resolution
  change yet, to avoid variable confounding and excess token use. The provider
  supports static sampling and layer selection per its current documentation:
  https://aistudio.google.com/docs/video-understanding#customize-video-processing
  and https://aistudio.google.com/api-reference/interactions-api (beta reference).
  Native YouTube integration and accuracy of this specific configuration still
  require a live test; no unsupported fallback to audio is permitted.
  All 20 mocked/local tests pass. Next: verify v1.5.5 and compare the same
  public-domain squid or previously problematic seven-minute sample; check
  that no spoken evidence is asserted. A new clean result is needed before
  counting the change as validated.

## v1.5.5 live comparison and eighth distinct test

- NOAA squid retest: 16.14s primary, same 93.46s authorized source and
  independently sampled reference frames. Four valid time anchors. Broad
  visual timeline matched and response correctly declined audio/dialogue
  claims. Confirmed live frames-only request mode and updated UI label.
- NASA's silent Uranus new-moon time-lapse,
  https://www.youtube.com/watch?v=pLocqALzX7M, completed in 5.84s on
  v1.5.5 primary. Official reference
  https://science.nasa.gov/asset/webb/uranus-new-moon/ (17.65s, 1920x1080).
  Ten reference frames plus high-resolution checks at 1, 3, 9, 12 and 15s
  confirmed the labeled moon diagram, observing times from 01:05:39 to
  06:54:35 UT, rings, and credits. Three playback links within duration.
  However, the report claimed two highlighted circular targets; the
  reference shows one encircled moon moving around the planet. It also
  added SETI to a credit which only names SwRI. Partial content grade,
  not a clean pass. Eight distinct transport completions, not eight
  content passes.

## Experimental high-detail probe

Google's current [media resolution documentation](https://aistudio.google.com/docs/media-resolution)
states that low and medium use similar video token allocation (70 per sampled
frame) while high uses about 280 per frame, intended for small details and
dense on-screen text. The v1.5.6 staging-only candidate keeps the standard
default and adds an explicit experimental high setting for the async job
endpoint and developer probe. Frame sampling stays at 1 FPS, frames only;
model, prompt and output cap are otherwise unchanged for comparison.
The probe requires an independently known reference duration no greater
than 120 seconds for high mode. This is a developer-side restriction,
not a guarantee of actual video duration. No high-detail option appears
in the user interface yet. 23 local tests pass. Live comparison remains
pending; no extra request was sent during this pass.

```sh
node scripts/validate-youtube.mjs --live '<ordinary-watch-url>' '<staging-commit-sha>' 17.650967 high
```

## Comparative detail experiment and audio-scope defect

- Uranus high detail on v1.5.6: 17.48s primary, same reference as the
  standard v1.5.5 result (5.84s). Removed the explicit two-target claim
  and incorrect SETI credit, but one timeline sentence still used plural
  highlighted objects. Encouraging, not a controlled comparison across
  identical revisions; partial.
- Ninth distinct ordinary link, USGS Kīlauea lava-flow timelapse
  https://www.youtube.com/watch?v=lr_Gqu7HGPM, independently verified
  public-domain reference
  https://www.usgs.gov/media/videos/kilauea-volcano-eruption-lava-flow-timelapse
  (72.12s, 1920x1080). Standard v1.5.6 on exact revision
  2136aa770b203967e60917d05c3b0bf5dfe062c1, primary, 10.67s.
  Six canonical anchors, within reference duration. Correct red flow
  growth, title and dates, historical flows and PGV, but omitted old
  purple outlines, misplaced date label, had minor transition errors
  and incorrectly inferred that audio was absent from frames-only input.
  Partial content, successful transport.
- Same fixture and exact revision, high detail, same actual primary
  model, 11.68s. Twelve valid source links. Correctly distinguished
  purple old-flow outlines and yellow PGV polygon, removed the false
  date-position claim. More specific observations, but several
  transition times are approximately one second early (pre-eruption
  title at 16s vs map transition 17s, May 16 at 18s vs 19s, May 28 at
  20s vs 21s, attribution 60s vs 61s). Still inferred audio absence
  despite frames-only evidence. Partial; higher spatial resolution
  helped map details but did not fix temporal accuracy or audio scope.
  This is one matched pair, not sufficient to change the default.

v1.5.7 explicitly forbids both positive and negative source-audio
claims, provides a fixed scope statement for audio limitations, and
encourages representative approximate ranges instead of guessed rapid
transition boundaries. No changes to resolution, model, output cap or
sampling rate. Added a prompt regression test for both detail modes.
These edits are unvalidated on live inference until a fresh staging
test verifies the same problematic fixture and an unrelated ordinary
clip. A response with unsupported claims remains a content failure.

## v1.5.7 live regression results

- Kīlauea lava-flow map standard retest: 5.81s primary. Correctly
  disclosed audio unknown and described older purple flows, but conflated
  the pre-eruption and May 16 date label across 17–19s. Partial.
- Tenth distinct ordinary video: USGS Coastal Change Hazards Rodanthe
  Tutorial https://www.youtube.com/watch?v=ZvlITDs9PII, 11.61s standard
  primary. Public-domain official reference:
  https://www.usgs.gov/media/videos/coastal-change-hazards-rodanthe-tutorial
  (193.43s, 1280x720). Nine source anchors. Verified 21 sampled frames
  and 15 anchor/transition frames; exact 1852 and 1997 historical
  shoreline labels, share dialog URL at 163–166s, damaged coastline
  intro and return at 174–177s, and closing URL/social handle matched.
  No material visual error identified; audio not assessed. Visual pass.
- USGS polar bear repeat: 11.38s standard primary. Ten canonical anchors.
  Correctly states unknown audio yet again; 31s remains a title card,
  actual bear visible by 33s and underwater 40–49s. Red tissue visible
  at 20s rather than confirmed earlier; one credit misspelled. Partial.
  Ten distinct videos completed transport, not ten visual passes.

## Experimental temporal sampling

v1.5.8 adds an opt-in 2FPS, standard-resolution developer experiment to
the async job and probe only. The UI and legacy synchronous default are
unchanged. See
https://aistudio.google.com/docs/video-understanding#custom-frame-rate
for the documented static FPS argument. 2FPS is restricted to a supplied
reference duration of at most 120 seconds (not independent validation of
the source duration). Combining high detail and 2FPS is rejected. The
probe records requested/returned configuration and flags a mismatch;
the returned metadata is what the app requested, not proof of provider
decoding. Test same fixture and actual model on identical revision,
with only 1FPS vs 2FPS changed. No audio or new paid service.

## 1FPS / 2FPS comparison and anchor semantics

- v1.5.8 exact 2b94cf6adc0d1149fb691f228696076aca00737a,
  polar bear fixture. Initial 1FPS baseline at 4:32 PM ET was
  rejected due to provider overload (both models). No repeated
  submissions during that pass. At 5:02 PM ET 1FPS standard
  succeeded with the primary in 12.45s; eight valid source anchors.
  At 31s the reference still displays the research title card, so
  an analysis item spanning 31–48s (movement/swimming) starts
  at an unsuitable link even though its broad description is right.
  Partial visual result. Audio correctly disclosed unknown.
- Matched 2FPS request at 5:03 PM ET did not return an analysis;
  the primary hit the explicit-capacity fallback path and the
  fallback timed out at 90s (105.47s overall). No resubmission.
  This is a transport failure, not evidence that 2FPS is better
  or worse for content. Standard remains unchanged.
- v1.5.9 addresses the concrete anchor semantics: the timeline's
  first timestamp should be a representative time inside the
  visible event instead of an uncertain start boundary, with
  optional approximate range after the observation. Unsupported
  times are omitted rather than guessed. Regression tests verify
  prompting and that canonical links use the representative time
  instead of the parenthetical range. No arbitrary time shifting,
  no model/FPS/default or frontend change. Live comparison pending.

## v1.5.9 live anchor comparison (Dec 30, 5:30 PM ET)

All three ordinary links completed using the actual primary,
standard 1FPS, frames-only, exact e8c0a99e60c9417afd7f55269439fbcd4dd42dfe.

- Polar bear, 10.44s; seven links. The underwater observation now
  points to 40s (water visible) instead of the earlier incorrect 31s
  title card. However, independently sampled exact frames show 1s
  black, 10s ice rather than feeding, 23s still fading ice rather
  than the research text card, 88s beginning a different text card
  rather than the final credits. Credits are visible around 95s.
  Fifteen exact/nearby frames checked. Partial, not a clean pass.
- Kīlauea map, 5.56s; five links. Opening logo still assigned to
  black 0s, 18s conflates pre-eruption with May 16, 20s is May 16
  not May 28 (21s), and 60s is final map, not credits (61s).
  Broad map interpretation correct; persistent timing errors.
  Partial. No arbitrary offset applied.
- Eleventh distinct ordinary clip: USGS Gas Hydrates Lab
  https://www.youtube.com/watch?v=U46XOoU0DrM; 15.92s;
  404.67s, 1280x720 independent public-domain reference
  https://www.usgs.gov/media/videos/usgs-gas-hydrates-lab.
  Ten valid links, no out-of-duration links. Checked 23 exact/
  nearby frames in addition to initial 30-frame reference review.
  Main visual sequence and many anchors accurate, including
  visible Steve Kirby credit at 131s, world map at 151s,
  laboratory apparatus at 187/211s, magazine covers at 294s,
  microscopy at 334s. But 2s is black, not the USGS logo;
  52s shows a scientist in the lab but not the whole cited detail;
  timeline ends at ~351s and misses final 54s including funding
  slide at 395s and USGS logo at 403s. Partial visual result.
  Audio unknown correctly disclosed on all three runs.

Eleven transport completions across distinct videos; content
reliability gate remains unmet. More representative-anchor prompting
alone did not solve time errors.

## v1.5.10 controlled reasoning experiment

Google's official https://aistudio.google.com/docs/thinking#thinking-levels
lists minimal and low as supported for both of our models. The existing
minimal level is near-off reasoning. Expose opt-in low thinking on
the async endpoint and staging probe only, for standard 1FPS videos
with a supplied reference duration <=120s; this duration is a
caller-provided constraint, not independently verified. No increase in
output budget, no change in prompt, model, resolution, default,
UI or audio policy. Probe now checks returned thinkingLevel along with
other requested configuration. Verify minimal vs low on same staging
revision and same actual model, with all other variables identical.
The 2000-token limit includes thought tokens and may truncate the
experimental result; incomplete status is rejected, never counted as
a success or automatically retried. No improvement claimed before
independent content grading. 34 local tests pass, including rejection
of invalid settings, incomplete responses and local limiter reset.

## v1.5.10 live reasoning comparison (Dec 30, 6 PM ET)

Four planned requests completed on verified
c2daf6b100c6592ad415d085d82c9cb7ede87415, all with actual
gemini-3.5-flash-lite and matching requested standard detail,
1FPS, frames-only, minimal or low thinking. No retry or fallback.
Independently sampled 13 polar bear and 14 map reference frames
at exact claimed anchors and nearby transitions. Strict anchor
grading requires the main described visual evidence to be visible
at the linked time; ambiguous detail counts partial, not a pass.

| Fixture | Thinking | Seconds | Strictly supported anchors |
| --- | --- | ---: | ---: |
| Polar bear | minimal | 6.76 | 2/7 |
| Polar bear | low | 11.26 | 1/6 |
| Kīlauea map | minimal | 16.50 | 2/7 |
| Kīlauea map | low | 10.46 | 2/6 |

Polar minimal: 5s ice and 62s research card supported; 1s black;
15s fur/closeup but no clearly visible red meat or other bears;
23s fading scene rather than card; 40s water but another bear
not identifiable in that sample; 88s fading location card
rather than credits. Low: 77s another bear's face supported,
18s only partly visible red/pink material (20s clearer),
41s underside of water/ice but another bear unconfirmed at
that frame, 88s location text not credits, 1/23s still wrong.
The low summary also assigned a seal identity without clear
visual evidence; do not count this as confirmed.

Map: 8s title and 58s June 25 map supported in both.
0s black; 18s pre-eruption; 20s May 16 not May 28;
60s final map rather than credits. Minimal 49s is June 15
not June 18 (50s). Same transition failures persist.
All four correctly disclosed audio unknown and broad summaries,
but all partial. Eleven distinct transport completions remain;
neither clip met strict accuracy gate. No basis to increase
default thinking level. Latency varied in different directions.

## v1.5.11 evidence-window experiment

Instead of asking the model to estimate absolute playback times
from the entire video repeatedly, experiment with explicitly
bounded source intervals. Google's official
https://aistudio.google.com/docs/video-understanding#clipping-intervals
documents static start_offset/end_offset support for video files;
https://aistudio.google.com/api-reference/interactions-api
lists these fields on VideoContent. Need to establish whether a
YouTube URL actually honors these offsets, not assume it does.

Opt-in async endpoint evidenceWindow {startSeconds,endSeconds}
uses nonnegative whole-second boundaries, 2–15 seconds long,
within caller-supplied reference duration, standard detail, 1FPS,
minimal thinking only. Request remains frames-only, no download.
A separate excerpt-only prompt asks for observable content
without absolute playback timestamps or whole-video claims.
Result explicitly labels sampled-visual-window, returns requested
window metadata, and probe suppresses model-generated timestamp
links. Metadata is not proof of provider clipping. No UI/default
change or audio, and no additional automatic requests.
CLI optional final two arguments:
  node scripts/validate-youtube.mjs --live '<ordinary-url>' '<revision>' 102.84 standard 1 minimal 25 30

Next test deliberately dissimilar near-adjacent intervals on the
same known source and exact revision, using independent frames.
If clipping is ignored or unsupported, stop treating it as an
evidence mechanism. Google also documents an 8-hour daily
YouTube input limit on the free tier; conservatively account for
whole source durations even for clipped requests until confirmed.
Do not fill request quota for its own sake.

39 local tests pass, including range validation, provider payload,
distinct scope metadata, no guessed anchors and configuration
mismatch checks. Live proof pending.

## v1.5.11 live excerpt experiment (Dec 30, 6:30 PM ET)

All four planned requests completed on exact
70eefc976d1c007867b35a4131bbb06c05d0b93d, actual primary
gemini-3.5-flash-lite, matched window metadata, standard 1FPS,
minimal thinking. No model-generated anchors were exposed.
Compared 8 independent polar bear frames and 10 map frames,
including all integer seconds in each requested interval and
the end boundary.

| Source / requested interval | Seconds | Broad excerpt scope | Fine detail |
| --- | ---: | --- | --- |
| Polar bear 19–22s | 5.78 | Feeding close-up, correct | Partial |
| Polar bear 26–29s | 10.92 | Static explanatory title, correct | Pass |
| Kīlauea map 10–14s | 5.65 | Static title, correct | Pass |
| Kīlauea map 22–26s | 5.52 | Dated lava maps, correct | Partial |

The two different windows per video returned markedly different
scene descriptions, not a whole-video summary. The polar title
wording and map title wording match the official visual source.
This is positive live evidence the API honors requested windows
at a broad scene level. It is NOT proof of frame-exact timing.
Polar feeding model described three frames 19/20/21; claimed
first frame's overlay time 12:38:11 is visible at reference 20,
not 19 (12:38:10 at 19). Tissue visible at 19–22.
Map model described May 30 in first two frames and May 31
in last two. Reference 22 displays May 28, 23/24 May 30,
25/26 May 31; suggests potential offset inside the sample,
not a demonstrated universal correction. Older flow outlines
were incorrectly called orange rather than purple.
All four omitted the audio scope statement despite prompting;
none claimed to hear audio. Two returned playback timestamps
despite request not to do so; probe correctly suppressed anchors.

Four scope matches, two clean detailed visual descriptions;
not four whole-video content passes. This is a plausible way to
check a particular moment without guessing its timing, but
does not yet qualify as independent claim verification.

## v1.5.12 structured model assessment experiment

Expose an optional bounded evidenceClaim (1–500 characters) for
developer testing only. It is treated as a proposition to assess,
not as an instruction. Request structured JSON with a
supported/contradicted/inconclusive model assessment, visible
observations, and limitations. Require clear positive evidence
for supported; incompatible visual content for contradicted;
uncertain or unavailable details remain inconclusive.
Official https://aistudio.google.com/docs/structured-output
documents response_format text/application/json schema.
Model output is parsed and validated server-side; invalid or
truncated responses fail without duplicate inference; structured
syntax does not make the claim true. Probe keeps content ungraded,
checks claim and window metadata and never generates time links.
Always prepend server-authored requested interval and unverified
scope, append exact unknown-audio disclosure for bounded output
even if model omitted it. Default whole-video path and UI
remain unchanged. No automatic extra provider calls.

CLI final optional quoted claim:
  node scripts/validate-youtube.mjs --live '<ordinary-url>' '<revision>' 102.84 standard 1 minimal 26 29 'A static white-on-black explanatory title card is visible.'

Validate true/false and uncertain claims against two or more
authorized independently known clips; no leading expected
verdict in the prompt. False positive is more consequential
than a genuine inconclusive. 45 local tests pass, live test pending.

## v1.5.12 live assessment experiment (Dec 30, 7 PM ET)

Exact 99e1463f31e90772e573ba75f9c3d09c06be33a5, four
successful structured responses with matched config, actual
primary, standard 1FPS and minimal thinking. All correctly
limited to requested visual scope, deterministic unknown-audio
disclosure and no generated anchors.

| Claim / reference window | Expected | Returned | Seconds |
| --- | --- | --- | ---: |
| Polar bear 26–29s static explanatory card | supported | supported | 11.32 |
| Same window depicts underwater swimming | contradicted | inconclusive | 5.82 |
| Kīlauea 22–26s old flows are orange | contradicted | contradicted | 5.94 |
| Gas Hydrates Lab 393–398s narration states funding | inconclusive | inconclusive | 5.57 |

First observation correctly identified title and camera study.
Second recognized only text card and no bear or underwater
scene, but conservatively returned inconclusive rather than
contradicted. Third identified purple old-flow legend, red
dated fields: correct, reversing earlier false orange claim.
Fourth correctly separated visible funding and credits text
from unavailable narration. Independently checked frames
393–403 (funding 393–395; production/camera/music CREDIT TEXT
396–398, scientists 399–401, USGS logo 402–403). No audio
fetched or inferred. Three exact expected verdicts of four,
four useful and grounded descriptions; no false support.
Useful preliminary evidence, not general verification or
the ordinary full-video reliability gate. Keep labels honest.

## v1.5.13 optional section review UI

Staging-only collapsed "Check a specific YouTube moment
(experimental)" form on the existing link workspace. Enter
a public ordinary YouTube URL, start/end and displayed
video length (seconds, MM:SS, or H:MM:SS), and optional
claim. Client validates interval and canonicalizes source.
Clicking explicitly submits a single async job; existing
bounded polling is shared with the full-video path. No auto
calls, no retry on uncertain submit, no account or download.
Result checks returned canonical source, settings, window
and requested claim before display; user-supplied start
is the only new playable source link, not generated timestamps.
Output remains a model interpretation with explicit limitations,
not an independent confirmation. All display uses textContent.

48 offline tests pass, including parser, interval and exact
source link tests plus API markup checks. App syntax checks.
Actual staging browser workflow and mobile layout remain to
verify. Existing full-video default and production unchanged.

## v1.5.13 browser checks (Dec 30, 7:30 PM ET)

Exact staging 525e0dad5e33d67847683a5383282c25590796fb.
The collapsed section form appeared in the real browser.
Entered map URL lr_Gqu7HGPM, requested 10–40s with video
length 1:13: correctly rejected with "Choose a 2–15 second
section within the video length." No result appeared and
button remained enabled; source code confirms validation
before submission. Corrected to 10–14s and submitted once;
both buttons disabled while pending, then result appeared
with supported model assessment, accurate title text and
clear requested-window and unknown-audio labels. Source and
claim rendered correctly and link exactly
https://www.youtube.com/watch?v=lr_Gqu7HGPM&t=10s. Both
buttons reenabled. Independently matched previously verified
title frames. Browser elapsed roughly 4s after click; model
identity not measured in the rendered UI. No physical Fold 4
or narrow viewport emulation available in this browser.

Regression: changed URL to NOAA squid Z72Sji4sykE and clicked
ordinary Load / analyze once. Previous section result cleared,
whole-video result appeared in ~13.7s, nine canonical links
and correct visual-only disclosure. Broad squid description
correct. Checked 15 independently sampled official frames
including all linked times from
https://oceanexplorer.noaa.gov/wp-content/uploads/2021/11/dive10-bigfin-squid-640x360-1.mp4.
0s black not ridge, 2s title correct, 7s still ridge/partial
filaments not full creature, 17/34/53 visible squid broadly
correct, 74 turning correct, 81s URL not yet visible (84s),
87s dark transition not final card (90s). Partial timestamp
accuracy; UI regression passes, not a clean content pass.
Both browser workflows worked. No new distinct whole-video
transport completion. Primary production unchanged.

## v1.5.14 multi-segment experiment

Rather than have the model invent a timestamp for each
scene or make separate requests for every excerpt, test
several explicitly named bounded visual inputs in one
request. Official Google video documentation
https://aistudio.google.com/docs/video-understanding#youtube
states Gemini 2.5 and later support up to ten video inputs
per request; VideoContent describes optional name and static
start/end offsets at https://aistudio.google.com/api-reference/interactions-api.
Whether a repeated YouTube URL with disjoint offsets produces
separate labeled visual inputs must be independently tested.

Opt-in developer-only evidenceWindows: 2–4 ordered,
nonoverlapping 2–15s whole-second intervals within a supplied
positive reference duration <=120s. Standard 1FPS minimal
only, cannot combine claim or single-window options. Each
input named segment-1, segment-2 etc with its own offset,
frames-only. Structured response must contain one observation
and limitation per ID exactly once; malformed, missing or
duplicate records reject rather than invent results. Server
maps source ranges itself, not the model; output explicitly
states gaps not analyzed and timing not independently verified.
Probe verifies metadata and results, keeps content ungraded,
does not emit timestamp anchors. No UI/default change or
automatic extra calls.

CLI example:
  node scripts/validate-youtube.mjs --live '<ordinary-url>' '<revision>' 72.12 standard 1 minimal --segments '[{"startSeconds":10,"endSeconds":14},{"startSeconds":22,"endSeconds":26},{"startSeconds":63,"endSeconds":66}]'

Conservatively account for complete reference duration times
the number of video inputs, including any fallback.
53 offline tests pass. Live provider support and distinct
scene attribution still pending; not a general accuracy claim.

## v1.5.14 manual live test and v1.5.15 compatibility fix

Dec 30, 7:35 PM ET: Vince requested immediate validation rather
than waiting for the next scheduled pass. Verified exact staging
0ab39437bc7717be907e84a3850fc69f3146fdd6. Multi-segment
Kīlauea (10–14, 22–26, 63–66) failed after 5.60s with explicit
provider invalid-input error: "display_name cannot be set when
media_processing is STATIC." The API documents VideoContent
name, but this combination rejects it; no analysis/quality result.
No repeat of the rejected request. v1.5.15 removes VideoContent
name entirely, retains ordered adjacent text labels and structured
segment IDs. Mock checks verify neither name nor display_name is
sent, only labeled text before each bounded visual input. No
other processing, UI/default or model change. 53 tests pass.
Retest only after deployment of the corrected revision; if the
provider rejects multiple URL inputs, document limitation rather
than keep changing unrelated parameters.

## v1.5.15 corrected live tests (Dec 30, 7:37–7:39 PM ET)

Verified exact 88e9306ecd152055e072d34040c4c444d9caf685.
Three successful multi-segment requests (all actual primary,
standard detail, 1FPS, minimal, metadata matched and no
generated timestamp links). No provider retries or fallback.

| Source | Requested intervals | Seconds | Broad scope |
| --- | --- | ---: | --- |
| Kīlauea map | 10–14,22–26,63–66 | 5.45 | 3/3 matched |
| Polar bear | 19–22,26–29,40–47,95–99 | 5.38 | 4/4 matched |
| Uranus new moon | 0–6,6–12,12–17 | 5.32 | 3/3 matched |

Map compared to 14 official frames: correct intro title, May
30 and 31 maps, GIS shapefile attribution/URL. Omitted May
28 visible at reference 22s; "only two map frames" was not
independently established. Partial fine detail.

Polar compared to 21 independent integer-second reference
frames including end boundaries: red meat near bear's mouth
and ice (19–22), explanatory text card (26–29), underwater
POV/ice near surface (40–47) and closing acknowledgments
(95–99). Correct scope and no unsupported precise credit
names, prey identity or second bear. Broad visual segment pass;
not whole coverage or frame-by-frame proof.

Uranus: compared 18 integer-second frames 0–17 of official
17.65s silent reference (https://science.nasa.gov/asset/webb/uranus-new-moon/).
0–6 observation title/date/new moon S/2025 U1 and labels,
6–12 ring/moon positions changing with UT timestamps,
12–17 transition to correct NASA/ESA/CSA/STScI credits.
No recurring false two-encircled-object or erroneous SETI
claim; omitted single circled moon's actual movement but
otherwise no material false detail found. Broad scene pass.
Final fractional 0.65s not requested; no claim of full
coverage. These are three tested video sources and ten broad
matching requested scenes, not ten whole-video content passes.

## v1.5.16 deterministic segment coverage and planner

New pure planSegmentWindows(referenceDurationSeconds) for
known duration 4–120s: for integer part <=60s uses 2–4
balanced contiguous bounded windows; >60s uses four 15s
windows spanning start to end, explicitly leaving gaps.
Fractional tail preserved as an unrequested gap. Server
calculates actual requested interval union (nonoverlapping),
duration and conservative one-decimal requested percentage,
explicit gap list. Neither percentage nor metadata proves
provider decoded each frame. CLI probe verifies coverage
metadata matches requested windows; no automatic links;
scope always "not a whole-video analysis." No UI/default
or inference behavior changes. Optional CLI --planned-segments
instead of --segments JSON, still explicit --live required.

55 offline tests pass, exhaustive integer durations 4–120,
fractional endpoint gap and invalid input, API and probe
coverage matching. Actual live planned-section test pending.

## v1.5.17 visual timeline interface

Vince asked to see visual results, not just test counts.
Added collapsed experimental planned-section timeline to the
existing staging link workspace. User supplies ordinary
YouTube URL and displayed length (4s–2m). One explicit job
per analysis. Deterministic plan, chart and requested/omitted
intervals, source links at user-requested starts, and readable
model observation/limitation cards. UI checks returned source,
window IDs, coverage and evidence records before rendering.
No direct frame images returned by provider; UI labels scope
and audio limitation, links to original. No production change.

"Show a completed test example" displays the actual previously
recorded 5.38s v1.5.15 polar bear result (source windows 19–22,
26–29,40–47,95–99; requested 17 / 102.84 seconds). Clearly
labeled recorded example, no new API request. Independently
checked source frame comparison separately delivered as a PNG
to user, not represented as provider frame export.

57 offline tests pass, app syntax clean. Actual browser
example and live planned-review path still need verification.

## v1.5.18 browser asset compatibility fix

Confirmed exact v1.5.17 staging, but the already-used cloud
browser initially rendered prior HTML; reload showed new
timeline form with inactive example button even though direct
staging app.js and helper both contained the new code. Existing
service worker cached unversioned HTML/JS/CSS under an old
release; server sent JS/CSS max-age=3600. This risks mixed
versions on existing users' devices. v1.5.18 versions HTML
script/CSS references, app's helper module import and precache
URLs with matching revision; online navigation uses network-first
with offline shell fallback, exact version cache keys only, worker
updates bypass HTTP cache, JS/CSS/HTML use no-cache revalidation.
Old cached version can require refresh once to acquire new
worker; live browser validation pending. 57 local tests pass
including versioned assets and cache-control headers; no live
model calls used on this UI-only pass.

## v1.5.18 live browser/cache validation and new sample (Dec 30, 8 PM ET)

At 7:46 PM verified updated v1.5.18 staging
b45322a2a9147f3b38b15b74f01404b90b6c9757: after two
refreshes on an old cached browser, HTML referenced
/app.js?v=1.5.18. Recorded example displayed 17/102.84s
requested (16.5%), 5 gap intervals including fractional
tail, five bars including background, four cards, exact
source links 19/26/40/95s, explicit 5.38s recorded example
and no new API call label. User received direct staging link
and separate four-frame actual public-domain reference image.

8 PM live planned review on fresh background browser tab:
ordinary NOAA squid Z72Sji4sykE, displayed length 1:33
(official duration 93.46s). Single click, ~8.36s browser
elapsed, buttons disabled while pending then reenabled.
60/93s requested (64.5% of entered length), windows
0–15,26–41,52–67,78–93, gaps 15–26,41–52,67–78,
four cards, five chart bars, exact original source links,
explicit audio unknown, model/timing limits. Actual stage
browser workflow passed; provider model not shown by UI.
Independently sampled 24 frames from official
https://oceanexplorer.noaa.gov/wp-content/uploads/2021/11/dive10-bigfin-squid-640x360-1.mp4.
All four broad scenes correct (ridge then squid, mid-water
squid with fins/filaments, later squid, retreat and NOAA
credits). Specific physical upward direction cannot be
established from moving camera alone; omitted intro title
and credit detail. No material broad scene error, scope
pass but fine-detail partial. Actual 0.46s tail is outside
the viewer-entered integer length; not claimed as requested.
User notified with actual browser result preview.

Twelfth distinct ordinary public YouTube clip: NASA Video,
Hubble Time-Lapse of Fading Supernova in NGC 2525,
https://www.youtube.com/watch?v=SHreSTkLR7E.
Official downloadable unannotated source
https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/
https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2020/10/STScI-01EVS1ECHP2BTC1EMVJQ12QXHE.mp4
(12.178833s, 1280x720, video-only reference). Credit NASA,
ESA and A. Riess (STScI/JHU), SH0ES team, M. Zamani.
Compared 13 exact integer-second frames: bright diffraction
spikes at 0, fainter at 1–3, black 4, repeat brighter at 5
then faded 6–7, black 8, repeat at 9 then faint 10–11 and
fade to black 12. Default full analysis 11.69s actual
primary: recognized repeating brightness change, but
unsupported foreground identity and "sudden cuts" mechanism;
0/2 anchors good, 4 is black not bright. Partial, not clean.
Same revision planned segments 11.21s actual primary, 0–4,
4–8,8–12 requested 12/12.178833 (98.5%), correct three broad
states and repeated fading, no invented exact links or
foreground identity. Did not report black transition frames
and asserted minor exposure shifts without evidence in
last segment. Partial fine detail, not a full content pass.
Twelve distinct whole-video transport completions, content
gate remains unmet. No capacity/timeout or fallback on
the three requests in this pass.

## v1.5.19 evidence-limited motion and transition language

Refine full-video and segment prompts specifically against
two repeated failure modes: physical direction inferred
from camera-relative motion, and cut/fade/exposure mechanism
inferred from sparse samples. Ask for significant visible
first-to-last changes and black/title/credit frames if
visible, apparent position relative to image, uncertainty
about unsampled transitions, no unsupported exposure/cut
or absolute physical motion claims. No change to schema,
models, FPS, resolution, limits, endpoints, UI workflows
or automatic requests. Versioned assets bump consistently.
57 tests pass, live retest pending.

## Dec 30, 8:23–8:30 PM ET: priority clarification

Vince clarified that timestamps are navigation conveniences,
not a requirement. Faithful visual frame identification is
for eventual AI-generated/manipulated video detection.
Maintain ordinary-YouTube transport and independent visual
content reliability requirements; exact anchors alone are
no longer the completion gate. Sampled frames are not
frame-by-frame analysis. Future permitted frame-derived
playable mirror/export is separate from the current provider
descriptions: Gemini does not return raw source frame bytes.
No bypass, unauthorized copying, account requirements,
protected music fetch or invented missing frames.

Same-source v1.5.19 planned supernova retest (6.78s,
actual primary, matching config): two segments correctly
describe diminishing apparent brightness with uncertain
mechanism/timing; third says maintained dim appearance, misses
repeat bright-to-faint transition. No unsupported exposure,
foreground or abrupt-cut assertion. Reference 8s black, 9s
bright, 10/11 faint. Partial; no reason to chase exact links.
Twelve distinct transport completions remain.

## v1.5.20 visual authenticity review prototype

Research basis:
- NIST AI 100-4, https://www.nist.gov/publications/reducing-risks-posed-synthetic-content-overview-technical-approaches-digital-content
  distinguishes provenance/marking, detection, evaluation
  and audit. A passive visible artifact is not proof of AI.
- C2PA explainer https://spec.c2pa.org/specifications/specifications/2.4/explainer/Explainer.html
  explains content provenance, validation and trust. Valid
  credentials describe origin/history, not truth; absence
  alone is not evidence of fabrication.
- DeMamba / GenVideo https://arxiv.org/abs/2405.19707 evaluates
  cross-generator and degraded video to test generalization
  and temporal/spatial inconsistencies.
- GenVidBench https://arxiv.org/abs/2501.11340 stresses
  cross-generator/source variation; LVLM diagnostic
  GenVideoLens https://arxiv.org/abs/2603.18625 assesses
  fine-grained authenticity dimensions. Recent RPG benchmark
  https://arxiv.org/abs/2611.14941 (preprint) highlights
  detector degradation with repost compression and camera
  artifacts; do not import its metrics as our own.
- Candidate licensed generated-data benchmark
  https://huggingface.co/datasets/AIGVDBench/AIGVDBench
  dataset card lists CC BY 4.0 and known generation models.
  Verify per-asset access/license/audio limitations and
  ground truth before materializing a small sample. No
  dataset download or positive inference performed yet.
  A test corpus must include known camera capture, conventional
  edits/CGI/scientific visualization, degraded copies, verified
  AI-generated and partially AI-edited clips; diverse subjects
  and held-out generators. Report false positives, sensitivity,
  specificity, inconclusive rate and coverage by class;
  no accuracy claim on a few curated examples.

Opt-in developer-only authenticityReview boolean through
async API and probe (--authenticity). Standard/minimal, 1FPS
up to caller reference 120s; 2FPS to 30s. Frames only,
no claim/window/segment combinations. Prompt distinguishes
specific visible temporal, geometry, motion, texture/lighting,
compression/editing cues from possible explanations; no
binary "real/fake" or confidence percent. Output structured
JSON assessment possible_visual_anomaly, no_strong_visual_cues,
or inconclusive. Validate enum, bounded descriptions and
cue categories/alternatives; possible anomaly requires at
least one concrete cue record. Strict scope labels generated
server-side; provenance not checked, original frames/gaps
not verified, sound unknown, no provider retries for invalid
assessment. Probe content remains ungraded and no links
generated. No default/UI change; experimental qualitative
triage is not a validated AI generation classifier.

CLI:
node scripts/validate-youtube.mjs --live '<ordinary public URL>' '<revision>' 12.18 standard 1 minimal --authenticity

61 offline tests passed including provider structured payload,
rejecting fabricated verdict schema/invalid settings, API
routing and probe matching. Live negative/control tests first:
known USGS field-camera polar bear, NOAA squid, NASA Hubble
edited timelapse/scientific visualization and short 1FPS vs
2FPS if provider supports it. Do not count no-strong-cues as
proof of authenticity; inconclusive is a legitimate outcome.

## v1.5.20 first live visual-authenticity controls (Dec 30, 8:33 PM)

Verified stage 17be3e964aee9e3967ec79e1526912e79ff9ebc0;
four requests, actual primary, config matched, no model
fallback or retries. All output explicitly marked sampled
visual review, unknown provenance/audio and no real/fake
verdict; no generated timestamp links.

| Known source / requested FPS | Seconds | Proposed assessment |
| --- | ---: | --- |
| NASA Hubble fading supernova, 1FPS | 5.05 | possible visual anomaly |
| Same edited time-lapse, 2FPS | 4.85 | possible visual anomaly |
| USGS polar bear genuine camera, 1FPS | 6.17 | no strong visual cues |
| NOAA squid genuine camera, 1FPS | 10.48 | no strong visual cues |

Two genuine camera clips produced sensible ordinary-edit
and camera context, with one unverified assertion about
varying frame rates and an approximate overlay time; no
strong-cue result is not proof of origin. The conventional
edited scientific time-lapse was flagged in both sampling
modes based entirely on repeating brightness/cuts. The
actual NASA reference has visible repeating fades and black
resets, so ordinary editing is plausible and the model's
positive anomaly designation is overly sensitive. 2FPS
transport now proven on this short fixture, but not actual
every-frame processing or superiority; no AI-positive
performance assessed. This is precisely why labels cannot
be called a detector yet.

Official YouTube API developer policies (section III.E.1)
https://developers.google.com/youtube/terms/developer-policies
distinguish embedded viewing from storing or offline
playback copies without prior written approval. Official
IFrame API https://developers.google.com/youtube/iframe_api_reference
can control permitted embedded playback, not extract raw
source frames. Frame-derived video is still a copy, not an
authorization workaround; eventual own player/export from
authorized camera/library/direct media, public embedded
links where permitted, no account or access circumvention.
User clarified account-free view, especially Facebook,
as part of roadmap; analysis/detection development proceeds.

## v1.5.21 conservative cue guard and bounded authenticity review

Explicit cue disposition: ordinary_explanation_plausible,
ambiguous, unexplained_visually, and distinguishingEvidence
(a specific visible observation that materially weakens
ordinary alternative). Server keeps proposed modelAssessment
separate from screened assessment. If model proposes
possible_visual_anomaly without a non-editing unexplained
cue with distinguishing observation, downgrade to
inconclusive; if it proposes no_strong_visual_cues with
unresolved cue, downgrade to inconclusive. Still model
interpretation; structural guard is not independent
forensic validation. No deliberate fake positives.

Allow 1FPS bounded 2–15s visual-authenticity window for
reference lengths up to 300s, no evidenceClaim or combined
multi-segment input; whole review existing limits remain.
CLI --authenticity-window <start> <end>. This supports
focused positive controls inside disclosed longer public
compilations without processing whole video, though reserve
whole source duration conservatively. Candidate:
verified Google DeepMind Veo demo https://www.youtube.com/watch?v=KIRh5ZnWZ5o,
publisher explicitly identifies all clips generated directly
with Veo. Public visual link-only analysis; do not download
original or audio; choose an interior excerpt based on
published timecodes (e.g. 6–13 bird, 1:24–1:31 leopard).
Verify displayed duration first, don't prompt model with
ground-truth label. Positive origin label is creator
disclosure, not frame-level annotation. No general accuracy
claim from one example. 63 tests pass. Live retest pending.

## v1.5.21 live corrected review (8:36–8:37 PM)

Exact staging 73e0cb7ea8e7a81770cb13a6f575f180a61f638e.
NASA supernova 1FPS actual primary, 4.95s: now proposed
and screened no_strong_visual_cues; identified periodic
brightness changes with plausible ordinary time-lapse/edit
explanation and no distinguishing evidence. Corrected
over-sensitive flag on this human-edited negative control;
exposure-level wording still not visually established.

First disclosed AI-generated positive control, Google
DeepMind Veo demo KIRh5ZnWZ5o, publisher description explicitly
states generated clips and identifies "Leopard in the snow"
at 1:24, next clip 1:31. Requested 85–90s (interior), 180s
conservative caller reference reservation, exact whole
duration not independently verified. No original video,
frame images or audio downloaded. Visual provider used
explicit capacity fallback gemini-3.6-flash (20.08s),
matching requested window metadata. No_strong_visual_cues,
described consistent spot/limb geometry and lighting, obvious
high-quality dynamic rendering as alternative; original
generated origin undisclosed to model. This is a missed
positive for visual anomaly screening, not proof of real
footage; no independent frame-by-frame visual verification
of those detailed claims, creator origin label independently
known. Stop additional requests this pass after fallback
capacity trouble. User told about missed positive and
need stronger signal than model appearance alone.

## v1.5.22 benchmark harness and conservative scope wording

New offline scripts/score-authenticity.mjs for explicit
labeled records: fixture ID, ground truth category
(camera_original/conventional_edit_or_cgi/ai_generated/
ai_manipulated), independent label basis, exact revision,
actual model, FPS, whole/window mode, transport and screened
assessment. Group different configurations, reject repeat
fixture within group, count missed positives, false flags,
inconclusive and unavailable, report denominator all labels;
flag precision and class rates undefined/null when no data.
These are screening metrics, never forensic accuracy or
proof of authenticity. Future implementation should collect
a small licensed balanced corpus and hold out generators and
compression levels. Source provenance/verified C2PA or
supported generator-detection signals separate from visual
model cues; do not infer provenance from model interpretation.
Removed duplicate audio disclaimer for bounded authenticity
mode and strengthened instruction not to invent exact sample
counts or imply all-frame continuity. 66 offline tests pass.
No extra API calls this pass; actual current demo remains
unavailable to users until independently evaluated.

### Dec 30 2026, 8:52–9 PM ET — repeated positive miss, a separate direct-frame experiment
- v1.5.22 c5305eafd64964d58f2de3871f52db698e8a41db verified in staging, production main 79d4702993549fbc41df290c314ab2ebec50440d unchanged; all 66 regression tests passed. 162 exhaustive single-cue guard combinations (assessment × cue class × disposition × blank/whitespace/nonempty distinguishing evidence) passed, and five previous records replayed into separate actual-model/revision/scope groups correctly. These are offline tests, not new detection successes.
- Manual live retest on exact v1.5.22, primary Gemini 3.5 Flash-Lite, Veo disclosed generated leopard same 85–90 s window, 5.37 s, matched configuration: **no strong visual cues**. It missed the exact positive already missed by fallback in a previous revision. Not two independent examples. Genuine polar bear 40–45 s transport failed after capacity fallback, 10.42 s; no verdict. Stop further live attempts that pass.
- To avoid pretending a link-based model interprets every source frame, implement optional supplied-frame authenticity review at existing POST /api/analyze-frames (authenticityReview:true). 4–16 ordered canonical base64 JPEG samples, strictly increasing finite caller offsets, <=15 s span, <=500000 encoded chars each, max 12 MiB request. Same primary model as live YouTube, minimal reasoning, structured response, no URL/label/caption or audio supplied, no fallback/retry, no binary origin verdict, sample count and caller offsets explicit. Normal frame analysis unchanged. Caller offsets aren't independent provenance/sample alignment proof. No UI/default switch. Separate from proprietary uploaded-video provenance checks; no link-only claim. 70 local tests pass.
- Metadata-only download of [Frontier October 2026 benchmark](https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10) verified 201 distinct original video records (101 generated, 100 real); actual fixed IDs selected, not picked based on inference results. Generated originals v3c3f0ab2a4c9 Hunyuan 1.5 (5.041667s, 768x512, 24 fps) and v0cdff3403e5e Hailuo 02 (5.875s, 1150x768, 24 fps), WasItAIGenerated CC BY 4.0, both video-only verified with ffprobe; dataset creator's disclosures are labeling basis. Credits: WasItAIGenerated, CC BY 4.0, resized JPEG stills from benchmark. Hunyuan video and Hailuo visual-video generation documentation: https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5 and https://github.com/minimax-official/MiniMax. Real controls selected from dataset with independent source attribution: vde320d3675f1 [Orebić drone footage](https://commons.wikimedia.org/wiki/File:Orebi%C4%87_0098_D.webm), own work by Quahadi, CC0; and vd39cda96f08e [Thomas Bresson clouds time-lapse](https://commons.wikimedia.org/wiki/File:Thomas_Bresson_-_nuages2_(footage).webm), CC BY 4.0, human conventional edit rather than unedited camera negative. Sampled stills only; keep labels separate from inference and verify video-only streams. Original and messenger variants must be paired strata; not independent clips.
- A separate specialist candidate, [GPTTrace v8](https://huggingface.co/nakas/gpttrace-video-v8), has model-specific limitations (630MB per-frame graph, 1.3GB full temporal graph, weak face swaps per author), not integrated; license CC BY-SA 4.0, fixed served threshold 2.0797, never tune to smoke set. [Google SynthID Detector](https://blog.google/innovation-and-ai/technology/ai/new-updates-to-synthid-detector/) can verify supported watermarks and C2PA on eligible uploaded media; Verify AI API supports images currently, not link-provided video bytes. Separate provenance and perceptual screen.

### Dec 30 2026, 9:00–9:16 PM ET — direct frames and specialist smoke test
- v1.5.23 b4b942a449580b54e50a1bc3ee30bd6f3699f45a exact staging health, main still 79d4702993549fbc41df290c314ab2ebec50440d. Four original and paired messenger versions confirmed video-only with ffprobe. All selected IDs, original/variant hashes, source links and label basis in [benchmark result record](benchmarks/2026-12-30-frontier-smoke.json). No videos/weights are bundled. For supplied JPEGs, FFmpeg selected 16 nominal offsets 0.5–4.25 s every 0.25 s, width 640, same configuration; offsets are caller-supplied, not source-verified. Model sees images only, no label or URI. Manual early additional pass at 9:15 was explicitly requested by Vince; 9:30 schedule remains enabled at his request.
- 9:04 original Hunyuan direct frame actual primary, 6.66 s, no strong cues (missed positive). Drone control 503 provider high demand 5.01 s, no fallback; stopped that pass. 9:15 Hailuo 8.11 s actual primary no strong cues (missed second independent positive); 9:16 Bresson time-lapse 12.84 s and drone 5.70 s, actual primary, no strong cues (appropriate limited negatives). All four successful assessments identical no-cues at fixed method; one earlier unavailable control separately recorded. This does not establish Gemini origin detection. Five image-only calls (4 completed, 1 unavailable); no YouTube-duration quota used.
- Local research comparison: GPTTrace v8 per-frame ONNX revision 871aa986c6df888d35b6e7747d3d6b5eeac65226, CC BY-SA 4.0, SHA256 ef347d40d026370900653ab707e1dd66087af5686593eecb0b19a6b1c5d90819 (633574709 bytes), official self-check exactly -3.5531437397003174. ONNX Runtime CPU 1.32.0, 4 threads, fixed served threshold 2.0797, balanced -0.0452. 16 publisher-contract samples (eight native center frames and eight fixed 4 FPS center frames, 448 short-side resize and center crop). Median per-frame logits, not probabilities. Four independent original clips: Hunyuan +6.5801 flagged, Hailuo +6.5423 flagged, drone −3.8030 no flag, Bresson −2.7729 no flag. ~79–81s per clip CPU. Paired messenger version: Hunyuan +6.3867 flagged, Hailuo +5.6780 flagged, drone −3.5019 no flag, Bresson −1.1986 no flag. ~77–79s per clip. No threshold tuning; no class disagreement on this tiny paired set at either threshold; originals and copies share identities, **not eight independent tests**. Training-source overlap not established, no general accuracy/reliability claim and no AI-manipulated positive or face-swap coverage. User received visual report and actual outcomes. [Reproducible local tool](../scripts/benchmark-gpttrace.py) requires externally acquired, pinned verified model/config and authorized local video paths; no remote network access, no automatic downloads, no model weights committed or production integration. Actual paired run through this script passed published probe.
- Deployment bottleneck: current Render free instance 512 MB RAM and 0.1 CPU per https://render.com/docs/compute-plans; 634 MB graph plus runtime and observed memory/CPU exceed fit, Fold 4 download/compute is also unsuitable by default. Need a smaller practical detector and a genuinely authorized frame path for link-only analyses, not merely deploy a large local experiment. VTC project https://github.com/shangwei5/VTC pinned e4d1a3262f77f25f2dba958a6c06b736f467cbf3 offers small ~4 MB trained temporal model but code AND weights CC BY-NC 4.0; research only, do not integrate into a commercial-capable product absent licensing. TSC-Net https://shangwei5.github.io/TSC-Net/ commercial restrictions, weights unavailable. Smaller image-specific detector candidates are not automatically video/temporal models; validate independently and separate labels/thresholds. Preserve the ordinary URL visual analysis first and no raw frame access on arbitrary YouTube links.

### Dec 30 2026, 9:24 PM ET — lightweight VTC research comparison
Vince explicitly requested a test of [Visual Token Cycle](https://arxiv.org/abs/2612.05826). Official [repository](https://github.com/shangwei5/VTC) pinned e4d1a3262f77f25f2dba958a6c06b736f467cbf3, checkpoint SHA256 7ac22ae0a6ccb80783984bb2ae06c86750ad3b09d7a26ad0b2d09fc6b5867e6f, 1,007,129 parameters, about 4 MB weights; code and checkpoint both CC BY-NC 4.0. This separate noncommercial comparative research run does not integrate or redistribute the model/code. Same four original and four paired messenger files, hashes all matched saved record. Tested published fixed 0.5 threshold without tuning. Native timestamps from FFprobe, FFmpeg scene 0.35 at width 160 detected one eligible shot in each, eight uniform distinct native frames per shot using author's sampling; JPEG/OpenCV BGR, first-frame border crop, 224×224, ImageNet normalization. PyTorch 2.8.0+cpu, weights_only=True, pretrained=False, four threads. Not exact paper dataset or a general benchmark reproduction.

All 8 files FLAGGED:
- Hunyuan orig/messenger raw logit +10.488/+8.852 (true flags);
- Hailuo +11.505/+9.832 (true flags);
- Quahadi genuine drone +5.032/+2.422 (false flags);
- Bresson conventional time-lapse +6.097/+2.991 (false flags).
Original end-to-end 1.23–7.55s per clip; paired 0.50–0.91s; inference only ~22–124ms. This is materially faster locally but failed both negative controls on the fixed threshold, including paired copies. Do not tune threshold on this four-clip set or infer broad model performance. GPTTrace remains lead on these exact records. Full per-file raw results, timing, hashes and sample indices added to the saved benchmark JSON. No new Gemini calls or production changes. User informed. 9:30 scheduled pass remains.

### Dec 30 2026, 9:26–9:42 PM ET — 20-source matched-frame head-to-head
Vince requested twenty tests against both detectors using identical inputs. Separately retain the usual 9:30 live API schedule. Preselected ten generated and ten non-AI independent original clips from the October 2026 Frontier corpus before inference; six audio-bearing candidates excluded without processing and replaced with licensed silent originals before any inference. Final generated 3 Hunyuan 1.5, 3 Hailuo 02, 2 PixVerse v6, 2 Luma Ray 3.2; negatives 8 camera-original, 2 conventionally edited/time-lapse scientific. 4 prior smoke sources + 16 new; shuffled seed 20261230; all twenty video-only ffprobe verified. Selected one eligible shot and eight distinct uniform native-timestamp JPEGs; identical JPEG hashes for both models, verified source SHA and recorded indices. Model-specific preprocessing (VTC author's BGR, border crop 224/ImageNet norm; GPTTrace short-side 448 center crop RGB/127.5–1). GPTTrace unusual **same 8 rather than usual 16** frame median at published served threshold 2.0797; VTC published threshold 0.5, no tuning. Model hashes and GPTTrace official self-check verified; VTC local research-only CC BY-NC, no weights/code distributed or integrated. Scores not probabilities. Detailed [per-clip records](benchmarks/2026-12-30-20-clip-head-to-head.json).

- GPTTrace: 10 true positives, 10 true negatives, zero misses/false flags, 20/20 for this set (16/16 new). Median model time 37.16s, eight frame calls. VTC: 10 true positives, 2 true negatives, 8 false flags (including both conventional edit controls), zero misses, 12/20 (10/16 new). Median model time 41.5ms excluding preparation. Total paired batch ~817.4s (13.6 min) on local CPU four threads; all 20 completed. No inference call to external Gemini by the local benchmark. No broad reliability/accuracy claim, training overlap unverified, no manipulated positive set. GPTTrace remains lead; real computational reduction from 16 to 8 on this limited set but deployment remains 634 MB graph plus RAM and cost.
- Separate 9:30 scheduled live API comparison (not deducted from user-requested local batch): exact v1.5.23 92fe32b5c6fb8ae506b939f15143c70561d9d46e, Hailuo v36e3c2d971d5 AI positive primary 6.93s eight supplied visual frames, no strong cues (miss). Real train control vbe7a246b8157 provider 503 high demand after 16.62s, no verdict, stopped on capacity; no retry/fallback. Image-only two requests, no YouTube input duration reservation. User told both outcomes and regular schedule retained.
- Vince said might pay or switch hosting if the platform-independent public player works without account verification. Do not purchase yet. [Meta's official oEmbed docs](https://developers.facebook.com/docs/graph-api/reference/oembed-video/) document June 15, 2026 lifting token requirement for Facebook/Instagram/Threads public embeds, 1000 requests per endpoint/hour, no app review. Live metadata-only unauthenticated GET against official public Facebook video example https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/ and Instagram post https://www.instagram.com/p/fA9uwTtkSN/ both HTTP200, embed HTML returned (no login/token). First older FB example and useiframe=true gave HTTP500 unknown error; no playback claim. [Instagram oEmbed docs](https://developers.facebook.com/documentation/instagram-platform/oembed) supports public Reels and posts but only for frontend embedding, explicitly no underlying metadata/media extraction, analytics or derived content; private/age-restricted/embeds-disabled not supported. [TikTok player](https://developers.tiktok.com/docs/en/embed-player) official post ID iframe, autoplay default off, use provider controls; prefer new player over deprecated oEmbed path. User informed confirmed tokenless metadata only. Next build/test safe separate public player adapter with allowlisted canonical URLs and explicit click-to-load; no raw external HTML injection or auto-loading, no protected music fetching or circumventing account restrictions. Test actual eligible authorized playback separately; no AI detection via embed metadata, no raw frame mirroring claim.

### Dec 30 2026, 9:49 PM ET — opt-in official public player candidate
Vince approved lead GPTTrace eight-frame research method and first proving account-free public playback before paying for compute. New staging v1.5.24 adds a separate public-player page reachable from the existing analysis workspace; it carries the pasted source through session storage, and loads nothing until the user explicitly presses Load. No platform-wide video retrieval/analysis changes, no new downloads, no raw frame extraction from public embeds. Canonical HTTPS allowlist for ordinary YouTube watch/youtu.be, full TikTok video, Facebook video/reel/watch, Instagram reel/post, public X post. Reject passwords, nonstandard ports, encoded paths, spoofed/unknown hosts and short redirect links. Separate fixed provider API validation for Facebook/Instagram only: tokenless Meta oEmbed v27.0, display-purpose only, no output HTML returned or executed, no scraping/paid API keys, no hidden retries. Facebook/Instagram/X provider widget constructed from validated URL and official script in dedicated sandboxed document without allow-same-origin; YouTube/TikTok official iframes. Controlled CSP and referrer changes restricted to player/widget pages; main workspace unchanged. No autoplay requested. The user must supply an authorized public link, and the provider controls availability/age/login/embedding restrictions; an iframe loaded or oEmbed metadata returned is not verified playback. 75 local tests pass, including URL validation, malicious URL rejection, Meta tokenless/mock outage handling, isolated browser security headers and separate public-player endpoint. Live staging playback validation pending. Main remains unchanged.


### Dec 30 2026, 9:58–10:03 PM ET — controlled playback diagnosis
Stage v1.5.24 exact cea11f921e664659f9efa820938746eac4221ce0, 75 offline tests passed, main unchanged. Direct authorized silent NASA MP4 Hubble supernova from the official publisher URL played fully through the existing /api/video lane in our browser. Native player readyState 4, dimensions 1280×720, observed time 2.1621, 4.5833, 7.4118, 10.1892 and ended true at 12.178833; screenshots show actual changing visual frames. No account or Gemini calls. This establishes the direct-file path and browser decoder. Separate official silent Cassiopeia A video jfmXknX3t_4 (NASA source https://science.nasa.gov/asset/webb/cassiopeia-a-light-echoes-time-lapse/ explicitly lists No Audio) on Video Bridge's YouTube embed displayed title, controls, 11s duration and endscreen after Play, but black stage, native video readyState 0, time 0, dimensions 0×0. Independent comparator on NASA's own official page (same video, different origin and enablejsapi=1) exhibited the identical result; no explicit bot or login refusal. This suggests the specific cloud-browser/provider path, not proof of a Video Bridge code defect or a global YouTube failure. No further repeated embed retries in the same environment. Real-device playback remains unverified. v1.5.25 adds safe canonical ?url prefill on the public player for easy manual mobile validation, never automatically loads external media. No social platform is marked playback-verified yet. No costs, no live Gemini calls.

### Dec 30 2026, 10:18–10:22 PM ET — Facebook direct official embed repair
User confirmed actual movement in the v1.5.25 YouTube player on Fold 4, likely signed in; correctly pointed out that YouTube playback is not the meaningful account-free problem. Explicitly requested Facebook next. v1.5.25 Facebook test using Meta's documented sample 10152454700553553 returned tokenless public markup, but isolated SDK widget produced **zero nested player iframes** and only original-post link; not a playback pass. Meta's own official Embedded Video Player Configurator (https://developers.facebook.com/docs/plugins/embedded-video-player/) with the exact sample did display a titled 63s play-ready public preview while logged-out login button remained visible. The provider exposed its official presentation iframe code `https://www.facebook.com/plugins/video.php?href=...&show_text=0&width=560`. No claim of actual motion, and no play initiated on the unverified-audio sample. v1.5.26 replaces broken nested FB SDK handling with this fixed official cross-origin iframe after the existing tokenless oEmbed eligibility check; no raw media route or deprecated Graph embed_html. Scope CSP change to public player only, remove obsolete FB SDK widget path and provider script permissions; no autoplay requested, canonical validation and no user-supplied iframe URL. FB reel uses portrait container. Preserve Instagram and X sandbox and main app security. Main remains unchanged. Need live player and signed-out device playback verification.

### Dec 30 2026, 10:28–10:33 PM ET — frame-derived download prototype
Vince confirmed Facebook public playback on Fold 4 with no Facebook account and requested reconstruction/download before branching out. From the authorized NASA direct silent Hubble supernova file, decoded 365 individual PNGs at native 30000/1001 FPS, then separately encoded images into a silent 720p H264 MP4, 3,279,433 bytes, exact 365 frames and 12.178833 seconds matching original; full-sequence SSIM 0.981091, matched visually at 0,2,5,9s. Original 4,189,758 bytes and SHA 8a547a7a6f81f30070a5b86f7d1cb20259ac7ef3d890a881916d0b4af0c6e19c; output SHA 8fe1600fbce4d27d8aa2ea800f32dcb1fa289866b069f55512967d12dd3134a2. User received and confirmed it played in chat, but wanted actual website download. New opt-in browser prototype /reconstruction.html loads only fixed verified publisher-direct silent test, writes decoded presentation frames to a separate canvas, records only the canvas video track, outputs local MP4 or WebM depending on actual device support; no audio, no arbitrary source/embedded extraction, no server transcoding, no permanent server file. 5 MB cap, cancel/timeout/invalid metadata and insufficient callbacks guards. This real-time browser method cannot promise exact native-frame count or timing, unlike the local offline reconstruction. Main untouched; verify actual browser rebuild and resulting download before marking done.

### Dec 30 2026, 10:38–10:41 PM ET — independent reconstruction source
Vince correctly noted the repeated NASA test. Added a genuinely different video source from a different publisher: USGS Boat Near Sacramento (https://www.usgs.gov/media/videos/boat-near-sacramento), public-domain footage with explicit no-audio description, credit Steve Ackley. Direct linked publisher MP4 verified ffprobe: only video, 1280x720, 30 FPS, 552 frames, 18.4s, 11,219,441 bytes. Two CDC archived explicitly silent social media files returned HTTP404, not used. v1.5.28 offers explicit selection of two verified authorized direct sources, defaults to boat, optional fixed query source=boat/nasa only, no arbitrary external iframe or direct URL. Source metadata validated per fixture, browser output name distinguishes publisher, bounded bitrate per fixture and 5 MB output guard; minimum 75% source nominal presentation callback count (not encoded-frame guarantee). No YouTube or Facebook raw extraction, no audio, no cost, production unchanged. Live second-source rebuild/download verification pending.

### Dec 30 2026, 10:42 PM ET — reject real-time frame loss; offline per-frame replacement
Live exact v1.5.28 boat source loaded and rendered moving water/bridge, but at 9.2s only 182 callbacks; failed 75% callback threshold and did not offer a download. User told failure and threshold retained. v1.5.29 switches to a pinned unmodified Mediabunny browser codec bundle 1.66.8 (MPL-2.0, official source/package link), bounded known video-only source fetch, verify exactly one video track and no audio. Decode in presentation order, draw each sample onto a separate 720p canvas, calculate basic luma/change metrics on those same pixels, await CanvasSource.add with source-relative PTS and durations in quality (not realtime) mode. No original encoded packet passthrough, interpolation, or social frame extraction. Prefer H264 MP4 when supported, otherwise VP9 MP4 or VP8 WebM; 5MB output cap, abort/time guard, source count must equal expected (365 or 552) and output encoder + subsequent independent decode must both equal source count; duration within 60ms. Explicitly not AI-authenticity claim. Real-time v1.5.28 boat was not acceptable; exact offline lane to be proven live.

### Dec 30 2026, 10:45 PM ET — staging dependency packaging fix
Actual v1.5.29 UI failed dynamic import, confirmed staging vendor route HTTP503 body Frame codec not installed though local 82 tests passed. Existing Render test service evidently does not install the new npm dependency during deployment; no billing or dashboard edits. v1.5.30 vendors the exact unmodified published Mediabunny 1.66.8 minified browser bundle with its MPL-2.0 license and upstream source location, adds fixed server route from repository asset, removes unnecessary runtime npm dependency. No arbitrary vendor/node_modules paths. Retry same boat footage only after exact deployment and codec route HTTP200. No source/threshold changes.

v1.5.30 deployment had exact runtime fingerprint but root vendor asset returned HTTP503 Frame codec unavailable despite verified Git tree blob. v1.5.31 places byte-identical MPL bundle at flat public/mediabunny-1.66.8.js using normal static asset handler (no special route), keeping license/source notice, no external scripts or package installation. Local tests verify real file and MIME. Next verify exact live bundle SHA256 e3792bdb58f6ea8de3d74a30b380057661a7621447a54df21090a0b3c8da8d8b before re-running boat.

### Dec 30 2026, 10:49–10:52 PM ET — exact boat reconstruction passed cloud; Fold 4 size policy
v1.5.31 exact 090d670757f4073fb1c00ef784b67a06cec4af27, static codec served with matching pinned SHA256, main unchanged, 82 tests pass. Live boat test: 552 frames decoded and basic pixel analyzed on the output canvas, 552 encoded and independently decoded output frames. Download actual ffprobe 1280x720 H264 MP4 video-only, exact 18.4s and 30 FPS, 3,221,899 bytes, output SHA 4e5998a0821e8ed1a620f7fa5236a45e5cc40b15ba1023e36102fab90e9a9207, source SHA 32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76, full clip SSIM 0.944673. Browser preview readyState4. User tried the same page on Fold 4; screenshot shows actual source frame and error "The rebuilt video was empty or exceeded 5 MB. No export created." Cannot infer exact size from this ambiguity. v1.5.32 distinguishes empty from too large, displays bytes in MB on oversized failure; separately allows bounded normal website downloads <=25 MB (5 MB mobile-chat upload target only, not local file download). Actual encoder target and exact frame verification remain unchanged; output above 5MB carries a mobile-chat upload note. User wants two websites with same engine, AI detection and authorized video viewing/download independent. Do not claim phone pass until confirmation.

### Dec 30 2026, 11 PM ET — exact NASA regression and independent interfaces
v1.5.32 exact runtime 2313fba... live; 83 tests passed; main unchanged. Regression on the fractional-rate Hubble source: browser verified and downloaded 365/365 frames, 1280×720 H264 video-only MP4, exact output 12.178837s versus source 12.178833s (4 microseconds difference), 2,986,902 bytes, SHA 2fc2d601c4dac2339b87fc8b523d8a045f9928a5bc1aaa76a9a097d51d9e5719. Source hash 8a547a... independently matched; frame-index-aligned SSIM 0.921760 (lossy). Mean luma 60.4, max change 70.5/255. Both approved sources now have independently verified browser outputs, not proof of mobile success or social raw access.
v1.5.33 creates separate staging entry points /viewer.html and /detector.html sharing one backend and authorized frame-core module. Viewer has no AI script and connects to public player and frame reconstruction. Detector offers bounded ordinary YouTube sample review and a separate explicitly initiated 8-JPEG review from locally prepared authorized source frames; no source label in provider payload, no automatic submission, no raw video/audio upload, known model misses disclosed (not an AI verdict). Source preparation selects eight distinct ordered frame indices under 15 seconds, native frame counts verified, 640x360 JPEG samples shown before review. Reconstruction imports the same fixture and source validation module without changing encoding/quality gate. GPTTrace remains local research, not integrated. Audio/permission boundaries unchanged. Production untouched; live entry-point and provider validation pending.

v1.5.33 actual deployment c8ee27ee05d6f0cd771a1a1927e9013dfae9614b, 86 tests passed, main unchanged. Live viewer interface opens both independent actions with no AI script. Detector prepared eight actual boat frames locally after exact 552 source decode; displayed one-based indices 1, 63, 125, 187, 250, 312, 374, 436, offsets 0, 2.07, 4.13, 6.20, 8.30, 10.37, 12.43, 14.50 seconds, 640x360 JPEG. No provider request until separate Review click. One actual live image-only request to primary Gemini returned HTTP503 high demand, no assessment, no retry/fallback. Both buttons reenabled and samples preserved. Not a content pass. User informed and sent links.
Four additional independent local GPTTrace holdout clips (not in original 20): actual verified model/config pinned checksum; ORT1.32.0 CPU4 and publisher self-check -3.5531437397003174 matched exactly. 8 uniform native frames <=14.5s, JPEG PIL quality85 width640 preserve aspect, 448 centre crop, published served threshold 2.0797, not calibrated probabilities; matched native indices with viewer for known fixtures, not byte-identical browser JPEG. Distinct from previous scene-aware 20 protocol; training overlap unverified. Preselected two generated fixtures logged before inference, Hailuo v518fd50b69d0 and Hunyuan vae5a05f9c755 (dataset CC BY 4.0) and two authorized publisher controls (NASA scientific time-lapse, USGS boat public-domain camera footage). All four independently ffprobe verified video-only. Actual Hunyuan +5.9850 true flag, NASA -2.8479 correct no flag, USGS boat +2.8747 FALSE POSITIVE (five of eight frame logits exceed threshold), Hailuo +6.2558 true flag. 3/4, 2 TP,1 TN,1 FP,0 FN; 74.6–101.1s per 8-frame group in current CPU environment. Critical failure, informed Vince immediately. No binary reliable detector, no threshold tuning on these same fixtures. Detailed record docs/benchmarks/2026-12-30-four-source-holdout.json; reproducible local-only script scripts/benchmark-gpttrace-four-holdout.py. No additional Gemini calls. Publisher 16-frame profile on same boat in progress as changed-protocol diagnosis, not another independent source.

Publisher protocol follow-up on the same genuine boat (not independent): exact same pinned model and ORT1.32.0 CPU4, self-check exact. Published 16-frame sampling protocol (8 contiguous native centered then 8 at 4FPS centered, direct decoded RGB instead of intermediate width640 JPEG) produced median -3.051080, served threshold +2.0797 and balanced threshold -0.0452 both no flag, correct control; 168.31 seconds. Contrasts with eight uniform JPEG frame profile +2.874743 false positive. Sampling window, sample count, and intermediate JPEG all differ, so cannot attribute correction solely to count or assert general reliability. Preserve 16 profile as an important conservative baseline; test larger distinct balanced holdout with camera motion and conventional edits/manipulated positives; no post hoc threshold changes. User told result. New benchmark record includes both exact configs and per-frame logits.

### 2026-12-30 11:30 PM ET — exact fixture integrity and additional holdout

Before changes, staging health confirmed v1.5.33 `c98776d7c21e7f767cc61024ead30a1fcb3c819a`; production main remained `79d4702993549fbc41df290c314ab2ebec50440d`. Both previously validated official direct files matched their SHA-256 byte-for-byte on a fresh download. The shared approved-source lane now pins those hashes before decoding, visual sampling or frame-derived export (v1.5.34). A publisher-side changed file, even with matching dimensions and length, must stop rather than silently using unverified material. A browser without WebCrypto also stops explicitly. The unit regression exercises both valid SHA-256 and changed bytes, and the actual pinned inputs independently pass `fetchBounded` with known file bodies. All 87 local tests pass. No change to the social embed, model, export bitrate or reconstruction algorithm.

Two new independently labeled direct still-frame experimental live calls on exact v1.5.33: Hunyuan 1.5 fixture `vae92c8e9e3e1`, CC BY 4.0 WasItAIGenerated, https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10; and NASA Webb Cassiopeia A scientific time-lapse (conventional non-generative control), https://science.nasa.gov/asset/webb/cassiopeia-a-light-echoes-time-lapse/ video credit NASA, ESA, CSA, STScI, Jacob Jencson, Joseph DePasquale. Both source files verified video-only. Eight uniformly spaced native frames, PIL 640px bicubic JPEG quality 85, labels withheld from provider, no retries. Both HTTP 200 actual Gemini 3.5 Flash-Lite: generated deer on road **missed** (`no_strong_visual_cues`, 12.926s); Cassiopeia correct non-flag (6.365s), described dates but did not fully resolve changing light echo. These are experimental qualitative screening outcomes, not origin verdicts. No new YouTube-duration reservation; two image-only requests, no paid use. Preserve raw records; no further quota-filling calls.

In the original 16-frame GPTTrace reference profile, both new independently labeled inputs matched the expected label at the unchanged served threshold +2.0797: Hunyuan generated deer +6.774665 (flagged, 204.79s CPU); Cassiopeia conventional time-lapse −3.825908 (no flag, 186.20s CPU). Pinned graph/config self-check exactly reproduced −3.5531437397003174. The reference profile uses center-native 8 and center 4fps 8, direct short-side 448 center crop, distinct from Gemini's eight visual samples; this is a two-input comparison, not identical preprocessing, a reliability estimate, or a claim of provenance.

Exact live v1.5.34 `7edebce098911aec235d40cded13e2dacb61fb43` and unchanged main verified. In actual browser, both pinned test sources prepared eight visible stills independently: boat decoded 552, NASA 365; no review request made, selecting second source cleared previous samples. After the hash guard, boat reconstruction additionally succeeded visibly through the live UI, independently decoded 552/552 frames, 1280×720, 18.40s, AVC silent, displayed 3.22 MB; download link enabled. No new download binary/SSIM measured on this pass; previous exact-frame artifact remains the independent quality baseline. Fold4 remains unverified after earlier failure.

**Controlled diagnostic found the preprocessing-induced false positive on the USGS boat.** Same exact source hash (verified), eight native frame indices 0,62,124,186,249,311,373,435, same bicubic width640 resize, 448 centre crop, RGB normalization, pinned graph and threshold +2.0797. Only JPEG quality85 encode/decode was varied. Eight raw resized frames: median +0.411105, 0/8 above threshold, no flag. Exact same eight after JPEG roundtrip: median +2.874743, 5/8 above threshold, false flag. All eight JPEG byte hashes and all eight logits exactly matched the earlier false-positive run. This isolates the extra JPEG roundtrip as sufficient to flip the result for this one controlled source/profile; neither source content nor frame-count changed. It does NOT establish that ordinary compressed video is AI, that lossless input solves detection broadly, or that the raw-eight profile is validated. Preserve decoded pixels for eventual local specialist when legitimately available; separately evaluate compression robustness under independent original/social-compressed sources and partial AI inserts. Do not tune the threshold or label a clip by the highest frame score. Reproducible local-only diagnostic `scripts/benchmark-gpttrace-jpeg-diagnostic.py`, raw two-input reference and remote/diagnostic records `docs/benchmarks/2026-12-30-jpeg-diagnostic-and-reference-holdout.json`. No model or source media committed.

### 2026-12-31 midnight ET — playback-first priority and share links

Vince clarified at 12:03 AM ET: Video Bridge's primary function is playing links without a platform account, AI screening second. This supersedes the earlier AI-first ordering. Publicly eligible playback only; never bypass restricted content. Keep prior research and reconstruction separate.

v1.5.35: home highlights public playback. The player accepts platform-owned Facebook `/share/v/` and `/share/r/`, `fb.watch`, TikTok `vm.tiktok.com`, `vt.tiktok.com`, and `/t/` share URLs. Resolver uses credential-free HEAD requests with manual redirects, at most three hops, validating every target as an HTTPS same-provider supported share or canonical public video route; no body parsing, no page/login navigation, no third-party redirect, no inferred video IDs, no original file retrieval. Canonical URL is returned only following actual matching provider redirects, then Meta public embed eligibility check. Player validates canonical result plus original share identity; no autoplay. A redirect to generic home/profile/login is a visible failure, not permission to attempt a workaround.

Real public source metadata test: City of Pocatello official Mayor’s Minute notice https://pocatello.gov/m/newsflash/home/detail/2459 links `https://www.facebook.com/share/v/181GduKLPn/`; actual guest HEAD 302 returned `https://www.facebook.com/reel/1259297086299723/` plus tracking query, and official Meta tokenless oEmbed returned Facebook markup. This is **not actual playback yet**. Public TikTok share examples `https://vm.tiktok.com/TTPdA82Fmp/` and `https://vm.tiktok.com/ZGdYRNL2V/` redirected to generic home, `https://vm.tiktok.com/ZMd8W7bpH/` to profile; `https://fb.watch/vX6B3WticM/` to generic watch route. Reject each instead of guessing IDs or evading provider restrictions. YouTube Shorts player-only official iframe by video ID; AI ordinary-video screening continues rejecting Shorts. [YouTube's official iframe player parameters](https://developers.google.com/youtube/player_parameters), [Meta's embedded video documentation](https://developers.facebook.com/docs/plugins/embedded-video-player/), [TikTok's official player](https://developers.tiktok.com/docs/en/embed-player). No protected media obtained in redirect/eligibility tests. Do not imply other platforms are verified.

Secondary AI UI improvement: count actual selected frames versus decoded source frame count and unsampled remainder before review; reject result frame count/offset mismatch. This explains why sparse samples aren't whole-clip detection. 90 local regressions passed. No change to decoding/reconstruction or main branch. Two purposeful image-only live requests on exact v34 from a labeled synthetic splice: one transition window with 4 real/4 AI, one fixed final grid with 1 real/7 AI. Both HTTP 200 Gemini 3.5 Flash-Lite correctly described shot change; both inconclusive rather than identifying AI. No retries, no new YouTube-duration reservation, no paid usage. Local mixed-clip specialist experiment initiated before priority correction; complete and record without erasing the results, then focus on playback.

Exact live v1.5.35 `8bd116c835e8ef26b5184adb943b644df9fa2f4f` confirmed, main unchanged. Tested actual public-player page using the City of Pocatello share link prefill: did not load until click; after Load, normalized the actual platform redirect to `https://www.facebook.com/reel/1259297086299723/`, rendered the official player iframe with verified City of Pocatello - City Hall profile, 1:12 visible duration, Play/Mute/Fullscreen controls and correct original-post link. No login was requested on this presentation; actual playback progression was not initiated on this unverified-audio source, so mark **play-ready, not verified playback**. User got staging test link for later mobile check. Then submitted a known TikTok short link that returns generic home; prior Facebook frame removed, no replacement player, visible explanation to use complete video URL, controls restored. Both are provider-specific outcomes, not general success/failure claims. Separate v35 AI view prepared actual eight boat stills: 8 of 552 (1.45%), 544 unselected, 116 after last sample; no provider call. User clarified at 12:06–12:08 AM ET that AI analysis remains a branch off the player, two separate apps if needed sharing the same underlying platform/engine, never prerequisite to viewing. Prioritize public guest playback and user-facing polish in next passes.

12:09 AM ET user confirmed actual public playback on his Fold 4 and sent screenshot showing the Pocatello video speaking frame embedded in Video Bridge; he previously explicitly stated he has no Facebook account. Second distinct public Facebook video played, and first successful short mobile share URL resolved end-to-end. This is user-confirmed playback on his device, not just iframe ready. Screenshot also showed substantial white area underneath the horizontal video because the Facebook `/reel/` URL selected a tall player. v1.5.36 uses responsive wide presentation by default for Facebook (URL type alone is not actual orientation), provides a user-operated wide/tall toggle for direct provider players without reloading the iframe, and clears stale player when the pasted link is edited. TikTok/YouTube Shorts default tall, ordinary YouTube/Facebook wide. No changes to provider playback restrictions, account verification, download access, or AI processing. 91 local regression tests passed. Verify live layout/toggle with same known source without claiming a separate distinct playback case.

Live v1.5.36 exact `3aaaffe9c5f293a9a27d0da207c264afcee62dac` confirmed, main unchanged. Vince clarified at 12:11 AM ET the white area remained throughout the entire video. Exact stage loaded the same city share URL, canonicalization and real play-ready controls still worked. Browser measured default wide iframe 990×556.875 (16:9), tall switch 400×711.109375 (9:16), then wide restored; provider iframe source unchanged. Screenshot verified the wide presentation has no white block beneath the video. User received updated test link; separate physical Fold retest of v36 layout pending. User-confirmed v35 playback was full video, not a new claim for v36.

Secondary research, completed the already-running midnight experiment: controlled mixed clip from the previously tested public-domain USGS boat and CC BY 4.0 Hunyuan deer. Two reused assets, not an independent new video corpus. Normalized to 720p 30fps H264 CRF16 silent and stream-copy concatenated; 703 decoded frames/23.433333s, exact output frame MD5 sequence matches the two normalized parts, generated interval starts at zero-based frame 552 / 18.4s, source/output hashes saved. Pinned GPTTrace graph/config self-check exactly −3.5531437397003174, raw RGB resized to 640 then center448, no extra JPEG; fixed +2.0797 threshold. 45 unique actual frames inferred once; all six profiles scored 504.443s CPU. Prefix first 14.5s 0/8 AI samples, median +0.0992 no flag (failed to sample generated region, not a model miss on unseen frames). Whole uniform 2/8 AI, both high scores, median +1.2759 **no flag despite partial generation**. Predeclared fixed six-second grid independently scored four windows: 0–6s 0/8 AI, +1.0303 no flag; 6–12s 0/8 −0.6628 no flag; 12–18s 0/8 +0.1369 no flag; 18–23.433s 7/8 AI +6.6332 flagged. This demonstrates sparse global median can obscure a minority generated interval and segmented evidence can expose it in this one controlled splice. Four actual genuine samples in the tested first/third fixed windows crossed threshold, so neither max-score nor isolated frame flag can establish AI origin. No threshold tuning, no independent manipulated corpus, no broad accuracy claims, no production local model deployment. Two Gemini bounded transition/final-window calls on exact v34 were both inconclusive, correctly observed edits, not AI attribution. Durable reproducible local-only script `scripts/benchmark-gpttrace-mixed-splice.py` and `docs/benchmarks/2026-12-31-mixed-splice.json` (raw scores/known labels/source hashes/presentation times/API evidence). No model or source files committed. This completes the already-started AI pass; prioritize watching eligible social links now.

### 2026-12-31 00:30 ET — Playback-first status evidence
- Verified staging v1.5.36 at eda2996ad6c5a8b426fecb88563af9424c79d2ff; main remains 79d4702993549fbc41df290c314ab2ebec50440d. User asked about strange facial motion on Pocatello video; no enhancement occurred, only provider iframe presentation sizing.
- v1.5.37 adds passive TikTok playback status from its official embed protocol (https://developers.tiktok.com/docs/en/embed-player). Accept only exact origin and current iframe WindowProxy, marker, known state and bounded finite time values. Distinguish iframe load, provider readiness, playing state, plausible advancing provider-reported time, pause/buffer/end and typed error; report no independent decoded-frame proof. No outgoing commands, auto-play, forced mute, extraction, AI request, credential handling or changed access controls. Reset on close/link change. 94 tests passed, including malformed/spoofed messages, single position/seek/duplicate/buffering/duration change and paced advancement. Actual TikTok playback remains unverified.
- Live v1.5.36 presentation checks: official TikTok documented sample https://www.tiktok.com/@scout2015/video/6718335390845095173 showed cover, creator, Play and seek controls, no displayed sign-in prompt; deliberately did not Play unknown audio, no motion claim. Editing link removed prior iframe and status reset. Instagram prior oEmbed example https://www.instagram.com/p/fA9uwTtkSN/ loaded a genuine nested Instagram iframe with Play control in accessibility tree, but screenshot showed a thin white line; measured outer 990x650, inner 326x2 pixels. Local v1.5.37 adds narrowly scoped Instagram fallback frame dimensions without changing sandbox, CSP, provider controls or access. The 94-test suite passes after the change; actual deployed layout validation is pending. Publishing was blocked pending explicit user approval; no staging/production changes.

### 2026-12-31 01:00 ET — Playback presentation and reconstruction fidelity
- Exact v1.5.37 ddcd5a398882cea6ef24364dc249b9be94ecbd1d, main unchanged. Live Instagram test replaced 326x2px nested frame with 550x1127.8px provider frame; screenshot shows actual cat/Wii thumbnail and Play control, not motion. Link edit clears stale Instagram iframe. TikTok official example displayed 00:00/00:10, cover and controls but no valid provider readiness event received; status honestly remains waiting, no Play due unknown audio. Close player clears iframe and telemetry. Facebook Pocatello share URL still resolves canonical reel, visible verified profile/Play, no white block. User's historical X /video/1 URL normalized correctly but official nested widget remained fallback link only, no actual player; recorded incomplete browser issue, no circumvention. Unsupported arbitrary URL correctly rejected. These are six distinct live checks plus stage verification, not six plays.
- Vince reports the reconstructed NASA video looked different, requested another video; provided authorized USGS boat test link. v1.5.38 adds default higher-fidelity bitrate (4.5 Mbps NASA, 6 Mbps USGS) with compact option retaining previous settings, unchanged 25MB cap; no AI enhancement. Verify each output frame timestamp and duration against paired source within 17ms, exact count/duration still required; compare mean and worst per-frame 32x18 sampled luma difference, not pixel-fidelity score. Preserve the exact SHA-verified source bytes in a second local video preview, with explicit match-time button and independent controls. 96 local tests pass; actual new output quality/device compatibility to verify in staging. No Gemini calls, no source or access-control expansion.
- v1.5.38 live exact f16964541d5734ebc9084676d4abb37fede5cad5: higher-fidelity NASA output 365/365 frames source 12.178833s / output 12.178837s; max timing delta 0.01ms, 3,844,753B silent H264 MP4 SHA e7bb2e385e5108f9e97c31d67acef1d5ad282e1158e328f7ac35b7f7ae6119f3; mean/worst sampled luma difference 1.36/3.79. Boat 552/552, exact 18.4s, max timing difference 0.00ms, 13,827,055B silent H264 MP4 SHA ff990682542365b8664dabfb11e96491cf2107f39f6030b6ee18ae82a61aa133; mean/worst 1.04/1.71. Both original and rebuilt preview videoWidth1280, height720, readyState4; real downloads independently ffprobed, all frames, video-only. Publisher file hashes matched manifest. Frame-index aligned full-sequence FFmpeg SSIM NASA .954510 vs earlier compact .921760, boat .988580 vs earlier compact .944673, not a same-pass controlled encoder comparison; no new details fabricated, not lossless.

### 2026-12-31 01:30 ET — X official presentation route
- Verified exact v1.5.38 and unchanged main. X Help officially documents public embedding: https://help.x.com/en/using-x/how-to-embed-a-post. Its media sample https://x.com/XBusiness/status/2022060833933865024 renders on https://publish.x.com but is an image, not a video. Same independent sample on Video Bridge v38 fails with only fallback link, just like prior user's video post. Official configurator uses platform.x.com/widgets.js which redirects to platform.twitter.com/widgets.js; old script returns HTTP200, thus not a demonstrated host redirect cause.
- NASA government source https://gpm.nasa.gov/applications/weather/gpm-imerg-adds-heavy-rainfall-typhoon-mangkhut explicitly identifies https://twitter.com/NASARain/status/1042104969804111873 as its precipitation visualization video. X Publish's Embedded Video preview displayed Play 31 seconds and generated a nested official iframe on https://platform.twitter.com/embed/Tweet.html. Independently verified fixed presentation route with only validated post ID, dnt=true, lang=en, theme=light; screenshot actual NASA precipitation poster and Play, no credentials; no copied sessions, feature flags or raw content. The source's precise audio rights not verified, so did not Play.
- v1.5.39 replaces broken nested X SDK path with fixed provider presentation iframe based on official preview, allowlist exact platform.twitter.com frame host only on public-player route; IG sandbox retained and narrowed to remove X script/frames, analysis CSP unchanged. X post layout scrolls, hides portrait switch, status distinguishes frame from actual playback. No claims about video availability for text/image posts, no access bypass or media extraction. 97 tests pass. Stage browser checks pending.

### 2026-12-31 02:00 ET — playback-first entry
The homepage previously foregrounded a combined Load/analyze control below a navigation-only Watch link. The isolated candidate 1.5.40 adds a dedicated Watch input above the separate analysis workspace, with the same entry on the viewer page. The local-only form normalizes supported public links, strips tracking query parameters, rejects unsupported/credentialed/gated routes, and passes the canonical URL to the public player for explicit Load; no provider call or playback is triggered by navigation. Removed the stale session-storage handoff; validated URL prefill is the sole handoff. Existing analysis fields and controls are preserved. 99 regression tests pass, including canonicalization of five provider routes and rejection of deceptive URLs; live verification separately required.

### 02:00 ET deployed validation
Exact v1.5.40 4d495b7b52247f70b2d9165bc3db31eccaec4263: eight live UI checks (Watch-first homepage, tracking-free canonical prefill with zero iframes, NASA Facebook unavailable after successful markup response, Fresno Facebook verified title and Play, university Instagram reel actual poster and Play, Murray State TikTok cover and Play with telemetry still waiting, viewer form, non-provider URL rejection). No actual video motion was verified. NASA source: https://www.nasa.gov/news-release/nasa-provides-eclipse-resources-invites-media-to-viewing-event-in-silicon-valley/ ; Fresno source: https://www.fresno.gov/page/3/?search=%7Bsearch_term_string%7D ; Instagram source: https://www.upf.edu/web/traduccio/w/interhack-bcn-hackathon-interuniversit%C3%A0ria-9-10-de-maig ; TikTok source: https://www.murraystate.edu/about/administration/advancement/branding-mkt-comm/reports/media/BMCQ3_JanMar26.pdf . The address bar retained its original prefill after loading a different post, so v1.5.41 adds canonical current-player links and copy control, clears the old address/clipboard UI on edit, close, new load or failure, and clearly distinguishes markup and playback eligibility. Shared links do not autoplay or send a provider request until Load. Clipboard errors expose a selectable local link, with no copied video.

### 02:30 ET deployed validation and 03:00 direct playback candidate
Exact v1.5.41 64ec9caf350c7b48d0314b682ddea4be514b0f22: canonical X prefill without iframe; new NASA Hurricane Barry official X post shows Play (27 seconds), address and readonly share field agree; Copy showed successful browser API result but cloud virtual clipboard is separate and returned empty, not independently verified. Editing, closing and invalid login route cleared iframe, source, share and stale address. New Mount Vernon city council Facebook post showed Video Unavailable despite valid embed markup; no bypass. Reopening its share link created no iframe until Load. v1.5.42 adds the independent authorized-original player for the two existing verified silent publisher fixtures, with read-only native frame-advance telemetry during real playback (first frame, seek and pause do not count). No AI, automatic play, or social video extraction.

### 03:00 ET deployed original playback verification
Exact 1.5.42 8db7c105cd16a0e784d1fb14c6a66567b79341ae, 101 tests. The new original player loaded the two fixed silent verified MP4s without encoding or AI. Eight live browser checks included no initial media, exact 1280×720 readyState 4 USGS boat (18.4s, initially paused), actual boat playback 303 advancing presented frames / 10.53s, paused position 10.945s remained constant, source change removed old src and changed rebuild link, exact NASA (12.178833s initially paused), actual NASA playback 219 advancing presented frames / 7.84s, and Close removed src. These are direct-media facts, not social player verification.

### 03:30 ET design
Google's documented IFrame API (https://developers.google.com/youtube/iframe_api_reference and https://developers.google.com/youtube/player_parameters) would expose provider-reported state, error, and current time via its official external SDK. This would not prove decoded motion or authorize downloads. Do not add that SDK to the app/analysis origin or relax the main CSP. A dedicated, isolated origin would be preferable before adding a live provider telemetry adapter; keep existing official embed and real-device playback checks. v1.5.43 instead unifies Watch navigation for exactly the two known publisher direct and reference URLs, never arbitrary raw URLs, and canonicalizes the selected source identifier on the original-player page. No automatic fetch/play on navigation, no arbitrary proxy expansion.

### 03:30 ET deployed validation and 04:00 device checklist
Exact v1.5.43 bb5e99fb9f93e13d3835881e300b39be9f268108 (102 tests): home publisher USGS reference routed to local original without src; source selector changed to NASA with correct address and rebuild link; NASA original loaded verified and paused; switching to boat cleared NASA; cancel during pending boat transfer returned Loading cancelled, no src; exact NASA direct URL routed from public Watch form; modified direct URL rejected without iframe; archived NASA eclipse YouTube livestream wwMDvPCGeE0 reported recording unavailable, no retry. No new actual motion or Gemini request. v1.5.44 adds /playback-checklist.html with seven fixed test links and explicit per-device result selections, kept only in page memory and optionally copied by user. YouTube motion was observed on the Fold but likely signed in; Pocatello Facebook motion was observed without account; Instagram/TikTok/X had play controls, not verified motion; both exact direct silent originals had observed motion in cloud. Links open local prefill pages, never provider embeds or analysis on checklist load. No tracking, result submission, or storage.

### 04:00 ET deployed checklist validation and 04:30 reliability candidate
Exact 1.5.44 2fc191f3bca379f555f4bd17a5a3c1a97736776b (104 tests). Five canonical public player destinations opened with zero iframes; Facebook opened via actual separate-tab link and retained example selections in checklist. Both approved original player links correctly selected boat/NASA and had hidden, sourceless player before explicit Load. Seven initially Not tried, synthetic guest/signed/still/blocked selections formatted separately; Copy indicated success but clipboard bytes not independently confirmed; Clear removed synthetic selections. No new motion test. v1.5.45 exposes Cancel during pending public link check, clears state and ignores late responses, times out client request at 30s, uses a shared server 25s verification budget plus per-request 10/15s limits, propagates client disconnect into HEAD/official Meta embed request and body reading, and warns after 20s if provider iframe load has not finished without claiming video unavailable. Server rejects late result instead of publishing after timeout, retains same public provider allowlist and CSP. Local controlled tests cover already aborted, active HEAD abort, stale redirect, late markup body, actual local HTTP client disconnect cancelling provider fetch, and actual UI handlers with simulated slow network, timeout, stale result and eventual provider iframe load. 110 tests pass. No extra Google calls, fees, or platform access.

### 04:30 ET live cancellation validation and 05:00 response boundaries
Exact 1.5.45 cd5d7c42cee45dcebf25fbcf3c6c26943b76bc60: actual Pocatello Facebook share link pending with Cancel available/Load disabled, clicked Cancel and got immediate clean empty player with Load restored. Subsequent Cassiopeia A canonical YouTube link opened the correct official iframe, no stale Facebook state; provider frame load did not certify playback. Close cleared iframe/share and login-route input rejected locally. Direct null and unsupported URL POST gave clean HTTP400; valid X metadata was canonical and deterministic, no raw media or remote server-side X request. Timeout simulations and server disconnect propagation were verified in local controlled tests, not forced live. v1.5.46 reads official Meta oEmbed success JSON as a bounded byte stream (1 MiB maximum regardless of declared length/compression), cancels denied, malformed type, oversized or aborted stream without consuming further body, rejects invalid UTF-8/JSON. Existing 200,000-character markup check still applies; no provider HTML or extra fields returned, no credentials, retries or media extraction. Eight new controlled tests cover both expected providers, declared and actual oversize, compressed/deceptive length, exact boundary/multibyte split, malformed JSON/UTF-8/no body, non-JSON/invalid declared size and denied/mismatched response. 118 regressions pass. No provider access/CSP changes.

### 05:00 ET live response validation and 05:30 exact comparison candidate
Exact v1.5.46 9858dd91f2d4b7bb93fff65762fc7dc3f3dd73de: official Facebook Pocatello public video response accepted and Play controls visible; official university Instagram public response accepted and nested post displayed, no motion verified (post lists music). Encoded Instagram path and deceptive host returned HTTP400. Deterministic YouTube and TikTok metadata remained canonical with autoplay=0. Analysis CSP remained self-only, Instagram widget CSP remained sandboxed without allow-same-origin. No extra AI calls or charges. v1.5.47 adds a local same-index still comparison of first/middle/last native frame, captured as full-size RGBA canvas pixels during both existing decode loops (maximum six 1280×720 frames, approximately 22.1 MB raw pixel storage, no extra network media requests). Verified paired frame times and actual dimensions before displaying. RGB mean absolute channel difference, percentage of pixels differing in at least one RGB channel, and max channel difference describe only the selected decoder/canvas output, not an authenticity or full-video score; no AI enhancement or additional interpolation. Clear stale comparison on new source/quality/rebuild/navigation; source selection updates canonical address. 123 local tests pass including index, RGB, validation and existing exact frame-count/timing checks. Actual deployed rebuilds still to be measured.

### 05:30 ET live exact paired comparison
Exact v1.5.47 a94d9fa12e71924e69e1ca554788ca234890442a: cloud browser completed both higher-fidelity silent authorized rebuilds. NASA 365/365 decoded and independently verified, source 12.178833s / output 12.178837s, 3.82 MB, sampled max timing difference 0.01 ms. Three corresponding 1280×720 decoded comparison frames (1,183,365) at 0.000s/6.073s/12.145s had mean absolute RGB channel differences 3.14/2.56/0.11 out of 255; changed-pixel percentages 99.0/99.2/5.4% (the last frame fades to black); maxima 64/27/4. NASA middle pair visually matched the same star field. USGS boat 552/552, 18.4s both, 13.83 MB silent AVC, 0.00 ms max timestamp difference, readyState 4 both. Frames 1/276/552 at 0.000s/9.167s/18.367s mean RGB 2.32/1.63/1.83 out of 255, changed pixel 99.0/98.3/98.8%, max 30/36/28; last pair showed same river scene and texture with minor compression differences. These RGB comparisons are three decoded/canvas pairs, not a full-video fidelity or AI score. Switching source cleared paired canvas panel and video src, changed canonical URL; quality change cleared paired panel, video src and download link. Cancel during the next compact fetch cleared output and comparison, but the old processing-canvas panel remained visible. v1.5.48 clears processing canvas pixels, visibility and stale stats whenever output is reset; next post-deploy check must verify this fix. No new social playback verification, no extra AI requests/spend.

### 05:30 ET cancellation fix and 06:00 URL identity validation candidate
Exact v1.5.48 dc1f9cec134221aec98ecd8d667b575db227b3fa live: cancel during USGS boat rebuild at 60/552 processed frames ended with processing preview and comparison hidden, no stale stats, no original/rebuilt src, no download, Rebuild enabled. v1.5.49 rejects repeated or conflicting video ID query parameters on supported YouTube and Facebook links, conflicting path/query identities, and raw ambiguous paths that the browser URL parser otherwise normalizes (dot segments, encoded path/authority, repeated slashes, backslash and interior control characters). Apply the same raw-text checks to shared link redirects before resolving; retain ordinary mobile links, redundant identical single path/query ID, tracking parameters, valid relative redirects and documented public player sources. No broader access, social file downloads, or permissions changes. Eight new controlled tests verify normal links, duplicate/conflicting IDs, raw path ambiguity, Facebook share query, redirects and zero provider calls for ambiguous link. 131 regressions pass. New regular public YouTube control referenced by JPL Earth Science: https://earth.jpl.nasa.gov/news-and-publications/earth-videos/ links to https://www.youtube.com/watch?v=_lI4rjL4yYw (Into a Shoebox: RainCube and Tempest-D); verify presentation only, audio not verified.

### 06:00 ET live source validation and 06:30 mobile/installed-shell candidate
Exact v1.5.49 2d7d6f3fbe95ebbab15b819d3b71e459fe634433: live duplicate encoded YouTube v, duplicate Facebook v, encoded dot path and conflicting youtu.be path/query IDs each HTTP400. Matching youtu.be path/query with tracking accepted and canonical. Publisher-cited JPL regular video showed the genuine title “Into a Shoebox: The Incredible Journey of RainCube and Tempest-D” and Play control, no audio/motion test. Real Pocatello tracked share again resolved to fixed reel iframe plus canonical link. IG tracked prefill canonical, no iframe until Load. No new playback proof or AI calls. v1.5.50 explicitly tells a user when an incoming shared link is invalid/ambiguous, clears it from the address and input, and performs no provider or analysis call. Blank player stays Ready. All seven pages reveal exact page build (not a claim about current backend), CSS and scripts have matching release versions. Installed worker still tries online home first, only activates if cached home build matches its own release, and scopes offline fallback to its exact cache instead of reading across caches. Never intercept providers/API/review/other version assets. No automatic reload during an active session. Five controlled tests added (136 total), including mismatch installation and offline cache isolation; actual Fold installed-app update remains unverified.

### 06:30 ET live mobile shell validation and 07:00 clearer player messages
Exact 1.5.50 7abc51f9523f2ebcde06d3d2ee40989ac43cb471 (136 tests): duplicate shared query and encoded dot path each visibly rejected, address cleaned, input empty, zero iframes. Tracked YouTube prefill canonical without loading. Invalid duplicate Facebook ID on home produced specific error; corrected X entry cleared error and navigated canonical prefill; explicit Load created exact official X iframe and share address/link, copy enabled; Close cleared iframe/address/share; checklist reached from home showed seven correct options and exact page build. Live root, worker, CSS, player and checklist HTTP200 no-cache; exact v50 worker served. No actual installed Android upgrade verified. v1.5.51 gives explicit next action for valid prefilled, blank, edited, cancelled, closed and network-failed links; simplifies distinction between opening the player and verifying visible motion. Explains that resizing affects the window only, not content, and increases mobile playback control tap heights and wrapping. Regression test checks no provider call during input/prefill, cancellation, timeout, stale response, network failure and retry. 136 tests pass. Official USGS source https://www.usgs.gov/media/videos/northridge-ca-earthquake-open-file-report-94-179-i-0 describes public-domain, raw silent video, matching verified official USGS YouTube publication https://www.youtube.com/watch?v=Mk6jAojn3VY (also explicitly described as raw silent). Use official embed for new playback test, no extraction, stop if an unrelated advert appears.

### 07:00 ET live status messages and 07:30 exact original download candidate
Exact v1.5.51 7b1e430bb6bef336374f41b7caab2f13cc4444f1, 136 regressions. Seven live positive checks: blank state, invalid ambiguous prefill, valid tracked Pocatello prefill with no iframe, active cancel, retry resolves correct Pocatello reel/share, tall mode changed iframe class with unchanged provider URL, close cleared iframe with retry message. Eighth check new verified USGS raw silent YouTube video Mk6jAojn3VY showed correct verified publisher/title and player, but after Play remained black at time 0:00, one ordinary retry unchanged. No actual motion verified; no bypass, no AI calls or extra spend. v1.5.52 adds Save exact original for the two existing fixed silent publisher files only. It reuses the exact verified local playback Blob (SHA-256, one silent video track, bounded source, source metadata and current playback object checked before showing the download). No re-encoding, synthetic frames or additional upstream request. Filename identifies source and exact original, actual bytes and full verified hash shown, hidden and cleared on reset/change/close/cancel/error with existing object URL revocation. Three new controlled regression tests, 139 total. Browser downloads to be independently compared by SHA-256 and ffprobe before reporting exact results.

### 07:30 ET exact original proof and 08:00 link coverage candidate
Exact v1.5.52 20cb27677aa42af65b049dc9fad61f3838166a42 (139 tests): eight live checks passed, initial no media/save, verified NASA loaded paused at readyState4 and exact same Blob URL used to save, actual download, source change cleared save/src/hash, active boat fetch cancellation cleared all, retry boat verified same Blob paused readyState4, actual downloadable file, close cleared all. Independent SHA-256 on actual browser downloads matched both exact publisher fixtures: NASA 4,189,758 bytes, 8a547a7a6f81f30070a5b86f7d1cb20259ac7ef3d890a881916d0b4af0c6e19c, ffprobe one silent H264 video track 1280×720, 365 frames, 12.178833s; USGS boat 11,219,441 bytes, 32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76, one silent H264 track 1280×720, 552 frames, 18.4s. No social copying, AI or new media encoding.

v1.5.53 accepts two real-world public YouTube single-video URL forms previously unsupported by Watch: documented https://developers.google.com/youtube/player_parameters single-video /embed/VIDEO_ID links (canonical watch URL), and /live/VIDEO_ID links (canonical live route, no availability promise). Utah Division of Water Resources public meeting minutes explicitly link recording at https://youtube.com/live/8pmJldMPRE0 (https://water.utah.gov/wp-content/uploads/2026/01/10_21-Brigham-City-UWIP-Public-Meeting-Minutes.pdf); Hawaii Invasive Species Council public meeting page links https://www.youtube.com/live/6JPf6QRcMuo (https://dlnr.hawaii.gov/hisc/meetings/hisc/). Uses the same approved official player, strips autoplay/other parameters, no API calls on prefill, rejects embed playlists, duplicate/conflicting IDs, unsafe host/paths, channel livestream without video ID, and unrelated privacy host rather than silently changing its privacy behavior. No analysis/API permission/CSP changes. Three focused new tests (142 total), including no provider network call for deterministic link resolution; plan check actual new publisher presentation without asserting motion or playing unknown audio.

### Dec 31, 08:00–09:00 ET — public playback status and actual silent GIFs

- 08:00 (1.5.53): documented YouTube single-video embed and live-recording links accepted with canonical source and fixed autoplay=0. Utah UWIP archived live meeting and official Google Developers embed showed correct titles/Play; unknown audio not played. Four malformed/ambiguous controls were rejected. No actual motion asserted.
- 08:30 (1.5.53): NASA's first-party Roman telescope animation page https://svs.gsfc.nasa.gov/14075/ identifies the two silent GIFs and their X posts (1719399808123765003 and 1586002486858596352). Both advanced to completion in the official embedded player (6s and 1s); the candle animation visibly changed flame/shadows. No login requested, account status not independently established; ordinary X video motion remains unverified. The NASA Earth Instagram reel CSzbNMyluzg showed a still with no Play. Boston University TikTok 7411550728369507627 showed cover and Play, unknown audio not played. USI TikTok 7138075377909419310 reported unavailable, passive error 1001; the generic top status incorrectly suggested Play. Three nonvideo routes were rejected.
- 09:00 candidate 1.5.54: trusted, current TikTok status takes precedence over iframe load/slow timer text. A late idle/ready report cannot erase an explicit provider error; explicit playing may signal recovery, not independent visible motion. Closing or changing the source resets state. The initial public-player form stays disabled until its module and prefill handlers are ready. Seven primary checklist rows remain, with optional silent GIF and exact original Save evidence (USGS 11,219,441 bytes; NASA 4,189,758 bytes, verified byte-for-byte in previous pass). No automatic media, new access, AI enhancement, or provider commands. Local suite 143/143.

### Dec 31, 09:00–10:00 ET — truthful status, actual original vs rebuild, final test guide

- 09:00 v1.5.54 live: USI TikTok 7138075377909419310 explicitly unavailable (1001). Both top status and passive telemetry agree, no misleading Play advice. Close clears state; Boston University 7411550728369507627 then shows correct cover and Play without stale error. Ready prefills open no iframe. Optional NASA X GIF link previews correct verified account/post, and NASA exact-original route opens with correct source (no playback before manual load). 143 regressions.
- 09:30 v1.5.54 live: USGS Boat near Sacramento exact original saved from authorized-original browser route (11,219,441 bytes; SHA-256 32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76, matches fixed publisher source). Higher Fidelity actual browser export 13,834,855 bytes; SHA-256 b08c7630702b78c9e8370f48040132b30971884e9ab1f7128d62f7427013ef1b. Independently confirmed both H264 1280x720 552 frames, 18.4s duration, silent. App timing delta 0.00 ms (rounded). FFmpeg aligned SSIM across all 552 frames 0.988566; worst frame 369 at 12.267s 0.970061. Same boat/bridge geometry, subtle changes/softening of water ripples and color in matched native pixel crop. Mean absolute RGB difference 3.34/255 full frame, 4.55/255 water crop. Not identity, not an AI or authenticity score. Exact Save remains preferred for eligible authorized sources; rebuild is lossy and not social link downloading.
- Additional live preview checks: Carroll County's government Facebook clip 1099263520258841, City of Pocatello YouTube YkaUyFrUUTo, and Bill Nye TikTok 6808378673318677766 had correct visible title/publisher/Play, no motion verified and unknown audio not played. University Instagram DW6MVDDDbh1 latest embed showed still plus music credit, no Play control (earlier preview included Play). Device checklist synthetic result mapping, actual clipboard equality, Clear and reload (all seven reset) verified; no embedded media or automatic delivery.
- 10:00 v1.5.55 candidate: make the instructions distinguish public embed controls from exact-original controls, describe variable Instagram preview accurately, link optional known boat rebuild comparison and describe actual fidelity observation. Same seven manual results, optional links do not autoplay, no new provider access or inference. Regression suite unchanged except strengthened checklist assertions.
