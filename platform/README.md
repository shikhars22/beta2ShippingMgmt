# Aether Project Command & Sync Platform (Phase 1)

Standup & Executive Project Management Dashboard for **Aether Semiconductors**, modeled after the *Work Log Post Generator Platform* aesthetic with adaptive **Light & Dark modes**, **Aether Logo Prismatic Palette**, and **Red / Green / Blue** timeline health tracking.

## Quick Start
Double-click [`run_platform.bat`](./run_platform.bat) or run:
1. **Backend (Port 8005)**:
   ```powershell
   cd platform/backend
   uv run --with fastapi --with uvicorn --with httpx --with msal --with python-docx --with pydantic uvicorn server:app --host 127.0.0.1 --port 8005
   ```
2. **Frontend (Port 5175)**:
   ```powershell
   cd platform/frontend
   npm install
   npm run dev
   ```
Open **http://localhost:5175** in your browser.
