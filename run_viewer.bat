@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo =========================================
echo 小説リーダー (Novel Viewer) を起動します。
echo =========================================
echo ※終了する場合はこの黒い画面を閉じてください。
echo.
start http://localhost:8000
"C:\Users\minoa\miniforge3\python.exe" -m http.server 8000
