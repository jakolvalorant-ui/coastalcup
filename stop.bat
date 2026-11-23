@echo off
setlocal EnableExtensions

:: ============================================================================
::  Coastal Cup POS - Stop all launcher-managed services
:: ============================================================================

chcp 65001 >nul 2>&1
cd /d "%~dp0"

set "ROOT=%CD%"
set "LAUNCHER=%ROOT%\scripts\launcher\Launch.ps1"

if not exist "%LAUNCHER%" (
    echo.
    echo   [ERROR] Launcher script not found: %LAUNCHER%
    echo.
    pause
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%LAUNCHER%" -Stop
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo   Shutdown encountered issues. Exit code: %EXIT_CODE%
    pause
)

exit /b %EXIT_CODE%
