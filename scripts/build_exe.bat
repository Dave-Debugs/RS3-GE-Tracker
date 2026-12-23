@echo off
cd /d "%~dp0..\frontend"
call npm run build

cd /d "%~dp0..\backend"
python -m PyInstaller RS3Tracker.spec --noconfirm

cd /d "%~dp0.."
if exist "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" (
    "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" installer\RS3-GE-Tracker.iss
) else (
    iscc installer\RS3-GE-Tracker.iss
)

powershell -NoProfile -Command "$s=(Get-FileHash 'installer\RS3-GE-Tracker-Setup-2.1.exe' -Algorithm SHA256).Hash.ToLower(); $e=(Get-FileHash 'backend\dist\RS3Tracker.exe' -Algorithm SHA256).Hash.ToLower(); \"$s  RS3-GE-Tracker-Setup-2.1.exe`r`n$e  RS3Tracker.exe\" | Set-Content -Path 'installer\checksum.txt' -Encoding ascii"
echo Updated installer\checksum.txt
