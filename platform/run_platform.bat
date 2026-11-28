@echo off
echo Starting Aether Project Command & Sync Platform...
start "Aether Backend (Port 8005)" cmd /k "cd /d %~dp0backend && uv run --with fastapi --with uvicorn --with httpx --with msal --with python-docx --with pydantic uvicorn server:app --host 127.0.0.1 --port 8005 --reload"
start "Aether Frontend (Port 5175)" cmd /k "cd /d %~dp0frontend && npm run dev"
echo Platform launched! Open http://localhost:5175 in your browser.
