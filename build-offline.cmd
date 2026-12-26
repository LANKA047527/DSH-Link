@echo off
setlocal
cd /d "%~dp0"
node build-offline.cjs
if errorlevel 1 exit /b 1
echo DSH-Link-debug.apk verified
