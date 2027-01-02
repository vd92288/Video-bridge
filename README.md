# Video Bridge 1.5.0 — universal link intake

Video Bridge is an Android-friendly, read-only video analysis workspace. Paste a YouTube, X, TikTok, Facebook, or direct media URL; the app identifies the platform and selects the appropriate available route. It does not post, like, comment, follow, message, record the screen, or use a camera.

## What works in this build\n\n### Universal platform detection\n\nThe server-side `/api/platform` endpoint classifies YouTube, X, TikTok, Facebook/Facebook Watch, and direct-media URLs. Platform detection is not the same as media access: the app reports when an official API or direct media URL is required. This avoids claiming that a page URL was analyzed when no video bytes were actually available.\n

### Public YouTube links — actual video understanding

1. Paste a public YouTube watch, Shorts, youtu.be, live, or embed link.
2. The server validates and normalizes the YouTube URL, then passes it as a video input to Google's Gemini Interactions API video-understanding endpoint (`gemini-3.5-flash-lite`, with one capacity-only `gemini-3.6-flash` fallback). Requests explicitly set `store: false` so Gemini does not retain an interaction record for seven days.
3. Gemini is asked to analyze sampled visual frames at 1 FPS and returns a timestamped, evidence-led report. Audio and speech are not analyzed in this version; rapid actions and tiny details may be missed. Video Bridge does not download, proxy, or store the original YouTube video.
4. Create a temporary ChatGPT review link. It contains Gemini's analysis and the original YouTube URL, not the video file. Paste that review link into ChatGPT to discuss the findings.

