@echo off
rem double-click: serve this folder and open the page
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (py -3 serve.py) else (python serve.py)
if errorlevel 1 pause
