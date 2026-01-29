#!/bin/bash

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🛑 Pandora - Stopping All Servers"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Kill backend server (uvicorn on port 8000)
echo "🔌 Stopping Backend (port 8000)..."
lsof -ti:8000 | xargs kill -9 2>/dev/null && echo "✅ Backend stopped" || echo "⚪ Backend not running"

# Kill frontend server (Next.js on port 3000)
echo "🔌 Stopping Frontend (port 3000)..."
lsof -ti:3000 | xargs kill -9 2>/dev/null && echo "✅ Frontend stopped" || echo "⚪ Frontend not running"

# Kill any remaining node/python processes related to this project
echo "🧹 Cleaning up any remaining processes..."
pkill -f "uvicorn app.main:app" 2>/dev/null
pkill -f "next dev" 2>/dev/null

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ All servers stopped!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
