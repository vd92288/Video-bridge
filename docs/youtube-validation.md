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
