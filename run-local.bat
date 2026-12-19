@echo off
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel%==0 (
  start "" http://localhost:8080
  py -m http.server 8080
) else (
  where python >nul 2>&1
  if errorlevel 1 (
    echo Please install Python 3 first.
    pause
    exit /b 1
  )
  start "" http://localhost:8080
  python -m http.server 8080
)
pause
