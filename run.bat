@echo off
cd /d "%~dp0"
if "%WAREHOUSE_ADMIN_PASSWORD%"=="" set WAREHOUSE_ADMIN_PASSWORD=warehouse-demo
python -m pip install -r requirements.txt
python app.py
pause
