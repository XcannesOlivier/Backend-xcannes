const path = require("path");

const ROOT = __dirname;
const rootPath = (...parts) => path.join(ROOT, ...parts);

module.exports = {
  apps: [
    {
      name: "xcannes-frontend-dev",
      script: "npm",
      args: "run dev -- -- -p 2500",
      cwd: rootPath("Xcannes-"),
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "300M",
      error_file: rootPath("logs", "xcannes-frontend-dev-error.log"),
      out_file: rootPath("logs", "xcannes-frontend-dev-out.log"),
      env: {
        NODE_ENV: "development",
        PORT: "2500",
        NEXT_PUBLIC_ENVIRONMENT: "development",
        NEXT_PUBLIC_XCANNES_API_URL: "https://api.xcannes.com",
        NEXT_PUBLIC_XCANNES_WS_URL: "wss://ws.xcannes.com",
        NEXT_PUBLIC_SITE_URL: "http://149.28.238.173:2500",
        NEXT_PUBLIC_RETURN_URL_WEB: "http://149.28.238.173:2500",
        MOONPAY_SERVICE_URL: "https://moonpay.xcannes.com",
      },
    },
  ],
};
