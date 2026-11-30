#!/usr/bin/env bash

# Determine script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "========================================================"
echo "  Aether Project Command & Sync Platform"
echo "========================================================"

# Start backend
echo "Starting Aether Backend on port 8005..."
cd "$SCRIPT_DIR/backend" || exit 1

uv run \
  --with fastapi \
  --with uvicorn \
  --with httpx \
  --with msal \
  --with python-docx \
  --with pydantic \
  uvicorn server:app \
  --host 127.0.0.1 \
  --port 8005 \
  --reload &
BACKEND_PID=$!

# Start frontend
echo "Starting Aether Frontend on port 5175..."
cd "$SCRIPT_DIR/frontend" || exit 1

npm run dev -- --port 5175 &
FRONTEND_PID=$!

echo ""
echo "========================================================"
echo "Platform launched!"
echo "Frontend: http://localhost:5175"
echo "Backend : http://127.0.0.1:8005"
echo "========================================================"
echo ""

# Cleanup when script is terminated
cleanup() {
    echo ""
    echo "Stopping services..."
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Wait for processes
wait