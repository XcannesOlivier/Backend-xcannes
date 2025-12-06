const fs = require('fs');

console.log('🔧 Commentage des flux RSS cassés...\n');

// Lire le fichier
let content = fs.readFileSync('./services/newsFeedService.js', 'utf8');

// URLs cassées
const brokenUrls = [
  'diariandorra.ad', 'lanacion.com.ar/herramientas', 'tribune242.com', 'rtbf.be/rss',
  'amandala.com.bz', 'bbs.bt/news', 'centrafrique-presse.info', 'kathimerini.com.cy',
  'elespectador.com', 'actualite.cd', 'radiookapi.net', 'chosun.com/arc',
  'crhoy.com', 'fratmat.info', '24sata.hr', 'granma.cu/rss', 'sundominica.com',
  'delfi.ee', 'apnews.com/hub', 'fanabc.com/amharic', 'thepoint.gm', 'formulanews.ge',
  'ghanaweb.com', 'publinews.gt', 'laprensa.hn', 'elheraldo.hn', 'origo.hu',
  'jagran.com', 'aajtak.intoday', 'kompas.com', 'alsumaria.tv', 'alsabaah.iq',
  'tasnimnews.com', 'irishtimes.com', 'rte.ie', 'jamaica-gleaner.com', 'inform.kz',
  'parliament.gov.ki', 'alqabas.com', 'kpl.gov.la/rss', 'liberianobserver.com',
  'alwasat.ly', 'lrt.lt', 'lessentiel.lu', 'novamakedonija.com', 'sitel.com.mk',
  'bharian.com.my', 'defimedia.info', 'eluniversal.com.mx', 'pacificislandtimes.com',
  'unimedia.info', 'lagazettedemonaco.com', 'montsame.mn', 'sonin.mn', 'himalkhabar.com',
  'actuniger.com', 'shabiba.com', 'monitor.co.ug', 'newvision.co.ug', 'uzreport.news',
  'telemetro.com', 'abc.com.py', 'ultimahora.com', 'larepublica.pe', 'publico.pt',
  'dn.pt', 'sanmarinortv.sm', 'samoaobserver.ws', 'dakaractu.com', 'nation.sc',
  'channelnewsasia.com', 'hiiraan.com/rss.php?lang=so', 'radiotamazuj.org/ar',
  '20min.ch', 'starnieuws.com', 'alwihdainfo.com', 'idnes.cz', 'republicoftogo.com',
  'matangitonga.to', 'kanivatonga.nz', 'trinidadexpress.com', 'talcualdigital.com',
  'comoresinfos.com', 'hadas-eritrea.org', 'lematinhaiti.com', 'laprensa.com.ni',
  'confidencial.com.ni', 'lankaatheepa.lk', 'albaath.news', 'timorpost.com',
  'armenpress.am', 'tolonews.com', 'alayam.com', 'lesoir.be', 'mediapermata.com.bn',
  'phnompenhpost.com', 'dominicanewsonline.com', 'gate.ahram.org.eg', 'alkhaleej.ae',
  'shabait.com', 'ethiopianreporter.com', 'france24.com/fr/rss', 'kathimerini.gr',
  'alghad.com', 'nation.africa', 'al-akhbar.com', 'avas.mv/dv', 'lexpress.mu',
  'news.abs-cbn.com', 'thestkittsnevisobserver.com', 'sudantribune.com/spip',
  'dinamina.lk', 'dailynews.co.th', 'elpais.com.uy/feed', 'almasdaronline.com',
  'herald.co.zw', 'jornaldeangola.ao', 'okaz.com.sa', 'kuenselonline.com',
  'mmegi.bw', 'rtbnews.rtb.gov.bn', 'sidwaya.info', 'emol.com', 'eltiempo.com',
  'kcna.kp', 'news.abidjan.net', 'politiken.dk', 'eluniverso.com', 'gov.sz',
  'observer.org.sz', 'rss.cnn.com', 'fijitimes.com', 'gabonmediatime.com',
  'foroyaa.net', 'interpressnews.ge', 'stabroeknews.com', 'lenouvelliste.com',
  'marshallislandsjournal.com', 'rss.detik.com', 'haaretz.co.il', 'tengrinews.kz',
  'alraimedia.com', 'delfi.lv', 'lana.gov.ly', 'volksblatt.li', 'wort.lu',
  'lexpress.mg', 'midi-madagasikara.mg', 'sun.mv/rss/dv', 'maliweb.net',
  'lematin.ma', 'alakhbar.info', 'naurugov.nr', 'ekantipur.com', 'nzherald.co.nz',
  'omandaily.om', 'tribune.com.pk', 'prensa.com/rss', 'looppng.com', 'elcomercio.pe',
  'raya.com', 'al-sharq.com', 'newtimes.co.rw', 'sknvibes.com', 'stpdigital.com',
  'awoko.org', 'pravda.sk', 'thecitizen.co.tz', 'tchadinfos.com', 'togosite.com',
  'tdh.gov.tm', 'turkmenportal.com', 'tuvaluislands.com', 'elobservador.com.uy',
  'sabanews.net', 'newsday.co.zw', 'independent.com.mt', 'letemps.ch/rss',
  'timesofmalta.com', 'dailypost.vu', 'ziarulnational.md', 'garoweonline.com/so',
  '7day.news', 'expresso.sapo.cv', 'az.trend.az', 'akhbar-alkhaleej.com',
  'latercera.com', 'lagazettedescomores.com', 'dr.dk', 'albayan.ae',
  'odemocratagb.com', 'solomontimes.com', 'alrai.com/rss', 'kabar.kg',
  'vaterland.li', 'hmetro.com.my', 'talamua.com'
];

let commented = 0;

// Pour chaque URL cassée, trouver et commenter le bloc
brokenUrls.forEach(url => {
  const urlPattern = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(\\s*\\{[^}]*url:\\s*['"][^'"]*${urlPattern}[^'"]*['"][^}]*\\},?)`, 'gs');
  
  content = content.replace(regex, (match) => {
    commented++;
    // Commenter chaque ligne du bloc
    return match.split('\n').map(line => {
      if (line.trim() && !line.trim().startsWith('//')) {
        return line.replace(/^(\s*)/, '$1// ') + ' // ❌ BROKEN';
      }
      return line;
    }).join('\n');
  });
});

// Backup
const backupPath = './services/newsFeedService.js.backup.' + Date.now();
fs.writeFileSync(backupPath, fs.readFileSync('./services/newsFeedService.js', 'utf8'));

// Écrire
fs.writeFileSync('./services/newsFeedService.js', content, 'utf8');

console.log(`✅ Backup: ${backupPath}`);
console.log(`✅ ${commented} flux commentés (marqués ❌ BROKEN)\n`);
