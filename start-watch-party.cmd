@echo off
setlocal
cd /d "%~dp0p2p-watch-party" || exit /b 1
where.exe node.exe >nul 2>&1 || goto neednode
where.exe npm.cmd >nul 2>&1 || goto neednode
if not exist "package-lock.json" goto failed
if not exist "node_modules\.package-lock.json" (
    echo Installing locked project dependencies for the first run...
    call npm.cmd ci --no-fund
    if errorlevel 1 goto failed
)
node -e "require('express');require('ws');const db=new (require('better-sqlite3'))(':memory:');db.close()"
if errorlevel 1 goto failed
if /i "%~1"=="--check" (
    call npm.cmd run check
    if errorlevel 1 exit /b 1
    call npm.cmd run smoke
    if errorlevel 1 exit /b 1
    exit /b 0
)
if not defined PORT set "PORT=3000"
echo Open http://localhost:%PORT% after the server starts. Press Ctrl+C to stop.
node server.js
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Install Node.js with npm. See START_HERE.md.
goto waiterror
:failed
echo Startup failed. Check the error above and START_HERE.md.
:waiterror
if /i not "%~1"=="--check" pause
exit /b 1