Google currently documents YouTube URL input as a preview feature available at no charge. The free tier is limited to 8 hours of YouTube video input per day; only public videos are supported. Preview availability, pricing, model names, and limits may change. See [Gemini video understanding — Pass YouTube URLs](https://aistudio.google.com/docs/video-understanding#youtube).

**Setup required:** add a Gemini API key as the server environment variable `GEMINI_API_KEY`. Create one at [Google AI Studio API keys](https://aistudio.google.com/apikey). The key stays on the server and is never sent to the browser. Users of the deployed site do not need to sign in to YouTube or Google.

### Public X video posts — official API resolution

1. Paste a public X/Twitter post URL.
2. The server calls X's official `GET /2/tweets/{id}` endpoint with `attachments.media_keys` and `media.fields=variants`, using a server-side app-only bearer token.
3. It selects an MP4 variant and sends it through the same protected byte-range proxy for local frame sampling. The user pasting the link does not sign in to X.

**Setup required:** configure `X_BEARER_TOKEN` with an app-only OAuth 2.0 bearer token from the X Developer Console. X currently lists Post reads at **$0.005 per post** under its pay-per-use credit system; repeat reads of the same post are generally deduplicated for 24 hours. Set a spending limit in the console. Costs and access can change. See [X API media variants](https://docs.x.com/x-api/users/get-posts), [app-only bearer tokens](https://docs.x.com/xdks/typescript/reference/overview), and [X API pricing](https://docs.x.com/x-api/getting-started/pricing).

Gemini frame-interpretation requests also set `store: false`. This prevents the Interactions API from retaining those still-frame requests as stored interaction records. Provider-side abuse monitoring and processing still apply under Google's terms.

The X path performs browser-local frame sampling and visual-change triage. After sampling, the user can explicitly ask Gemini to interpret the selected still frames; only those still images and post text are sent to Google, not the original video or audio. Frame interpretation uses the cost-efficient Gemini API model `gemini-3.5-flash-lite`; normal API quotas and pricing apply. Temporary capacity, quota, configuration and connection failures are reported separately without automatic retries.

### Direct video-file URLs

1. Paste a direct public MP4, WebM, MOV/QuickTime, or Ogg video-file URL.
2. The Node server validates the URL, resolves and pins public DNS addresses (including every redirect), and proxies byte-range requests so the browser can seek.
3. The browser decodes and samples frames locally. It ranks visual changes and also includes evenly spaced coverage frames so the review is not limited to one burst of activity.
4. Export timestamp/score JSON or a contact sheet. Optionally ask Gemini to interpret the selected still images, then create a temporary review link containing the frames and interpretation.

## Current support boundary

- **Supported:** public YouTube links through Gemini; X video posts when an app-only X API bearer token is configured; direct public video-file URLs when the origin allows server-side retrieval and the browser can decode the codec.
- **Not yet supported as arbitrary page-URL video retrieval:** TikTok and Facebook *page URLs*. TikTok's documented Display API requires creator authorization and returns metadata/embed links, not an anonymous download endpoint for arbitrary public posts. Instagram oEmbed can embed public content but does not provide a general video-file stream. The app does not scrape pages, bypass logins, or defeat DRM.
- YouTube URL analysis depends on Google's preview service. A public video may still fail if it is region/age restricted, unavailable to Google's processing service, or otherwise inaccessible. Private and unlisted videos are not supported by the YouTube URL input feature.
- Gemini produces a model-generated analysis, not an authenticated record of truth. It can miss details or make mistakes; verify important claims against the original video. Frame interpretation sends only the sampled still images to Google and does not include the video's audio or events between frames; normal Gemini API quotas/pricing may apply.
- X and direct-file pixel-change scores are triage signals only. Gemini can interpret selected still frames when explicitly requested, but it does not receive the original audio or events between frames. These paths do not authenticate footage or prove an event.

## Temporary ChatGPT review links

- Link creation is an explicit user action.
- YouTube review pages contain the Gemini analysis and source link. X/direct-file review pages contain selected still-frame images, timestamps, optional Gemini frame interpretation, and X post text when available.
- Review data is held in memory for up to 30 minutes, is not written to disk, and is cleared by a server restart. Anyone with the unlisted random URL can view it while it exists; do not share sensitive material.
- Video Bridge never stores the original video file. For YouTube, Google Gemini processes the public video from the supplied URL. For direct-file URLs, the server streams the media through to the browser and does not persist it.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm test
```

Set the keys before starting the server (X is optional):

```bash
# macOS / Linux
export GEMINI_API_KEY="your-gemini-key"
# Optional, only if you want X post support:
export X_BEARER_TOKEN="your-x-app-only-token"
npm start
```

```powershell
# Windows PowerShell
$env:GEMINI_API_KEY="your-gemini-key"
# Optional, only if you want X post support:
$env:X_BEARER_TOKEN="your-x-app-only-token"
npm start
```

`.env.example` is a reference only; the server does not automatically load `.env`. Do not commit `.env` or paste your API key into the website's browser console. Open `http://localhost:3000`.

## Deploy without API tokens

A Render Blueprint is included. It deploys the Node web service on Render's Free plan without requiring any API credentials. Follow [DEPLOY-ON-ANDROID.md](DEPLOY-ON-ANDROID.md) for the phone-only GitHub and Render steps.

Without credentials, the site itself, platform detection, and eligible direct-video URL workflow can run. YouTube analysis requires `GEMINI_API_KEY`; X video resolution requires `X_BEARER_TOKEN` and may incur X API charges. Neither credential is requested by this no-token deployment package.

Render Free services sleep after 15 minutes idle and may take about a minute to wake. They can restart, clearing temporary in-memory review links. Treat free hosting as a prototype/test environment for video proxying. See [Render free-service limits](https://render.com/docs/free).

## Privacy and security notes

- Gemini Interactions API calls use `store: false` for both YouTube video analysis and selected-frame interpretation. This opts out of the API's default stored-interaction retention; it does not override Google's general service, safety, or abuse-monitoring policies.

- No camera, microphone, screen capture, or local-file import is requested.
- The Gemini API key and optional X bearer token are server-side only. Public YouTube URLs are sent to Google Gemini for video understanding; X post URLs are sent to the X API to resolve their media variants. If the user explicitly asks for frame interpretation, selected still images are sent to Gemini; the original video is not.
- The original video is not downloaded or written to Video Bridge storage.
- The direct-file proxy blocks private/non-public IP ranges, pins DNS resolution to prevent DNS-rebinding SSRF, revalidates every redirect, limits stream size, and rate-limits proxy requests.
- Review-link creation is an explicit action. It stores either selected still-frame images or a text analysis report for up to 30 minutes. The random URL is unlisted, not access-controlled.

## Tests and verification

`npm test` covers URL validation, public-IP filtering, byte-range streaming, YouTube and X URL normalization, official X media-variant selection, Gemini YouTube and frame-analysis request construction, server routes, and temporary review-link creation. The server and browser JavaScript are syntax-checked with Node.

The direct-file byte-range proxy was smoke-tested against a generated MP4 fixture in an isolated local test copy. This environment has no outbound DNS/network access. The installed headless Chromium is blocked by the environment's browser policy when navigating to the local app, so a real browser/Android playback test and a live Gemini API call have **not** yet been completed.

## 1.5.0 changes

- Added server-side platform detection for YouTube, X, TikTok, Facebook/Facebook Watch, and direct media URLs.
- Updated the phone UI to recognize TikTok and Facebook links and explain the exact access boundary instead of treating them as unknown links.
- Kept the architecture read-only: no likes, comments, follows, posting, messaging, screen capture, or login scraping.
- Bumped the PWA service-worker cache so installed phones fetch the updated app shell.
- Added regression tests for platform classification.

### Publisher-link reconstruction trial

`/rebuild-link.html` expands the existing two frame-rebuild fixtures to qualifying short, silent NASA and USGS source links. The source is checksum-verified before local encoding, including explicit publisher rendition selection where required. The browser independently decodes the new MP4 (or WebM if H.264 encoding is unavailable) and checks frame count, timing, and duration before the download becomes available. Current limits: 40 MB and 45 seconds for verified publisher inputs, 15 MB and 30 seconds for reviewed social inputs, up to 1080p-sized dimensions, 1,800 frames, and 25 MB output. This is a lossy encode, not the original file, and social media embeds do not provide access to their source frames. This trial is not a claim of arbitrary social-video download support.

### Social creator reconstruction pilot (disabled until approved)

The same link-only rebuild workspace can recognize full X, Facebook, YouTube and TikTok post URLs. For supported Facebook and TikTok shared-link formats, the user can explicitly resolve the link to a full public post via bounded, unauthenticated HEAD redirects within the same platform. The normalized post is shown before the user separately requests source eligibility and rebuilding. Normalization does not access video media or grant reconstruction permission. X and Facebook have experimental **creator-authorized** source adapters. No arbitrary public-post download access is assumed. The deployment administrator must register the exact permitted silent clips and confirm both creator rights and platform authorization before enabling any API request. Both adapters validate returned post/video owner identity; X additionally verifies the attached media key, and both enforce an official CDN hostname, a stable version, silent MP4 metadata, 30-second duration, and 15 MB input cap before full media transfer. The browser then generates a new verified video. This is not a claim of verified live provider access.

- `SOCIAL_REBUILD_APPROVED`: JSON object such as `{"x":["123456789"],"facebook":["987654321"]}` containing only explicitly approved silent videos. Never register content without rights and platform permission.
- X: requires `X_BEARER_TOKEN`, `X_REBUILD_CREATOR_ID`, `SOCIAL_REBUILD_ENABLE_X=true`, and `SOCIAL_REBUILD_X_DAILY_MAX` (1–10). This process-local test counter resets on restart; set a hard credit limit in the provider console before enabling. The separate legacy X analysis route also requires `X_API_ENABLE_ANALYSIS=true`.
- Facebook: requires `FACEBOOK_PAGE_ACCESS_TOKEN`, `FACEBOOK_REBUILD_PAGE_ID`, and `FACEBOOK_GRAPH_VERSION` (explicit supported Graph API version). Use an authorized Page access token and an approved video ID.
- YouTube and TikTok stay playback/metadata-only in this pilot: no official source-file export is enabled for those links.
- Tokens are server-side. No credentials or provider media URLs are returned to the browser. No API calls are made for unregistered posts or disabled configurations.

An alternative for all four social platforms is a **creator-registered original**: `SOCIAL_REBUILD_SOURCES` maps a provider and exact approved post ID to `{"url":"https://creator-owned.example/original.mp4","sha256":"<verified 64-character lowercase SHA-256>"}`; `SOCIAL_REBUILD_SOURCE_HOSTS` contains the exact administrator-approved creator hostnames. Only independently hosted, rights-cleared, silent source files are permitted. Social CDN links, redirects, unregistered IDs, and changing hashes are rejected. This route does not call the social API, and viewers can submit one social post link after its creator source has been registered. The association is established by creator registration, not independent comparison with the platform's embedded player.

### Verified WebM reconstruction
The rebuild page accepts existing strictly verified Commons creator-uploaded CC0 silent WebM sources (up to 15 MB and 30 seconds). The original Commons permission and transfer checks remain unchanged. A narrow independent fixed-cadence VP8/VP9 parser verifies every presentation timestamp before encoding; unknown, multi-track, laced or ambiguous timing is refused. The separate WebM demo uses a generated, video-only moving square with a pinned hash and requires an explicit click. It is not a Facebook clip or a new social source permission.

### Optional one-time synthetic Facebook pilot (disabled by default)
The pilot master is the original synthetic 3.6-second silent test clip that Video Bridge supplied, not a retrieved Facebook file. A cooperating poster may publish that exact clip publicly without adding audio. The administrator must verify the precise post, creator consent, platform permission, and master association before enabling it. `node scripts/pilot-intake.mjs private-review.json current-approvals.json` prepares a draft, preserves the existing approved post lists, and verifies the in-memory master. It cannot establish rights or source equality on its own, and does not alter environment variables or communicate externally. The review manifest requires postUrl, reviewedByAdmin, creatorPermissionConfirmed, platformPermissionConfirmed, postedExactClipConfirmed, and a private rightsEvidenceRef; keep these evidence records private. Merge a verified review into staging configuration only after review. Both matching exact Facebook ID and separately approved ID are mandatory. No arbitrary file paths, no automatic registrations, no social-media media request. The Facebook player rendition is not independently compared.
