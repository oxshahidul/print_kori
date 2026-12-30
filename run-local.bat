@echo off
setlocal
title PrintKori - Local Launcher
cd /d "%~dp0"

echo ============================================
echo   PrintKori - Local Launcher
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 goto NONODE

if not exist node_modules goto INSTALL
goto RUN

:INSTALL
echo Prothom bar setup: dependencies install hocche, ektu somoy lagbe...
call npm.cmd install
if errorlevel 1 goto FAILINSTALL
echo.

:RUN
echo Database      : PostgreSQL :5432 (embedded, backend/.pgdata)
echo Backend  API  : http://localhost:8787
echo Frontend Web  : http://localhost:5173
echo.
echo Tin ta alada window khulche - Database, Backend ar Frontend.
echo Browser e http://localhost:5173 open korun.
echo.
echo Bondho korte chaile Backend / Frontend window gulo bandho korun.
echo.

start "PrintKori DB :5432" cmd /k "npm.cmd run db:local"
ping 127.0.0.1 -n 3 >nul
start "PrintKori Backend :8787" cmd /k "npm.cmd run server"
ping 127.0.0.1 -n 3 >nul
start "PrintKori Frontend :5173" cmd /k "npm.cmd run dev"

echo.
echo Servers start hoyeche.
echo Ei launcher window ta bondho kore dileo servers cholte thakbe.
echo.
pause
exit /b 0

:NONODE
echo [ERROR] Node.js pawa jayni.
echo https://nodejs.org theke Node.js 18 ba tar beshi version install kore abar double-click korun.
pause
exit /b 1

:FAILINSTALL
echo [ERROR] npm install hoyni.
echo Internet connection check kore abar try korun.
pause
exit /b 1
