@echo off
rem The longline command, for a Command Prompt in this folder: longline help says what it can do.
rem Alone, as when it is double-clicked, it starts the board.
if "%~1"=="" (if exist "%~dp0Longline.exe" (start "" "%~dp0Longline.exe") else ("%~dp0Start Longline.cmd")) else ("%~dp0node\node.exe" --disable-warning=ExperimentalWarning "%~dp0program\bin\windows.mjs" %*)
