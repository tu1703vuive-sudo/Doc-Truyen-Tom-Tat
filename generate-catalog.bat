@echo off
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel%==0 (
  py tools\generate-catalog.py
) else (
  python tools\generate-catalog.py
)
pause
