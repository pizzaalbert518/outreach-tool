@echo off
cd /d "%~dp0"
node src\cli.js run --limit 3 --send
