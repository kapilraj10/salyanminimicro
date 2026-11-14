/**
 * PM2 process file for Salyan Mini Micro.
 *
 *   pm2 start ecosystem.config.js        # first time
 *   pm2 reload ecosystem.config.js       # after a new build (zero-downtime for the web app)
 *
 * Build both apps first (see DEPLOYMENT.md or ./deploy.sh).
 * Ports: API_PORT / WEB_PORT override the defaults (5000 / 3000).
 */
const path = require("path");
const fs = require("fs");

// PM2 does not create missing log directories.
fs.mkdirSync(path.join(__dirname, "logs"), { recursive: true });

module.exports = {
  apps: [
    {
      name: "salyan-api",
      cwd: path.join(__dirname, "backend"),
      script: "dist/src/server.js",
      // Socket.IO seat updates need a single process (or sticky sessions), so keep fork mode.
      exec_mode: "fork",
      instances: 1,
      env: {
        NODE_ENV: "production",
        ...(process.env.API_PORT && { PORT: process.env.API_PORT }),
      },
      max_memory_restart: "400M",
      time: true,
      out_file: path.join(__dirname, "logs", "api.out.log"),
      error_file: path.join(__dirname, "logs", "api.err.log"),
    },
    {
      name: "salyan-web",
      cwd: path.join(__dirname, "frontend"),
      script: "node_modules/next/dist/bin/next",
      args: "start",
      exec_mode: "fork",
      instances: 1,
      env: {
        NODE_ENV: "production",
        PORT: process.env.WEB_PORT || 3000,
        HOSTNAME: "127.0.0.1",
      },
      max_memory_restart: "600M",
      time: true,
      out_file: path.join(__dirname, "logs", "web.out.log"),
      error_file: path.join(__dirname, "logs", "web.err.log"),
    },
  ],
};
