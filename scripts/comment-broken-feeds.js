const fs = require('fs');
const path = require('path');

console.log('🔧 Commentage des flux RSS cassés...\n');

// Lire le fichier
const filePath = path.join(__dirname, '../services/newsFeedService.js');
let content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

// URLs cassées identifiées lors du test
const brokenUrls = [
  // 404 Not Found
  'diariandorra.ad', 'lanacion.com.ar/herramientas/rss', 'az.trend.az/rss', 'tribune242.com',
  'akhbar-alkhaleej.com', 'rtbf.be/rss', 'amandala.com.bz', 'bbs.bt/news',
  'centrafrique-presse.info', 'latercera.com', 'kathimerini.com.cy', 'elespectador.com',
  'lagazettedescomores.com', 'actualite.cd', 'radiookapi.net', 'chosun.com/arc/outboundfeeds',
  'crhoy.com', 'fratmat.info', '24sata.hr', 'granma.cu/rss', 'dr.dk/nyheder',
  'sundominica.com', 'albayan.ae', 'delfi.ee', 'apnews.com/hub/feed', 'fanabc.com/amharic',
  'thepoint.gm', 'formulanews.ge', 'ghanaweb.com', 'publinews.gt', 'odemocratagb.com',
  'laprensa.hn', 'elheraldo.hn', 'origo.hu', 'solomontimes.com', 'jagran.com',
  'aajtak.intoday.in', 'kompas.com', 'alsumaria.tv', 'alsabaah.iq', 'tasnimnews.com',
  'irishtimes.com', 'rte.ie', 'jamaica-gleaner.com', 'inform.kz', 'kabar.kg',
  'parliament.gov.ki', 'alqabas.com', 'kpl.gov.la', 'liberianobserver.com', 'alwasat.ly',
  'vaterland.li', 'lrt.lt', 'lessentiel.lu', 'novamakedonija.com.mk', 'sitel.com.mk',
  'bharian.com.my', 'hmetro.com.my', 'defimedia.info', 'eluniversal.com.mx',
  'pacificislandtimes.com', 'unimedia.info', 'lagazettedemonaco.com', 'montsame.mn',
  'sonin.mn', 'himalkhabar.com', 'actuniger.com', 'shabiba.com', 'monitor.co.ug',
  'newvision.co.ug', 'uzreport.news', 'telemetro.com', 'abc.com.py', 'ultimahora.com',
  'larepublica.pe', 'publico.pt', 'dn.pt', 'sanmarinortv.sm', 'samoaobserver.ws',
  'talamua.com', 'dakaractu.com', 'nation.sc', 'channelnewsasia.com',
  'hiiraan.com/rss.php?lang=so', 'radiotamazuj.org/ar', '20min.ch', 'starnieuws.com',
  'alwihdainfo.com', 'idnes.cz', 'republicoftogo.com', 'matangitonga.to',
  'kanivatonga.nz', 'trinidadexpress.com', 'talcualdigital.com',
  
  // DNS Errors
  'comoresinfos.com', 'hadas-eritrea.org', 'lematinhaiti.com', 'laprensa.com.ni',
  'confidencial.com.ni', 'lankaatheepa.lk', 'albaath.news', 'timorpost.com',
  
  // 403 Forbidden
  'armenpress.am', 'tolonews.com', 'alayam.com', 'lesoir.be', 'mediapermata.com.bn',
  'phnompenhpost.com', 'dominicanewsonline.com', 'gate.ahram.org.eg', 'alkhaleej.ae',
  'shabait.com', 'ethiopianreporter.com', 'france24.com', 'kathimerini.gr',
  'alghad.com', 'alrai.com', 'nation.africa', 'al-akhbar.com', 'avas.mv/dv',
  'lexpress.mu', 'news.abs-cbn.com', 'thestkittsnevisobserver.com',
  'sudantribune.com/spip.php?page=backend-ar', 'dinamina.lk', 'dailynews.co.th',
  'elpais.com.uy', 'almasdaronline.com', 'herald.co.zw',
  
  // Autres erreurs
  'jornaldeangola.ao', 'okaz.com.sa', 'kuenselonline.com', 'mmegi.bw',
  'rtbnews.rtb.gov.bn', 'sidwaya.info', 'emol.com', 'eltiempo.com', 'kcna.kp',
  'news.abidjan.net', 'politiken.dk', 'eluniverso.com', 'gov.sz', 'observer.org.sz',
  'rss.cnn.com', 'fijitimes.com', 'gabonmediatime.com', 'foroyaa.net',
  'interpressnews.ge', 'stabroeknews.com', 'lenouvelliste.com',
  'marshallislandsjournal.com', 'rss.detik.com', 'haaretz.co.il', 'tengrinews.kz',
  'alraimedia.com', 'kpl.gov.la', 'delfi.lv', 'lana.gov.ly', 'volksblatt.li',
  'wort.lu', 'lexpress.mg', 'midi-madagasikara.mg', 'sun.mv/rss/dv', 'maliweb.net',
  'lematin.ma', 'alakhbar.info', 'naurugov.nr', 'ekantipur.com', 'nzherald.co.nz',
  'omandaily.om', 'tribune.com.pk', 'prensa.com', 'looppng.com', 'elcomercio.pe',
  'raya.com', 'al-sharq.com', 'newtimes.co.rw', 'sknvibes.com', 'stpdigital.com',
  'awoko.org', 'pravda.sk', 'thecitizen.co.tz', 'tchadinfos.com', 'togosite.com',
  'tdh.gov.tm', 'turkmenportal.com', 'tuvaluislands.com', 'elobservador.com.uy',
  'sabanews.net', 'newsday.co.zw', 'independent.com.mt', 'letemps.ch/rss',
  'timesofmalta.com', 'dailypost.vu', 'ziarulnational.md', 'garoweonline.com/so',
  '7day.news', 'expresso.sapo.cv'
];

