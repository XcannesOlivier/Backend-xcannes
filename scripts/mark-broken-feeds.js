const fs = require('fs');
const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

// Import RSS_FEEDS
const { RSS_FEEDS } = require('../services/newsFeedService');

async function commentBrokenFeeds() {
  console.log('🔍 TEST ET MARQUAGE DES FLUX CASSÉS');
  console.log('════════════════════════════════════════════════════════\n');
  
  // Backup
  const backupName = `services/newsFeedService.js.backup.${Date.now()}`;
  fs.copyFileSync('services/newsFeedService.js', backupName);
  console.log(`✅ Backup créé: ${backupName}\n`);
  
  const brokenFeeds = [];
  const workingFeeds = [];
  let tested = 0;

  // Tester tous les flux
  for (const feed of RSS_FEEDS) {
    tested++;
    process.stdout.write(`\r[${tested}/${RSS_FEEDS.length}] Test de ${feed.name}...`);
    
    try {
      await parser.parseURL(feed.url);
      workingFeeds.push(feed);
    } catch (error) {
      brokenFeeds.push({
        name: feed.name,
        url: feed.url,
        country: feed.country,
        language: feed.language,
        error: error.message.includes('404') ? '404' :
               error.message.includes('403') ? '403' :
               error.message.includes('ENOTFOUND') ? 'DNS_ERROR' :
               error.message.includes('timeout') ? 'TIMEOUT' :
               error.message.includes('Status code') ? error.message.match(/Status code (\d+)/)?.[1] || 'ERROR' :
               'ERROR'
      });
    }
  }

  console.log('\n\n📊 RÉSULTATS:');
  console.log(`✅ Flux OK: ${workingFeeds.length}`);
  console.log(`❌ Flux cassés: ${brokenFeeds.length}\n`);

  // Lire le fichier ligne par ligne
  const lines = fs.readFileSync('services/newsFeedService.js', 'utf8').split('\n');
  
  console.log('🔧 Commentaire des flux cassés...\n');
  
  let modified = 0;
  const newLines = [];
  let inBrokenFeed = false;
  let currentFeedLines = [];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Détecter le début d'un bloc de feed
    if (line.trim().startsWith('{') && !line.includes('$group') && !line.includes('Account')) {
      currentFeedLines = [line];
      inBrokenFeed = false;
      
      // Regarder les lignes suivantes pour trouver name et url
      let feedName = '';
      let feedUrl = '';
      for (let j = i; j < Math.min(i + 10, lines.length); j++) {
        if (lines[j].includes("name: '")) {
          feedName = lines[j].match(/name: '([^']+)'/)?.[1];
        }
        if (lines[j].includes("url: '")) {
          feedUrl = lines[j].match(/url: '([^']+)'/)?.[1];
        }
        if (feedName && feedUrl) break;
      }
      
      // Vérifier si ce feed est cassé
      const broken = brokenFeeds.find(f => f.name === feedName && f.url === feedUrl);
      if (broken) {
        inBrokenFeed = true;
        modified++;
        console.log(`  ❌ ${broken.country} - ${broken.name} (${broken.error})`);
      }
    }
    
    // Si on est dans un feed cassé, commenter la ligne URL
    if (inBrokenFeed && line.includes("url: '")) {
      const broken = brokenFeeds.find(f => line.includes(f.url));
      if (broken) {
        newLines.push(line.replace(/url: '/, `url: '[${broken.error}] `));
      } else {
        newLines.push(line);
      }
    } else {
      newLines.push(line);
    }
    
    // Fin du bloc de feed
    if (line.trim().startsWith('},')) {
      inBrokenFeed = false;
    }
  }

  // Sauvegarder
  fs.writeFileSync('services/newsFeedService.js', newLines.join('\n'), 'utf8');
  
  console.log(`\n✅ ${modified} flux marqués comme cassés`);
  console.log('\n💡 Les flux cassés sont maintenant préfixés avec [404], [403], [DNS_ERROR], etc.');
  console.log('💡 Exemple: url: \'[404] https://example.com/feed\'');
  console.log('💡 Pour restaurer: cp ' + backupName + ' services/newsFeedService.js');
}

commentBrokenFeeds().catch(console.error);
