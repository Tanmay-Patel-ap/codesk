@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   Codesk - Build and Dependency Setup
echo ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    goto :fail
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not installed or not in PATH.
    goto :fail
)

echo [1/3] Installing server dependencies...
call npm --prefix server install
if errorlevel 1 goto :fail

echo.
echo [2/3] Installing client dependencies...
call npm --prefix client install
if errorlevel 1 goto :fail

echo.
echo [3/3] Building client production bundle...
call npm --prefix client run build
if errorlevel 1 goto :fail

echo.
echo ==========================================
echo   Build complete! Run run.bat to start.
echo ==========================================
pause
exit /b 0

:fail
echo.
echo [FAILED] Build stopped due to an error above.
pause
exit /b 1
