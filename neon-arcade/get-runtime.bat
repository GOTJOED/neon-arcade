@echo off
title NEON//ARCADE - fetch portable runtime
cd /d "%~dp0"
echo Run this ONCE on a PC with internet. It downloads a portable Node.js
echo into the runtime folder so the arcade runs on offline PCs with no install.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0get-runtime.ps1" %*
pause
