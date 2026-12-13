import type { NextConfig } from "next";
import crypto from "crypto";
import fs from "fs";
import path from "path";

// Compute content hash of public/QR.png at build time so replacing QR.png with the same filename
// always generates a new URL (/QR.png?v=<hash>) and busts WebView2 / browser disk cache on updates.
const qrImagePath = path.join(process.cwd(), "public", "QR.png");
const qrHash = fs.existsSync(qrImagePath)
  ? crypto.createHash("sha256").update(fs.readFileSync(qrImagePath)).digest("hex").slice(0, 10)
  : Date.now().toString(36);

// When building on Vercel, omit output: "export" so Route Handlers & Crons run as Serverless Functions.
// For local static builds (Tauri EXE / Capacitor Android APK), output: "export" generates the static out/ folder.
const isVercel = Boolean(process.env.VERCEL);

const nextConfig: NextConfig = {
  ...(isVercel ? {} : { output: "export" }),
  trailingSlash: true,
  outputFileTracingRoot: path.join(process.cwd()),
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_QR_HASH: qrHash,
  },
  reactStrictMode: true,
};

export default nextConfig;