let commented = 0;
let inFeedBlock = false;
let feedStartLine = -1;
let currentFeedHasBrokenUrl = false;

const newLines = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Détection du début d'un bloc de feed
  if (line.trim().startsWith('{') && i > 0 && lines[i-1].includes('name:')) {
    inFeedBlock = true;
    feedStartLine = i - 1;
    currentFeedHasBrokenUrl = false;
  }
  
  // Vérifier si l'URL est cassée
  if (inFeedBlock && line.includes('url:')) {
    const isBroken = brokenUrls.some(brokenUrl => line.includes(brokenUrl));
    if (isBroken) {
      currentFeedHasBrokenUrl = true;
    }
  }
  
  // Fin du bloc de feed
  if (inFeedBlock && line.trim().startsWith('},')) {
    if (currentFeedHasBrokenUrl) {
      // Commenter toutes les lignes du bloc
      for (let j = feedStartLine; j <= i; j++) {
        if (newLines[j] && !newLines[j].trimStart().startsWith('//')) {
          newLines[j] = '  // ' + lines[j].trimStart() + ' // ❌ BROKEN';
        }
      }
      commented++;
    }
    inFeedBlock = false;
    currentFeedHasBrokenUrl = false;
  }
  
  newLines.push(line);
}

// Backup
const backupPath = filePath + '.backup.' + Date.now();
fs.writeFileSync(backupPath, content, 'utf8');
console.log(`✅ Backup créé: ${path.basename(backupPath)}`);

// Écrire le fichier modifié
fs.writeFileSync(filePath, newLines.join('\n'), 'utf8');

console.log(`✅ ${commented} flux commentés (marqués ❌ BROKEN)`);
console.log(`\n💡 Les flux cassés sont maintenant commentés et facilement identifiables`);
console.log(`💡 Pour restaurer: cp ${backupPath} ${filePath}`);
