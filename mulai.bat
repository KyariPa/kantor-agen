@echo off
rem Kantor Agen: klik dua kali. Cek kebutuhan (pasang.py), nyalakan server, buka browser.
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py
where %PY% >nul 2>nul
if errorlevel 1 (
  echo Python belum terpasang. Pasang Python 3.9+ dari https://www.python.org/downloads/ ^(centang "Add to PATH"^) lalu jalankan lagi.
  pause
  exit /b 1
)
%PY% mulai.py
if errorlevel 1 pause
timeout /t 5 >nul
