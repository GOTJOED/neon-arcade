@echo off
title NEON//ARCADE server
cd /d "%~dp0"
set "NODE="

rem 1) Bundled portable runtime (no install needed)
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" if exist "runtime\win-arm64\node.exe" set "NODE=runtime\win-arm64\node.exe"
if not defined NODE if exist "runtime\win-x64\node.exe" set "NODE=runtime\win-x64\node.exe"

rem 2) Fall back to a system-wide Node.js if one happens to be installed
if not defined NODE (
  where node >nul 2>nul && set "NODE=node"
)

if not defined NODE (
  echo.
  echo  No Node runtime found.
  echo  The portable runtime is missing from runtime\win-x64\node.exe
  echo.
  echo  Fix: on any PC WITH internet, run get-runtime.bat once,
  echo  then copy this whole folder to the offline PCs.
  echo.
  pause
  exit /b 1
)

set "PORT="
set /p PORT=Port to run on [7500]: 
if "%PORT%"=="" set PORT=7500
"%NODE%" server.js %PORT%
pause
