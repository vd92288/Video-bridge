@echo off
setlocal
cd /d "%~dp0"
echo Video Bridge 1.4 - local YouTube test
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer was not found. Install it from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
for /f "tokens=1,2 delims=v." %%a in ('node --version') do set NODE_MAJOR=%%a
set NODE_MAJOR=%NODE_MAJOR:~1%
if %NODE_MAJOR% LSS 20 (
  echo Node.js 20 or newer is required. Current version: 
  node --version
  pause
  exit /b 1
)
echo Paste your Gemini API key. It will be used only in this terminal session.
set /p GEMINI_API_KEY=Gemini API key: 
if "%GEMINI_API_KEY%"=="" (
  echo No key entered. You can still start the app, but YouTube analysis will not work.
)
echo.
echo Starting Video Bridge. Keep this window open.
echo Open http://localhost:3000 in your browser.
echo.
npm start
pause
