@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   Codesk - Starting Local Dev Servers
echo ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    pause
    exit /b 1
)

if not exist "server\node_modules" (
    echo [INFO] server\node_modules not found. Installing server dependencies...
    call npm --prefix server install
    if errorlevel 1 (
        echo [ERROR] Failed to install server dependencies.
        pause
        exit /b 1
    )
)

if not exist "client\node_modules" (
    echo [INFO] client\node_modules not found. Installing client dependencies...
    call npm --prefix client install
    if errorlevel 1 (
        echo [ERROR] Failed to install client dependencies.
        pause
        exit /b 1
    )
)

if not exist "server\.env" (
    echo PORT=3001> "server\.env"
    echo [INFO] Created default server\.env with PORT=3001
)

echo Launching Express backend on http://localhost:3001 ...
start "Codesk Server (3001)" /D "%~dp0" cmd /k npm --prefix server run dev

echo Launching Vite frontend on http://localhost:5173 ...
start "Codesk Client (5173)" /D "%~dp0" cmd /k npm --prefix client run dev

echo Waiting for servers to start...
timeout /t 3 /nobreak >nul

echo Opening http://localhost:5173 in your browser...
start "" http://localhost:5173

echo.
echo ==========================================
echo   Codesk is running!
echo   Frontend : http://localhost:5173
echo   Backend  : http://localhost:3001/api/status
echo   Close the two opened server windows to stop.
echo ==========================================
pause
exit /b 0
