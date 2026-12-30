@echo off
title Longline: Restore
cd /d "%~dp0"
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs" restore %1
goto end
:unpack
echo.
echo   Longline couldn't find its bundled Node.js runtime. If you used Setup, run it again to repair the installation.
:end
echo.
pause
