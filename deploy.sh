#!/usr/bin/env bash
# Build and (re)start Salyan Mini Micro with PM2.
# Usage: ./deploy.sh            (run from the project root on the server)
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"

[ -f backend/.env ] || { echo "Missing backend/.env (copy backend/.env.example)"; exit 1; }
[ -f frontend/.env.production.local ] || { echo "Missing frontend/.env.production.local (copy frontend/.env.production.example)"; exit 1; }
command -v pm2 >/dev/null || { echo "PM2 not installed: sudo npm install -g pm2"; exit 1; }

mkdir -p "$ROOT/logs"

echo "==> Backend: install, migrate, build"
cd "$ROOT/backend"
npm ci
npx prisma migrate deploy
npm run build

echo "==> Frontend: install, build"
cd "$ROOT/frontend"
npm ci
npm run build

echo "==> PM2: start or reload"
cd "$ROOT"
pm2 startOrReload ecosystem.config.js --update-env
pm2 save

echo "==> Done"
pm2 status
