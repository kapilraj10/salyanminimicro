# Deploying Salyan Mini Micro with PM2

This guide puts the website, admin panel and API on one Linux server (Ubuntu 22.04 / 24.04),
run by **PM2**, behind **Nginx** with free HTTPS from **Let's Encrypt**.

```
Internet ──► Nginx :80/:443 ──┬── /            ──► Next.js  (PM2: salyan-web)  127.0.0.1:3000
                              ├── /api/        ──► Express  (PM2: salyan-api)  127.0.0.1:5000
                              └── /socket.io/  ──► Express  (live seat updates)
                                                     │
                                                     ├── PostgreSQL (localhost)
                                                     └── Drive API (image storage)
```

Files used by the deployment (all in the project root):

| File | Purpose |
| --- | --- |
| `ecosystem.config.js` | PM2 process definitions for `salyan-api` and `salyan-web` |
| `deploy.sh` | Install → migrate DB → build both apps → start/reload PM2 |
| `deploy/nginx.conf` | Nginx site config (website, `/api`, WebSocket) |
| `backend/.env.example` | Backend settings template |
| `frontend/.env.production.example` | Frontend settings template (baked in at build time) |

Replace `salyanminimicro.com.np` with your real domain everywhere below.

---

## 1. Prepare the server (once)

```bash
# System packages
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx postgresql postgresql-contrib certbot python3-certbot-nginx

# Node.js 22 LTS (Next.js 16 and Prisma 7 need Node 20.19+)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# PM2
sudo npm install -g pm2

# Firewall: only SSH and web traffic from outside (ports 3000/5000 stay private)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

Point your domain's **A record** (and `www`) to the server's IP address before step 6.

## 2. Create the database (once)

```bash
sudo -u postgres psql
```

```sql
CREATE ROLE salyan LOGIN PASSWORD 'choose-a-strong-password';
CREATE DATABASE salyanminimicro OWNER salyan;
\q
```

## 3. Upload the code

Copy the project folder to the server, e.g. `/var/www/salyanminimicro`
(with `git clone`, `scp` or `rsync`). Do **not** copy `node_modules`, `.next`, `dist` or `.env` files.

```bash
sudo mkdir -p /var/www/salyanminimicro
sudo chown -R $USER:$USER /var/www/salyanminimicro
# e.g. from your computer:
# rsync -av --exclude node_modules --exclude .next --exclude dist --exclude '.env*' \
#   ./salyanminimicro/ user@SERVER_IP:/var/www/salyanminimicro/
cd /var/www/salyanminimicro
```

## 4. Configure environment files

### Backend — `backend/.env`

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

```ini
NODE_ENV=production
PORT=5000
HOST=127.0.0.1
DATABASE_URL=postgresql://salyan:choose-a-strong-password@127.0.0.1:5432/salyanminimicro
JWT_SECRET=<paste output of: openssl rand -hex 32>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=https://salyanminimicro.com.np,https://www.salyanminimicro.com.np

# First admin account (created by the seed in step 5)
ADMIN_PHONE=98XXXXXXXX
ADMIN_PASSWORD=<a strong password>

# Image storage (drive API)
DRIVE_API_URL=https://drive-api.kapilrajkc.com.np/api/v1
DRIVE_API_KEY=<your drive API key>

SEED_SAMPLE_DATA=false
```

Keep this file private: `chmod 600 backend/.env`.

**Khalti:** set `KHALTI_ENV`, `KHALTI_SECRET_KEY` (the live_secret_key of that environment), `KHALTI_RETURN_URL=https://<domain>/payment/khalti/return`,
`KHALTI_WEBSITE_URL=https://<domain>/` and `KHALTI_ENABLED=true`. Test with `sandbox` first. Production only works with https addresses.
Set `PAYMENT_ENCRYPTION_KEY` (`openssl rand -hex 32`) to manage keys from the admin panel, and keep it: changing it makes saved keys unreadable.

### Frontend — `frontend/.env.production.local`

```bash
cp frontend/.env.production.example frontend/.env.production.local
nano frontend/.env.production.local
```

```ini
NEXT_PUBLIC_API_URL=https://salyanminimicro.com.np/api
NEXT_PUBLIC_SOCKET_URL=https://salyanminimicro.com.np
```

> These values are compiled into the website. If you change them, run `./deploy.sh` again.

## 5. Build and start with PM2

```bash
cd /var/www/salyanminimicro
./deploy.sh
```

