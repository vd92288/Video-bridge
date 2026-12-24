# Video Bridge 1.4.1

## Fixes
- Gemini Interactions API requests for YouTube video analysis and selected-frame interpretation now explicitly set `store: false`. This opts out of default stored-interaction retention.
- Bumped the service-worker cache key so existing installed PWAs fetch the updated application shell after deployment.
- Updated app and health endpoint version to 1.4.1.
- Added regression assertions that both Gemini request paths remain stateless.

## Verification
- 22/22 automated tests pass.
- Node syntax checks pass for server, browser app, and service worker.
- All 29 unique JavaScript DOM ID references resolve to existing HTML elements.
- PWA manifest parses and both declared icons exist.
- Local server smoke test passes: health endpoint, HTML route, and JavaScript route respond successfully.

## Still requires external verification
- A real Gemini API key and successful live YouTube analysis.
- A deployed HTTPS host and end-to-end test on the user's Samsung Fold 4.
