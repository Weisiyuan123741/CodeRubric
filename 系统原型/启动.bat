@echo off
chcp 936 >nul
cd /d "%~dp0"
echo ==========================================
echo   码尺 CodeRubric - 智能评分系统
echo   正在启动本地服务 http://127.0.0.1:8765
echo   关闭本窗口即可停止服务
echo ==========================================
echo.
where python >nul 2>nul
if %errorlevel%==0 (
    start "" "http://127.0.0.1:8765/index.html"
    python -m http.server 8765 --bind 127.0.0.1
    goto :eof
)
where py >nul 2>nul
if %errorlevel%==0 (
    start "" "http://127.0.0.1:8765/index.html"
    py -3 -m http.server 8765 --bind 127.0.0.1
    goto :eof
)
echo 未检测到 Python。请直接双击 index.html 用浏览器打开，或安装 Python 后重试。
pause
