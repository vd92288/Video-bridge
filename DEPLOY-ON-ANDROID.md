# Put Video Bridge online from your Android phone (free, no API tokens)

This package is prepared for Render's free Node.js web service. It deliberately does **not** ask Render for Gemini or X credentials, so the first deployment can be created without API tokens or a credit card.

## 1. Create a GitHub repository

1. Open https://github.com/new in your phone browser and sign in (or create a free GitHub account).
2. Repository name: `video-bridge`.
3. Choose **Public** (simplest for the free Render workflow).
4. Leave **Add a README**, `.gitignore`, and license unchecked because this package already contains those files.
5. Tap **Create repository**.

## 2. Put the project files in GitHub

GitHub's web uploader works best in a browser with **Desktop site** enabled:

1. On the empty repository page, choose **Add file → Upload files**.
2. Extract this ZIP on your phone first, using Samsung My Files → Downloads → ZIP → Extract. Open the extracted `video-bridge-v1` folder.
3. Upload the *contents* of that folder to the repository root. Keep the `public` and `test` folders intact; do not upload the outer `video-bridge-v1` folder as an extra nesting level.
4. Commit the upload to the `main` branch.

If the GitHub mobile page does not let you select the folder contents while preserving `public/` and `test/`, use GitHub in Chrome with **Desktop site** enabled. Do not upload only `server.js`; the full folder structure is required.

## 3. Deploy it on Render

1. Open https://dashboard.render.com/ and sign up or sign in.
2. Choose **New → Blueprint**.
3. Connect GitHub and select the `video-bridge` repository.
4. Render should detect the root `render.yaml`. Review the service: `video-bridge`, Node runtime, **Free** plan.
5. Choose **Deploy Blueprint**. No environment variables or API tokens are required for this initial deployment.
6. When the deploy finishes, open the service's `https://...onrender.com` address. The app's health endpoint is `/api/health`.

## What works without tokens

- The site itself starts and the Android-friendly PWA interface loads.
- It can identify supported link types.
- Direct public video-file URLs can use the local browser frame-sampling workflow when the origin permits access and the browser supports the video format.

## What does not work without tokens

- YouTube URL analysis requires a Gemini API key (`GEMINI_API_KEY`).
- X post video resolution requires an X app-only bearer token (`X_BEARER_TOKEN`), and X API access may cost money.
- TikTok and Facebook page URLs are identified but are not anonymously fetched as video files by this build.

Do not enter API keys into the browser page, GitHub files, or this repository. If credentials are ever added later, add them only as private environment variables in the Render dashboard.

## Free-hosting limitations

Render free web services sleep after 15 minutes without traffic and may take about a minute to wake. They can restart, and in-memory temporary review links are cleared by restarts. Treat this as a prototype/test host, not permanent storage.
