@echo off
cd /d "%~dp0"
echo Dang khoi dong Auto Studio (RTX GPU Local TTS) tai http://127.0.0.1:8765 ...
if exist "%~dp0venv\Scripts\python.exe" (
  "%~dp0venv\Scripts\python.exe" server.py
) else (
  python server.py
)
pause
