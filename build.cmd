@echo off
setlocal
cd /d "%~dp0"
node build.cjs
if errorlevel 1 echo Build failed. See details above.
pause
