@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0Abasto.exe" (
  echo Extrae todo el ZIP en una carpeta antes de iniciar Abasto.
  pause
  exit /b 1
)
"%~dp0Abasto.exe" --open
if errorlevel 1 (
  echo Revisa que SQL Server Express LocalDB este instalado y que el puerto 5294 este libre.
  pause
  exit /b 1
)
