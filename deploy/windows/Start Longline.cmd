@echo off
title Longline BBS
cd /d "%~dp0"
if not exist "node\node.exe" goto unpack
"node\node.exe" --disable-warning=ExperimentalWarning "program\bin\windows.mjs"
goto :eof
:unpack
echo.
echo   Longline is not unpacked yet.
echo   Close this window, right-click the zip file, choose Extract All, and start it from the new folder.
echo.
pause
