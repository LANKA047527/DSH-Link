@echo off
setlocal
cd /d "%~dp0"
node install-apk.cjs %*
if errorlevel 1 echo Installation did not complete.
pause
