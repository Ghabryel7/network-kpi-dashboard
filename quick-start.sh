#!/bin/bash

# Network KPI Dashboard - Quick Start Script
# This script automates the initial setup process

set -e  # Exit on error

echo "=================================="
echo "  Network KPI Dashboard Setup"
echo "=================================="
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

# Check Node version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18 or higher is required."
    echo "   Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"
echo ""

# Backend setup
echo "📦 Setting up backend..."
cd backend

if [ ! -f ".env" ]; then
    echo "   Creating .env file..."
    cp .env.example .env
    echo "   ⚠️  Please review and update backend/.env with your settings"
fi

echo "   Installing backend dependencies..."
npm install

echo "   Creating database directory..."
mkdir -p data

echo "   Seeding database with sample data..."
npm run seed

echo "✅ Backend setup complete!"
echo ""

# Frontend setup
echo "📦 Setting up frontend..."
cd ../frontend

echo "   Installing frontend dependencies..."
npm install

echo "✅ Frontend setup complete!"
echo ""

# Final instructions
echo "=================================="
echo "  ✅ Setup Complete!"
echo "=================================="
echo ""
echo "🚀 To start the application:"
echo ""
echo "   Terminal 1 (Backend):"
echo "   $ cd backend && npm run dev"
echo ""
echo "   Terminal 2 (Frontend):"
echo "   $ cd frontend && npm run dev"
echo ""
echo "📝 Sample user credentials:"
echo "   Admin:    admin@example.com / admin123"
echo "   Manager:  manager@example.com / manager123"
echo "   Analyst:  analyst@example.com / analyst123"
echo "   Viewer:   viewer@example.com / viewer123"
echo ""
echo "🌐 Access the dashboard at: http://localhost:5173"
echo ""
echo "📚 For more information, see README.md"
echo ""
