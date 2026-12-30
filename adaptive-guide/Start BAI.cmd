@echo off
cd /d "%~dp0"
py -3 -B start.py
if errorlevel 1 pause
