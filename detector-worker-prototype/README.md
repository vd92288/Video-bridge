# Separate detector trial (research only)

Keep the existing Video Bridge deployment on free Render. This is a separate private worker for the original 634 MB GPTTrace v8 per-frame graph, not a general AI authenticity verdict, face-swap detector or video renderer.

## What is tested
- Exactly eight ordered lossless RGB PNG samples, resized and center-cropped to 448 × 448 from authorized source footage. This deliberately avoids an extra JPEG compression step. Send no URL, sound, source metadata, or original file.
- Pinned original ONNX model with verified SHA-256. Scores are logits, median compared against author's served threshold of 2.0797; no probability of AI.
- One inference at a time, authenticated request, limited body and frame types/count/window. No persistence of inputs. No automatic resubmission. Return a threshold signal, per-frame values, frame hashes, time and peak process memory.
- No claims on face swaps, authenticity, unobserved frames, or video source access. Research scope only; real-user media must not be sent without their deliberate choice and source rights. Not public-ready.

## Local
This source uses Python 3.12. Install pinned requirements, get author's per-frame weights at the pinned revision, set private DETECTOR_TOKEN (generated, 32+ characters), DETECTOR_MODEL_PATH and DETECTOR_THREADS=2. Defaults to loopback and port 8081.
No secret committed, no public port. Test script can be run in the benchmark workspace with the authorized silent Hailuo clip and decoded raw frame indices; it uses a random temporary local token.

## Controlled paid test only after owner expressly approves the charge
Preferred first trial: create a NEW Render web service on a separate branch with root directory detector-worker-prototype, Docker runtime and a 2 CPU / 4 GB compute plan. Do not change the existing free website. 2 GB is too close to observed original model peak before worker overhead, unless this worker is separately proven below that limit. Render lists 4 GB at $85/month but charges service compute prorated to the second; two hours is around $0.23–0.24 compute (calendar-dependent), plus possible build/bandwidth or other fees. Verify checkout and plan before creating. Do not promise an exact hard cap. Generate DETECTOR_TOKEN privately as secret environment variable. Keep test endpoint undistributed. Never embed token in browser JS, source code, logs, or a link. Limit to one instance and one active inference. Perform only authorized test cases, measure actual RSS and latency, and suspend the new service immediately after the trial; verify billing stopped. No recurring paid service or payment without explicit approval.

Alternative: private Google Cloud Run request-based 3–4 GiB, 2 vCPU, concurrency 1, minimum 0, maximum 1, authenticated invocation and no unauthenticated IAM. For preliminary trial use authenticated operator only; keep application bearer private with Cloud Run ID token supplied in X-Serverless-Authorization. This can be cheaper for occasional requests but requires billing setup and budget alerts are not a hard cap. Do not deploy until user approves. Never hand out raw worker access or app credentials.

Sources:
- Model: https://huggingface.co/nakas/gpttrace-video-v8 (CC BY-SA 4.0; attribution "GPTTrace AI-video detector v8" and original ATTRIBUTION.md, included in built container. Model revision 871aa986c6df888d35b6e7747d3d6b5eeac65226.)
- Render: https://render.com/pricing and https://render.com/docs/faq
- Google: https://cloud.google.com/run/pricing and https://docs.cloud.google.com/run/docs/authenticating/service-to-service

## Local verification, 2026-12-31
8/8 integration checks passed: ready, auth rejection, URL rejection, duplicate offset, invalid PNG/JPEG rejection, single concurrency, actual inference using eight matched raw frames, and expected original-model score. Original generated-video control (WasItAIGenerated Frontier 2026-10 public dataset, v36e3c2d971d5, CC BY 4.0 WasItAIGenerated) median logit 2.947690725 (threshold 2.0797), 103.553 seconds on two CPU threads while other benchmark jobs were running, peak RSS 1899.18 MiB. This is a local process measurement, not a hosted service SLO. Docker image has not been built or deployed yet. Pins resolve successfully; no secrets, weights, original clips or frame samples are committed. The larger low-quality benchmark is still in progress and could invalidate a proposed paid trial.
