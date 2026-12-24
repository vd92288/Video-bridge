#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required: https://nodejs.org/"
  exit 1
fi
node -e 'const major=Number(process.versions.node.split(".")[0]); if(major<20){console.error("Node.js 20 or newer is required. Current:",process.versions.node);process.exit(1)}'
echo "Video Bridge 1.4 - local YouTube test"
read -rsp "Gemini API key (input hidden): " GEMINI_API_KEY
echo
export GEMINI_API_KEY
 echo "Starting Video Bridge. Keep this terminal open."
echo "Open http://localhost:3000 in your browser."
npm start
