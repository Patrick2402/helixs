#!/bin/bash
# Start Helixs locally: Go API + Next.js frontend

echo "Starting Go API on :8080..."
cd "$(dirname "$0")/backend" && go run ./cmd/api/main.go &
BACKEND_PID=$!

echo "Starting Next.js on :3001..."
cd "$(dirname "$0")/frontend" && npm run dev -- -p 3001 &
FRONTEND_PID=$!

echo ""
echo "  Helixs running:"
echo "  → Frontend:  http://localhost:3001"
echo "  → API:       http://localhost:8080"
echo ""
echo "Press Ctrl+C to stop"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT
wait
