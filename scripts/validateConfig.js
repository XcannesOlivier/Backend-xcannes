#!/usr/bin/env node

/**
 * ✅ validate:config
 * Vérifie la cohérence:
 * - des paires RLUSD/XCS entre config/settings.json et config/settings.example.json
 * - des ports entre ecosystem.config.js et les conventions (API 3001, WS 3002, Market Data 3003)
 */

const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');

const errors = [];
const warnings = [];

function addError(message) {
  errors.push(message);
}

function addWarning(message) {
  warnings.push(message);
}

function loadJson(relativePath, label) {
  const fullPath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    addError(`Fichier manquant: ${relativePath} (${label})`);
    return null;
  }
  try {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    return require(fullPath);
  } catch (err) {
    addError(`Impossible de parser ${relativePath} (${label}): ${err.message}`);
    return null;
  }
}

function loadEcosystemConfig() {
  const fullPath = path.join(projectRoot, 'ecosystem.config.js');
  if (!fs.existsSync(fullPath)) {
    addError('Fichier ecosystem.config.js manquant.');
    return null;
  }
  try {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    return require(fullPath);
  } catch (err) {
    addError(`Impossible de charger ecosystem.config.js: ${err.message}`);
    return null;
  }
}

function findPair(pairs, base, counter) {
  if (!Array.isArray(pairs)) return null;
  return pairs.find(
    (pair) => pair && pair.base === base && pair.counter === counter,
  );
}

function validatePairs(settings, settingsExample) {
  console.log('🔎 Vérification des paires RLUSD/XCS dans settings.json ...');

  if (!settings || !Array.isArray(settings.pairs)) {
    addError('config/settings.json: champ "pairs" manquant ou invalide.');
    return;
  }

  const examplePairs = Array.isArray(settingsExample && settingsExample.pairs)
    ? settingsExample.pairs
    : [];

  const requiredPairs = [
    { base: 'XRP', counter: 'RLUSD', label: 'XRP/RLUSD' },
    { base: 'XCS', counter: 'XRP', label: 'XCS/XRP' },
    { base: 'XCS', counter: 'RLUSD', label: 'XCS/RLUSD' },
  ];

  requiredPairs.forEach(({ base, counter, label }) => {
    const current = findPair(settings.pairs, base, counter);
    const example = findPair(examplePairs, base, counter);

    if (!current) {
      addError(`Paire ${label} absente de config/settings.json.`);
    }

    if (!example) {
      addWarning(`Paire ${label} absente de config/settings.example.json (exemple de référence).`);
    }

    if (current && example) {
      ['issuer', 'baseIssuer', 'counterIssuer'].forEach((key) => {
        const currentVal = current[key];
        const exampleVal = example[key];
        if (currentVal && exampleVal && currentVal !== exampleVal) {
          addWarning(
            `Paire ${label}: champ "${key}" différent entre settings.json (${currentVal}) et settings.example.json (${exampleVal}).`,
          );
        }
      });
    }
  });

  // Cohérence globale des issuers RLUSD et XCS
  const rlusdIssuers = new Set();
  const xcsIssuers = new Set();

  settings.pairs.forEach((pair) => {
    if (!pair) return;
    if (pair.base === 'RLUSD' || pair.counter === 'RLUSD') {
      const candidate =
        pair.counter === 'RLUSD'
          ? pair.counterIssuer || pair.issuer || pair.baseIssuer
          : pair.issuer || pair.baseIssuer || pair.counterIssuer;
      if (candidate) {
        rlusdIssuers.add(String(candidate));
      }
    }
    if (pair.base === 'XCS' || pair.counter === 'XCS') {
      const candidate =
        pair.base === 'XCS'
          ? pair.issuer || pair.baseIssuer
          : pair.counterIssuer || pair.issuer || pair.baseIssuer;
      if (candidate) {
        xcsIssuers.add(String(candidate));
      }
    }
  });

  if (rlusdIssuers.size > 1) {
    addError(
      `Incohérence issuer RLUSD dans settings.json: plusieurs comptes détectés (${Array.from(
        rlusdIssuers,
      ).join(', ')}).`,
    );
  }

  if (xcsIssuers.size > 1) {
    addError(
      `Incohérence issuer XCS dans settings.json: plusieurs comptes détectés (${Array.from(
        xcsIssuers,
      ).join(', ')}).`,
    );
  }

  // Vérifier quickAccess
  const expectedQuickAccess = ['XRP_RLUSD', 'XCS_XRP', 'XCS_RLUSD'];
  if (Array.isArray(settings.quickAccess)) {
    expectedQuickAccess.forEach((symbol) => {
      if (!settings.quickAccess.includes(symbol)) {
        addWarning(`config/settings.json: quickAccess ne contient pas "${symbol}".`);
      }
    });
  } else {
    addWarning('config/settings.json: champ "quickAccess" manquant ou invalide.');
  }

  if (Array.isArray(settingsExample && settingsExample.quickAccess)) {
    expectedQuickAccess.forEach((symbol) => {
      if (!settingsExample.quickAccess.includes(symbol)) {
        addWarning(`config/settings.example.json: quickAccess ne contient pas "${symbol}".`);
      }
    });
  }
}

