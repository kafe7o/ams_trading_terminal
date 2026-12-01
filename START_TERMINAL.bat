@echo off
chcp 65001 >nul
title AMS терминал
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js липсва. Инсталирай го от https://nodejs.org и пусни пак.
  pause
  exit /b
)
rem ако вече върви стар терминал, спираме го, за да тръгне новата версия
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /r /c:"TCP  *127.0.0.1:8787 "') do taskkill /PID %%a /F >nul 2>nul
timeout /t 1 >nul
start "" cmd /c "timeout /t 2 >nul & start http://localhost:8787"
echo AMS терминал върви на http://localhost:8787 . Затвори този прозорец, за да го спреш.
node server.js
pause
