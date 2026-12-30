@echo off
title Longline: Back Up Now
cd /d "%~dp0"
echo.
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs" backup
goto end
:unpack
echo   Longline couldn't find its bundled Node.js runtime. If you used Setup, run it again to repair the installation.
:end
echo.
pause
