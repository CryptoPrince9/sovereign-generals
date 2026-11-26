param(
    [string]$ShortcutPath = "C:\Users\aakwa\Desktop\Sovereign Generals.lnk",
    [string]$AppDir = "D:\Antigravity\scratch\afro-arab-generals"
)

$ErrorActionPreference = "Stop"

$parentDir = Split-Path -Parent $ShortcutPath
if ($parentDir -and -not (Test-Path -LiteralPath $parentDir)) {
    New-Item -ItemType Directory -Force -Path $parentDir | Out-Null
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($ShortcutPath)
$shortcut.TargetPath = "$env:WINDIR\System32\cmd.exe"
$shortcut.Arguments = "/c `"$AppDir\launch_app.bat`""
$shortcut.WorkingDirectory = $AppDir
$shortcut.WindowStyle = 7
$shortcut.Description = "Sovereign Generals — Afro-Eurasia & Maritime Live Command"
$shortcut.Save()

Write-Output "Created shortcut: $ShortcutPath -> $($shortcut.TargetPath) $($shortcut.Arguments) (WindowStyle=$($shortcut.WindowStyle))"
