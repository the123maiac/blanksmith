@echo off
REM Start the local server and open BLANKSMITH in the default browser.
cd /d "%~dp0"
start "" http://localhost:8123
node serve.mjs