function validatePorts(ecosystemConfig, backendDoc) {
  console.log('🔎 Vérification des ports dans ecosystem.config.js ...');

  if (!ecosystemConfig || !Array.isArray(ecosystemConfig.apps)) {
    addError('ecosystem.config.js: champ "apps" manquant ou invalide.');
    return;
  }

  const apps = ecosystemConfig.apps;

  const findAppByName = (name) => apps.find((app) => app && app.name === name);

  const apiApp = findAppByName('xcannes-api');
  const wsApp = findAppByName('xcannes-websocket');
  const marketDataApp = findAppByName('xcannes-market-data');
  const frontendApp = findAppByName('xcannes-frontend');

  const docText = backendDoc || '';
  const mentionsPort = (port) => new RegExp(`\\b${port}\\b`).test(docText);

  if (!apiApp) {
    addError('ecosystem.config.js: application "xcannes-api" manquante.');
  } else {
    const apiPort = apiApp.env && apiApp.env.API_PORT;
    if (!apiPort) {
      addError('ecosystem.config.js: xcannes-api.env.API_PORT manquant.');
    } else if (apiPort !== '3001') {
      addError(
        `ecosystem.config.js: xcannes-api.env.API_PORT attendu="3001", actuel="${apiPort}".`,
      );
    }

    if (mentionsPort(3001) && apiPort !== '3001') {
      addWarning(
        'Doc docs/20_backend/API.md mentionne 3001 pour l\'API, mais ecosystem.config.js utilise un autre port.',
      );
    }
  }

  if (!wsApp) {
    addError('ecosystem.config.js: application "xcannes-websocket" manquante.');
  } else {
    const wsPort = wsApp.env && wsApp.env.WS_PORT;
    if (!wsPort) {
      addError('ecosystem.config.js: xcannes-websocket.env.WS_PORT manquant.');
    } else if (wsPort !== '3002') {
      addError(
        `ecosystem.config.js: xcannes-websocket.env.WS_PORT attendu="3002", actuel="${wsPort}".`,
      );
    }

    if (mentionsPort(3002) && wsPort !== '3002') {
      addWarning(
        'Doc docs/20_backend/API.md mentionne 3002 pour le WebSocket, mais ecosystem.config.js utilise un autre port.',
      );
    }
  }

  if (!marketDataApp) {
    addError('ecosystem.config.js: application "xcannes-market-data" manquante.');
  } else {
    const mdPort = marketDataApp.env && marketDataApp.env.MARKET_API_PORT;
    if (!mdPort) {
      addError('ecosystem.config.js: xcannes-market-data.env.MARKET_API_PORT manquant.');
    } else if (mdPort !== '3003') {
      addError(
        `ecosystem.config.js: xcannes-market-data.env.MARKET_API_PORT attendu="3003", actuel="${mdPort}".`,
      );
    }

    if (mentionsPort(3003) && mdPort !== '3003') {
      addWarning(
        'Doc docs/20_backend/API.md mentionne 3003 pour Market Data API, mais ecosystem.config.js utilise un autre port.',
      );
    }
  }

  if (!frontendApp) {
    addWarning('ecosystem.config.js: application "xcannes-frontend" non trouvée (frontend).');
  } else {
    const frontendEnv = frontendApp.env || {};
    const apiUrl = frontendEnv.NEXT_PUBLIC_XCANNES_API_URL;
    const apiAppPort = apiApp && apiApp.env && apiApp.env.API_PORT ? apiApp.env.API_PORT : '3001';

    if (apiUrl) {
      const portMatch = apiUrl.match(/:(\d+)\b/);
      if (portMatch && portMatch[1] !== apiAppPort) {
        addWarning(
          `ecosystem.config.js: NEXT_PUBLIC_XCANNES_API_URL="${apiUrl}" ne pointe pas sur le même port que xcannes-api (API_PORT=${apiAppPort}).`,
        );
      }
    } else {
      addWarning(
        'ecosystem.config.js: xcannes-frontend.env.NEXT_PUBLIC_XCANNES_API_URL non défini (URL backend API côté front).',
      );
    }
  }
}

async function main() {
  console.log('🔎 validate:config – contrôle des paires RLUSD/XCS et des ports ...');

  const settings = loadJson('config/settings.json', 'config/settings.json');
  const settingsExample = loadJson(
    'config/settings.example.json',
    'config/settings.example.json',
  );
  const ecosystemConfig = loadEcosystemConfig();

  let backendDoc = '';
  const docPath = path.join(projectRoot, 'docs', '20_backend', 'API.md');
  if (fs.existsSync(docPath)) {
    backendDoc = fs.readFileSync(docPath, 'utf8');
  } else {
    addWarning(
      'docs/20_backend/API.md introuvable – impossible de verifier la coherence avec la documentation.',
    );
  }

  validatePairs(settings, settingsExample);
  validatePorts(ecosystemConfig, backendDoc);

  if (warnings.length > 0) {
    console.warn('⚠️  Avertissements validate:config:');
    for (const message of warnings) {
      console.warn(` - ${message}`);
    }
  }

  if (errors.length > 0) {
    console.error('❌ Erreurs détectées par validate:config:');
    for (const message of errors) {
      console.error(` - ${message}`);
    }
    console.error(`\nvalidate:config terminé avec ${errors.length} erreur(s).`);
    process.exitCode = 1;
    return;
  }

  console.log('✅ validate:config OK – paires RLUSD/XCS et ports cohérents.');
}

main().catch((err) => {
  console.error('❌ Erreur inattendue dans validate:config:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
