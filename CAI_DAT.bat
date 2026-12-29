@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==================================================
echo   AUTO STUDIO - CAI DAT TU DONG (FREE 100%%)
echo ==================================================
echo.

where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Chua thay Python tren may. Dang thu cai Python 3.11 bang winget...
    winget install -e --id Python.Python.3.11 --accept-package-agreements --accept-source-agreements
    echo [!] Hay dong cua so nay va chay lai CAI_DAT.bat sau khi cai xong Python.
    pause
    exit /b 1
)

if not exist "venv\Scripts\python.exe" (
    echo [1/4] Dang tao moi truong ao (venv)...
    python -m venv venv
)

echo [2/4] Dang nang cap pip...
"venv\Scripts\python.exe" -m pip install --upgrade pip -q

echo [3/4] Dang kiem tra card do hoa NVIDIA GPU...
nvidia-smi >nul 2>&1
if %errorlevel% equ 0 (
    echo     -> Phat hien NVIDIA GPU! Dang cai PyTorch CUDA 12.4...
    "venv\Scripts\pip.exe" install torch torchaudio --index-url https://download.pytorch.org/whl/cu124
) else (
    echo     -> Khong thay NVIDIA GPU. Dang cai PyTorch CPU...
    "venv\Scripts\pip.exe" install torch torchaudio
)

echo     -> Dang cai thu vien AI giong noi...
"venv\Scripts\pip.exe" install -r requirements.txt

echo [4/4] Dang tai model F5-TTS tieng Viet (~1.35GB, chi tai 1 lan)...
"venv\Scripts\python.exe" -c "import shutil; from pathlib import Path; from huggingface_hub import hf_hub_download; dst = Path('models/f5_vi'); dst.mkdir(parents=True, exist_ok=True); (dst / 'vocab.txt').is_file() or shutil.copy2(hf_hub_download('hynt/F5-TTS-Vietnamese-ViVoice', 'config.json'), dst / 'vocab.txt'); (dst / 'model_last.pt').is_file() or shutil.copy2(hf_hub_download('hynt/F5-TTS-Vietnamese-ViVoice', 'model_last.pt'), dst / 'model_last.pt'); print('Model san sang!')"

echo.
echo ==================================================
echo   CAI DAT THANH CONG!
echo   Tu gio chi can bam dup MO_TOOL.bat de su dung.
echo ==================================================
pause
