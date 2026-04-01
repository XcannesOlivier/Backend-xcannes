#!/usr/bin/env node
/* eslint-disable no-console */

const fs = require("fs");
const path = require("path");
const { generateKeyPairSync } = require("crypto");

// Quickstart:
//   cd topper-service && npm run keys:generate -- --env sandbox
//
// Notes:
// - This script only generates signing keys (JWK). To generate Topper bootstrap JWTs,
//   you will still need Topper-provided `widgetId` + `keyId` (and you must keep the private JWK secret).

function normalizeEnv(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (!raw) return "sandbox";
  if (raw === "prod") return "production";
  return raw;
}

function normalizeAlg(value) {
  const raw = String(value || "")
    .trim()
    .toUpperCase();
  return raw || "ES256";
}

function parseArgs(argv) {
  const args = {
    env: "sandbox",
    alg: "ES256",
    dir: ".topper-keys",
    flows: ["onramp", "offramp"],
    force: false,
    printPublic: true,
  };

  const tokens = Array.isArray(argv) ? argv.slice(2) : [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === "--help" || token === "-h") {
      args.help = true;
      continue;
    }
    if (token === "--force" || token === "-f") {
      args.force = true;
      continue;
    }
    if (token === "--quiet") {
      args.printPublic = false;
      continue;
    }

    const next = tokens[i + 1];
    if (token === "--env" && next) {
      args.env = normalizeEnv(next);
      i += 1;
      continue;
    }
    if (token === "--alg" && next) {
      args.alg = normalizeAlg(next);
      i += 1;
      continue;
    }
    if (token === "--dir" && next) {
      args.dir = String(next).trim() || args.dir;
      i += 1;
      continue;
    }
    if (token === "--flows" && next) {
      const flows = String(next)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (flows.length > 0) args.flows = flows;
      i += 1;
      continue;
    }
  }

  return args;
}

function usage() {
  return [
    "Generate Topper signing keys (JWK) for widget bootstrap tokens.",
    "",
    "Usage:",
    "  node scripts/generateSigningKeys.js --env sandbox",
    "",
    "Options:",
    "  --env <sandbox|production>   Default: sandbox",
    "  --alg <ES256>                Default: ES256",
    "  --dir <path>                 Default: .topper-keys",
    "  --flows <onramp,offramp>     Default: onramp,offramp",
    "  --force                      Overwrite existing files",
    "  --quiet                      Do not print public JWKs",
    "",
    "Notes:",
    "- Public JWKs are safe to share with Topper during onboarding.",
    "- Private JWKs must stay secret (server-side only).",
  ].join("\n");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
}

function fileExists(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function generateKeyPairJwk({ alg }) {
  if (alg !== "ES256") {
    throw new Error(`Unsupported alg ${alg} (only ES256 supported for now)`);
  }

  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const privateJwk = { alg, ...privateKey.export({ format: "jwk" }) };
  const publicJwk = { alg, ...publicKey.export({ format: "jwk" }) };
  return { privateJwk, publicJwk };
}

function writeJwkFile({ filePath, jwk, mode }) {
  fs.writeFileSync(filePath, `${JSON.stringify(jwk)}\n`, { mode });
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(usage());
    process.exit(0);
  }

  const env = normalizeEnv(args.env);
  const alg = normalizeAlg(args.alg);
  const flows = Array.isArray(args.flows) && args.flows.length > 0 ? args.flows : ["onramp", "offramp"];

  const outDir = path.resolve(process.cwd(), args.dir);
  ensureDir(outDir);

  const results = [];
  for (const flow of flows) {
    const safeFlow = String(flow || "")
      .trim()
      .toLowerCase();
    if (!safeFlow) continue;

    const baseName = `${env}-${safeFlow}-${alg.toLowerCase()}`;
    const privatePath = path.join(outDir, `${baseName}.private.jwk.json`);
    const publicPath = path.join(outDir, `${baseName}.public.jwk.json`);

    if (!args.force && (fileExists(privatePath) || fileExists(publicPath))) {
      throw new Error(
        `Refusing to overwrite existing key files for ${flow}. Use --force if you really want to regenerate.`,
      );
    }

    const { privateJwk, publicJwk } = generateKeyPairJwk({ alg });
    writeJwkFile({ filePath: privatePath, jwk: privateJwk, mode: 0o600 });
    writeJwkFile({ filePath: publicPath, jwk: publicJwk, mode: 0o644 });

    results.push({
      flow: safeFlow,
      privatePath,
      publicPath,
      publicJwk,
    });
  }

  console.log("✅ Topper signing keys generated");
  console.log(`- Environment: ${env}`);
  console.log(`- Algorithm   : ${alg}`);
  console.log(`- Directory   : ${outDir}`);
  for (const item of results) {
    console.log(`- ${item.flow} public : ${item.publicPath}`);
    console.log(`- ${item.flow} private: ${item.privatePath}`);
  }

  if (args.printPublic) {
    console.log("\nPublic JWKs to share with Topper onboarding:");
    for (const item of results) {
      console.log(`- ${item.flow}: ${JSON.stringify(item.publicJwk)}`);
    }
  }
}

try {
  main();
} catch (err) {
  console.error(`❌ ${err?.message || String(err)}`);
  process.exit(1);
}
