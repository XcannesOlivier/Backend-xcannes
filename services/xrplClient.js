require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Client } = require('xrpl');

let client;
let connectingPromise = null;

// Liste des serveurs XRPL depuis .env uniquement (Mainnet)
const XRPL_SERVERS = [
  process.env.XRPL_WS_URL,
  process.env.XRPL_WS_FALLBACK_1,
  process.env.XRPL_WS_FALLBACK_2
].filter(Boolean); // Retire les undefined/null

// Validation: au moins un serveur doit être configuré
if (XRPL_SERVERS.length === 0) {
  throw new Error('❌ Aucun serveur XRPL configuré dans .env ! Ajoutez au moins XRPL_WS_URL=wss://...');
}

let currentServerIndex = 0;

async function connectXRPL() {
  // Si une connexion est en cours, attendre
  if (connectingPromise) {
    await connectingPromise;
    return client;
  }

  // Si déjà connecté, retourner
  if (client && client.isConnected()) {
    return client;
  }

  // Créer une nouvelle connexion avec fallback
  connectingPromise = (async () => {
    let lastError = null;
    
    // Essayer chaque serveur dans l'ordre
    for (let attempt = 0; attempt < XRPL_SERVERS.length; attempt++) {
      const url = XRPL_SERVERS[currentServerIndex];
      
      try {
        console.log(`🔄 Tentative connexion XRPL (${attempt + 1}/${XRPL_SERVERS.length}): ${url}`);
        
        if (!client) {
          client = new Client(url, {
            connectionTimeout: 10000
          });
          
          client.on('disconnected', (code) => {
            console.warn(`⚠️ XRPL WebSocket déconnecté (${code}).`);
            connectingPromise = null;
            // Passer au serveur suivant pour la prochaine reconnexion
            currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
          });
          
          client.on('error', (err) => {
            console.error('❌ XRPL client error:', err?.message || err);
            connectingPromise = null;
          });
        }
        
        if (!client.isConnected()) {
          await client.connect();
          console.log(`✅ Connecté à XRPL @ ${url}`);
          return; // Connexion réussie, sortir
        }
        
      } catch (err) {
        lastError = err;
        console.warn(`⚠️ Échec connexion ${url}:`, err.message);
        
        // Nettoyer le client échoué
        if (client) {
          try {
            await client.disconnect();
          } catch (e) {
            // Ignorer erreurs de déconnexion
          }
          client = null;
        }
        
        // Passer au serveur suivant
        currentServerIndex = (currentServerIndex + 1) % XRPL_SERVERS.length;
        
        // Attendre 1s avant le prochain essai
        if (attempt < XRPL_SERVERS.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    
    // Si tous les serveurs ont échoué
    throw new Error(`❌ Impossible de se connecter à XRPL après ${XRPL_SERVERS.length} tentatives. Dernière erreur: ${lastError?.message}`);
    
  })();

  try {
    await connectingPromise;
  } finally {
    connectingPromise = null;
  }
  
  return client;
}

async function disconnectXRPL() {
  if (client && client.isConnected()) {
    await client.disconnect();
    console.log('🔌 Déconnecté de XRPL !');
  }
}

// Wrapper pour nettoyer les requêtes XRPL (retire les undefined)
async function xrplRequest(command) {
  const cleanCommand = {};
  for (const [key, value] of Object.entries(command)) {
    if (value !== undefined && value !== null) {
      cleanCommand[key] = value;
    }
  }
  const cli = await connectXRPL();
  return cli.request(cleanCommand);
}

module.exports = { connectXRPL, disconnectXRPL, xrplRequest };
