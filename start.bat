@echo off
setlocal EnableExtensions EnableDelayedExpansion

:: ============================================================================
::  Coastal Cup POS - One-Click System Launcher
::
::  Verifies dependencies, initializes the data store, starts the backend API
::  and frontend app in sequence, validates ports/health, and monitors services.
::
::  Usage:
::    start.bat                  Start all services (development mode)
::    start.bat --production     Build frontend and run in production preview
::    start.bat --force          Stop conflicting processes and restart fresh
::    start.bat --no-browser     Start without opening the browser
::    start.bat --skip-install   Skip npm install even if node_modules missing
::    start.bat --stop           Shut down all launcher-managed services
::    start.bat --help           Show this help
::
::  See stop.bat for a dedicated shutdown command.
:: ============================================================================

chcp 65001 >nul 2>&1
cd /d "%~dp0"

set "ROOT=%CD%"
set "LAUNCHER=%ROOT%\scripts\launcher\Launch.ps1"
set "PS_ARGS="
set "SHOW_HELP=0"

:: --- Parse command-line flags ---
:parse_args
if "%~1"=="" goto done_parse

if /i "%~1"=="--help" goto show_help
if /i "%~1"=="-h" goto show_help
if /i "%~1"=="/?" goto show_help
if /i "%~1"=="--?" goto show_help

if /i "%~1"=="--stop" set "PS_ARGS=!PS_ARGS! -Stop" & shift & goto parse_args
if /i "%~1"=="-stop" set "PS_ARGS=!PS_ARGS! -Stop" & shift & goto parse_args
if /i "%~1"=="--force" set "PS_ARGS=!PS_ARGS! -Force" & shift & goto parse_args
if /i "%~1"=="-force" set "PS_ARGS=!PS_ARGS! -Force" & shift & goto parse_args
if /i "%~1"=="--production" set "PS_ARGS=!PS_ARGS! -Production" & shift & goto parse_args
if /i "%~1"=="-production" set "PS_ARGS=!PS_ARGS! -Production" & shift & goto parse_args
if /i "%~1"=="--prod" set "PS_ARGS=!PS_ARGS! -Production" & shift & goto parse_args
if /i "%~1"=="--no-browser" set "PS_ARGS=!PS_ARGS! -NoBrowser" & shift & goto parse_args
if /i "%~1"=="--skip-install" set "PS_ARGS=!PS_ARGS! -SkipInstall" & shift & goto parse_args

echo.
echo   [ERROR] Unknown option: %~1
echo   Run start.bat --help for usage.
echo.
set "EXIT_CODE=1"
goto finish

:show_help
echo.
echo   Coastal Cup POS - start.bat
echo   ===========================
echo.
echo   One-click launcher for local deployment. Automatically:
echo     - Verifies Node.js, npm, and project structure
echo     - Creates .env files from examples when missing
echo     - Installs npm dependencies when needed
echo     - Initializes the database (local JSON or Supabase)
echo     - Checks ports 5000 (API) and 5173/4173 (frontend)
echo     - Starts backend, then frontend, with health validation
echo     - Opens the app in your browser and monitors services
echo.
echo   Options:
echo     (none)            Start in development mode
echo     --production      Build and serve production frontend preview
echo     --force           Stop existing/conflicting services and restart
echo     --no-browser      Do not open the browser automatically
echo     --skip-install    Skip npm install step
echo     --stop            Shut down all launcher-managed services
echo     --help            Show this help
echo.
echo   Troubleshooting:
echo     - Backend failed:  check logs\backend-service.log
echo     - Frontend failed: check logs\frontend-service.log
echo     - Full startup log: logs\startup-*.log
echo     - Stop services:     stop.bat  or  start.bat --stop
echo     - Default admin:     admin@coastalcup.com / admin123  (local mode)
echo.
set "EXIT_CODE=0"
goto finish

:done_parse

:: --- Pre-flight: PowerShell availability ---
where powershell >nul 2>&1
if errorlevel 1 (
    echo.
    echo   [ERROR] PowerShell is required but was not found in PATH.
    echo   Install PowerShell or run scripts\launcher\Launch.ps1 manually.
    echo.
    set "EXIT_CODE=1"
    goto finish
)

:: --- Pre-flight: launcher script exists ---
if not exist "%LAUNCHER%" (
    echo.
    echo   [ERROR] Launcher script not found:
    echo   %LAUNCHER%
    echo.
    echo   Restore scripts\launcher\ from the project repository or backup.
    echo.
    set "EXIT_CODE=1"
    goto finish
)

:: --- Delegate to PowerShell orchestrator (colored output, validation, services) ---
powershell -NoProfile -ExecutionPolicy Bypass -File "%LAUNCHER%" %PS_ARGS%
set "EXIT_CODE=%ERRORLEVEL%"

:finish
if not "%EXIT_CODE%"=="0" (
    echo.
    echo   Startup did not complete successfully. Exit code: %EXIT_CODE%
    echo   Review the messages above and logs in the logs\ folder.
    echo.
    pause
)
exit /b %EXIT_CODE%
