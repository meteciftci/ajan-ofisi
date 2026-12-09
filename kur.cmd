@echo off
rem Ajan Ofisi kurulumu: Windows
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. 20 veya ustunu kur: https://nodejs.org
  pause
  exit /b 1
)
node kur.mjs
pause
