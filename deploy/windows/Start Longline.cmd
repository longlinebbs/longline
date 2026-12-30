@echo off
title Longline BBS
cd /d "%~dp0"
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs"
goto :eof
:unpack
echo.
echo   Longline couldn't find its bundled Node.js runtime. If you used Setup, run it again to repair the installation.
echo   If you have the zip file, right-click it, choose Extract All, and start Longline from the new folder.
echo.
pause
