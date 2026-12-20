#!/bin/bash

echo ""
echo "🔄 Parando containers..."
docker compose down

echo ""
echo "🔨 Rebuilding imagens..."
docker compose build --no-cache

echo ""
echo "🚀 Subindo containers..."
docker compose up -d

echo ""
echo "📋 Logs (Ctrl+C para sair):"
docker compose logs -f