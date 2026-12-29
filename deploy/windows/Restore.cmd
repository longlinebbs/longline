@echo off
title Longline: Restore
cd /d "%~dp0"
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs" restore %1
goto end
:unpack
echo.
echo   Longline is not unpacked yet. Right-click the zip file and choose Extract All.
:end
echo.
pause
