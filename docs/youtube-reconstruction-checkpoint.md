# Verified YouTube counterpart reconstruction checkpoint — 2027-01-01 (ET)

**Status: all automated checks passed for the reviewed, silent publisher counterpart pilot.** This is an isolated trial, not a production release, unrestricted YouTube download support, or a Samsung Galaxy Fold 4 device certification.

## Verification record

Runtime commit: `090f4b51f9cc3dae04c8d15a98fceb465a984d55`. [GitHub Actions run 53223726830](https://github.com/vd92288/Video-bridge/actions/runs/53223726830): all three jobs passed. A subsequent local re-run of the same runtime checks passed 279/279 Node regressions and 4/4 Python lossless-proof tests.

| YouTube link format | Reference geometry | Decoded frames | Browser SSIM | Browser new MP4 (bytes) | Offline exact frame SHA-256 match | Offline new MP4 (bytes) |
|---|---|---:|---:|---:|---:|---:|
| Watch | 1280×720 | 317 | 0.970656 | 4,114,429 | 317/317 | 22,343,217 |
| Short share | 1080×1080 | 450 | 0.992056 | 1,492,786 | 450/450 | 5,574,029 |
| Shorts | 1080×1920 | 720 | 0.991948 | 17,520,289 | 720/720 | 107,055,486 |

Browser tests ran in mobile-emulated Chromium. Each exported file had a different container byte sequence, preserved the decoded frame count and dimensions, was independently re-decoded, and passed the per-frame visual guard. Actual source/output timing and full-resolution SSIM were checked independently. Unsupported IDs did not offer a download. The separate NASA creator-registration smoke case also passed (266 frames, SSIM 0.978693).

The **offline** verifier uses local, explicitly authorized silent MP4 test inputs and an independently created H.264 lossless encode. The decoded YUV420P frame SHA-256 hashes, presentation times and durations matched for all 1,487 real catalog frames (zero timing difference); output container hashes differed. The generated 108-frame synthetic test and rejection tests also passed. Lossless proofs are temporary test files, not the browser exports: the desktop H.264 High 4:4:4 Predictive profile has not been tested on the Fold 4, and the portrait proof exceeds the browser's 25 MB output cap.

## Release scope / fail-closed contract

- Only the three reviewed catalog IDs, or independently registered rights-cleared silent sources satisfying the existing gates, are eligible for reconstruction. The catalog stores the source version, SHA-256, size, dimensions and credit. The application never extracts the YouTube stream. The independently hosted publisher counterpart is not proven to equal the actual YouTube rendition.
- Standard identity-content-encoding and conditional requests are required. A wrong version, missing/invalid metadata, rejected HTTP request (including 412), wrong checksum, audio-bearing input, incomplete or failed encoding, or output verification failure must not expose a new export. No retry with a weakened version check.
- No original-file download is offered by this reconstruction interface. Browser output is a new, **lossy** silent encoding; exact-pixel proof is separate and offline.
- No paid API calls were used in this test. Deployment, real-device playback and arbitrary-link support are not certified by the result.

## Repeat

```sh
npm test
python scripts/test-lossless-reconstruction.py
```

The branch's `rebuild-browser-trial.yml` additionally runs metadata-only diagnostics, a standalone browser smoke suite, the registered publisher test, and the three reviewed YouTube counterpart browser/FFmpeg tests. No video artifacts are published. See the README for scope and the catalog for attribution.
