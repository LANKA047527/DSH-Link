@echo off
node "%~dp0setup.cjs" restore
if errorlevel 1 echo Update failed. Check the message above.
pause
