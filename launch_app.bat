@echo off
setlocal EnableExtensions

set "APP_DIR=D:\Antigravity\scratch\afro-arab-generals"
if not exist "%APP_DIR%\server\app.py" (
    set "APP_DIR=%~dp0"
    if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
)

set "PATH=%USERPROFILE%\.local\bin;%PATH%"
cd /d "%APP_DIR%"

powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { if ($c.ConnectAsync('127.0.0.1', 8765).Wait(300) -and $c.Connected) { exit 0 } else { exit 1 } } catch { exit 1 } finally { $c.Dispose() }"
if errorlevel 1 (
    powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath 'uv' -ArgumentList 'run','uvicorn','server.app:create_app','--factory','--host','127.0.0.1','--port','8765' -WorkingDirectory '%APP_DIR%' -WindowStyle Hidden"
    powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(15); while ((Get-Date) -lt $deadline) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8765/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 400 }; exit 1"
)

set "CHROME_EXE=C:\Program Files\Google\Chrome\Application\chrome.exe"
if exist "%CHROME_EXE%" (
    start "" "%CHROME_EXE%" --app=http://127.0.0.1:8765
) else (
    start "" "http://127.0.0.1:8765"
)

endlocal