`deploy.sh` runs, in order: `npm ci` + `prisma migrate deploy` + `npm run build` (backend),
`npm ci` + `npm run build` (frontend), then `pm2 startOrReload ecosystem.config.js` and `pm2 save`.

**First deployment only** — create the admin account:

```bash
cd backend
npm run db:seed        # creates the admin from ADMIN_PHONE / ADMIN_PASSWORD
cd ..
```

(Set `SEED_SAMPLE_DATA=true` once if you also want the sample routes and vehicles.)

Make PM2 start automatically after a reboot:

```bash
pm2 startup systemd     # prints a command — copy and run it (it starts with sudo)
pm2 save
```

Check it is running:

```bash
pm2 status                                   # both apps should be "online"
curl http://127.0.0.1:5000/api/health        # {"success":true,"status":"ok"}
curl -I http://127.0.0.1:3000                # HTTP/1.1 200 OK
```

## 6. Nginx and HTTPS

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/salyanminimicro
sudo nano /etc/nginx/sites-available/salyanminimicro      # set your domain
sudo ln -s /etc/nginx/sites-available/salyanminimicro /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Free SSL certificate (auto-renews)
sudo certbot --nginx -d salyanminimicro.com.np -d www.salyanminimicro.com.np
```

Open `https://salyanminimicro.com.np` — then log in at `/login` with the admin phone and password and
go to `/admin`.

---

## Updating the site later

```bash
cd /var/www/salyanminimicro
git pull            # or upload the new files again
./deploy.sh
```

Database migrations run automatically, and `pm2 reload` restarts the apps with the new build.

## Everyday PM2 commands

| Command | What it does |
| --- | --- |
| `pm2 status` | List apps and whether they are online |
| `pm2 logs` | Live logs of both apps (`pm2 logs salyan-api` for one) |
| `pm2 restart salyan-api` | Restart only the API |
| `pm2 reload ecosystem.config.js` | Reload both apps after a build |
| `pm2 monit` | CPU / memory dashboard |
| `pm2 stop all` / `pm2 start ecosystem.config.js` | Stop / start everything |

Log files are also written to `logs/` in the project root (`api.out.log`, `api.err.log`,
`web.out.log`, `web.err.log`). To keep them from growing forever:

```bash
pm2 install pm2-logrotate
```

## Backups

Back up the database daily (images are already stored on the drive API):

```bash
# /etc/cron.daily/salyan-db-backup   (then: sudo chmod +x /etc/cron.daily/salyan-db-backup)
#!/bin/sh
mkdir -p /var/backups/salyan
sudo -u postgres pg_dump salyanminimicro | gzip > /var/backups/salyan/db-$(date +%F).sql.gz
find /var/backups/salyan -name 'db-*.sql.gz' -mtime +14 -delete
```

Restore: `gunzip -c db-YYYY-MM-DD.sql.gz | sudo -u postgres psql salyanminimicro`

## Troubleshooting

| Problem | Check |
| --- | --- |
| `pm2 status` shows `errored` | `pm2 logs salyan-api --lines 50` — usually a wrong value in `backend/.env` (the API refuses to start if `DATABASE_URL`, `JWT_SECRET` or `DRIVE_API_KEY` is missing) |
| Website loads but shows "Cannot reach the server" | `NEXT_PUBLIC_API_URL` in `frontend/.env.production.local` must be `https://<domain>/api`; rebuild with `./deploy.sh` |
| Login/requests fail with CORS errors | The production site and `http://localhost:3000` are allowed by default. Add any additional frontend origins to `CORS_ORIGIN` in `backend/.env`, then restart `salyan-api`. `http://localhost:8081` is development-only. |
| Seat map does not update live | Nginx must include the `/socket.io/` block from `deploy/nginx.conf` |
| Image upload fails with "413 Request Entity Too Large" | Nginx `client_max_body_size` (set to `6m` in the provided config) |
| `502 Bad Gateway` | An app is down: `pm2 status`, then `pm2 logs` |

### Notes

- Keep `salyan-api` at **one instance**: the live seat updates (Socket.IO) need a single process.
  If you ever scale it, add sticky sessions and the Socket.IO Redis adapter first.
- Run `npm ci` without `NODE_ENV=production` exported in your shell — the build needs dev
  dependencies (TypeScript, Prisma CLI). The apps themselves run with `NODE_ENV=production` via PM2.
