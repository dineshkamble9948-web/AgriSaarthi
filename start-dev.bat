@echo off
title AgriSaarthi Dev Starter
echo ========================================================
echo       Starting AgriSaarthi Local Development Server
echo ========================================================
echo.

echo [1/3] Starting Backend Server (Port 5000)...
start "AgriSaarthi Backend" cmd /k "cd backend && npm run dev"

echo [2/3] Starting Frontend Dev Server (Port 5173)...
start "AgriSaarthi Frontend" cmd /k "cd frontend && npm run dev"

echo [3/3] Opening AgriSaarthi in your browser...
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo ========================================================
echo  AgriSaarthi is running!
echo  - Frontend: http://localhost:5173
echo  - Backend:  http://localhost:5000
echo.
echo  To stop the servers, close the opened terminal windows.
echo ========================================================
pause
