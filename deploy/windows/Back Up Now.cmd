@echo off
title Longline: Back Up Now
cd /d "%~dp0"
echo.
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs" backup
goto end
:unpack
echo   Longline is not unpacked yet. Right-click the zip file and choose Extract All.
:end
echo.
pause
