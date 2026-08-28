@echo off
echo ==================================================
echo Building Wealth Analyser Standalone EXE
echo ==================================================

cd /d "%~dp0"

echo [1/3] Ensuring virtual environment packages are installed...
..\\.venv\\Scripts\\pip install PySide6 matplotlib reportlab pyinstaller

echo [2/3] Compiling standalone executable via PyInstaller...
..\\.venv\\Scripts\\pyinstaller --noconsole --onefile --clean --name="WealthAnalyser" app.py

echo [3/3] Standalone packaging finished.
if exist "dist\\WealthAnalyser.exe" (
    echo.
    echo SUCCESS: Standalone executable created at: dist\WealthAnalyser.exe
    echo You can distribute this executable to any Windows machine.
) else (
    echo.
    echo ERROR: Failed to generate standalone executable. Please check PyInstaller build logs.
)

pause
