@echo off
rem Starts Steam Big Picture with the daisywheel keyboard.
rem Leave the window that opens running (you can minimise it).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0inject.ps1" -Launch -Watch
