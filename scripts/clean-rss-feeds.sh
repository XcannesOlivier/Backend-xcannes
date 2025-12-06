#!/bin/bash

# Script de nettoyage des flux RSS non fonctionnels
# Supprime les flux avec 404, 403, et autres erreurs critiques

echo "🧹 NETTOYAGE DES FLUX RSS NON FONCTIONNELS"
echo "════════════════════════════════════════════════════════"
echo ""

# Backup du fichier original
cp services/newsFeedService.js services/newsFeedService.js.backup.$(date +%Y%m%d_%H%M%S)
echo "✅ Backup créé: services/newsFeedService.js.backup.$(date +%Y%m%d_%H%M%S)"
echo ""

# Compter les flux avant
total_before=$(grep -c "name: '" services/newsFeedService.js)
echo "📊 Flux avant nettoyage: $total_before"
echo ""

# Demander confirmation
read -p "⚠️  Voulez-vous supprimer les flux non fonctionnels (404, 403, DNS errors) ? (o/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Oo]$ ]]
then
    echo "❌ Nettoyage annulé"
    exit 1
fi

echo ""
echo "🗑️  Suppression des flux avec erreurs critiques..."
echo ""

# Liste des flux à supprimer (par URL problématique)
# 404 et domaines morts principalement

node << 'EOF'
const fs = require('fs');

// Lire le fichier
let content = fs.readFileSync('services/newsFeedService.js', 'utf8');

// Liste des domaines/URLs à supprimer (404, DNS errors, 403 persistants)
const urlsToRemove = [
  // 404 Not Found - URLs obsolètes
  'diariandorra.ad',
  'lanacion.com.ar/herramientas/rss',
  'az.trend.az/rss',
  'tribune242.com',
  'akhbar-alkhaleej.com',
  'rtbf.be/rss',
  'amandala.com.bz',
  'bbs.bt/news',
  'centrafrique-presse.info',
  'latercera.com',
  'kathimerini.com.cy',
  'elespectador.com',
  'lagazettedescomores.com',
  'actualite.cd',
  'radiookapi.net',
  'chosun.com/arc/outboundfeeds',
  'crhoy.com',
  'fratmat.info',
  '24sata.hr',
  'granma.cu/rss',
  'dr.dk/nyheder',
  'sundominica.com',
  'albayan.ae',
  'delfi.ee',
  'apnews.com/hub/feed',
  'fanabc.com/amharic',
  'thepoint.gm',
  'formulanews.ge',
  'ghanaweb.com',
  'publinews.gt',
  'odemocratagb.com',
  'laprensa.hn',
  'elheraldo.hn',
  'origo.hu',
  'solomontimes.com',
  'jagran.com',
  'aajtak.intoday.in',
  'kompas.com',
  'alsumaria.tv',
  'alsabaah.iq',
  'tasnimnews.com',
  'irishtimes.com',
  'rte.ie',
  'jamaica-gleaner.com',
  'inform.kz',
  'kabar.kg',
  'parliament.gov.ki',
  'alqabas.com',
  'kpl.gov.la',
  'liberianobserver.com',
  'alwasat.ly',
  'vaterland.li',
  'lrt.lt',
  'lessentiel.lu',
  'novamakedonija.com.mk',
  'sitel.com.mk',
  'bharian.com.my',
  'hmetro.com.my',
  'defimedia.info',
  'eluniversal.com.mx',
  'pacificislandtimes.com',
  'unimedia.info',
  'lagazettedemonaco.com',
  'montsame.mn',
  'sonin.mn',
  'himalkhabar.com',
  'actuniger.com',
  'shabiba.com',
  'monitor.co.ug',
  'newvision.co.ug',
  'uzreport.news',
  'telemetro.com',
  'abc.com.py',
  'ultimahora.com',
  'larepublica.pe',
  'publico.pt',
  'dn.pt',
  'sanmarinortv.sm',
  'samoaobserver.ws',
  'talamua.com',
  'dakaractu.com',
  'nation.sc',
  'channelnewsasia.com',
  'hiiraan.com/rss.php?lang=so',
  'radiotamazuj.org/ar',
  '20min.ch',
  'starnieuws.com',
  'alwihdainfo.com',
  'idnes.cz',
  'republicoftogo.com',
  'matangitonga.to',
  'kanivatonga.nz',
  'trinidadexpress.com',
  'talcualdigital.com',
  
  // DNS Errors - Domaines morts
  'comoresinfos.com',
  'hadas-eritrea.org',
  'lematinhaiti.com',
  'laprensa.com.ni',
  'confidencial.com.ni',
  'lankaatheepa.lk',
  'albaath.news',
  'timorpost.com',
  
  // 403 Forbidden - Bloqués
  'armenpress.am',
  'tolonews.com',
  'alayam.com',
  'lesoir.be',
  'mediapermata.com.bn',
  'phnompenhpost.com',
  'dominicanewsonline.com',
  'gate.ahram.org.eg',
  'alkhaleej.ae',
  'shabait.com',
  'ethiopianreporter.com',
  'france24.com',
  'kathimerini.gr',
  'alghad.com',
  'alrai.com',
  'nation.africa',
  'al-akhbar.com',
  'avas.mv/dv',
  'lexpress.mu',
  'news.abs-cbn.com',
  'thestkittsnevisobserver.com',
  'sudantribune.com/spip.php?page=backend-ar',
  'dinamina.lk',
  'dailynews.co.th',
  'elpais.com.uy',
  'almasdaronline.com',
  'herald.co.zw',
  
  // Autres erreurs critiques
  'jornaldeangola.ao',
  'okaz.com.sa',
  'kuenselonline.com',
  'mmegi.bw',
  'rtbnews.rtb.gov.bn',
  'sidwaya.info',
  'emol.com',
  'eltiempo.com',
  'kcna.kp',
  'news.abidjan.net',
  'politiken.dk',
  'eluniverso.com',
  'gov.sz',
  'observer.org.sz',
  'rss.cnn.com',
  'fijitimes.com',
  'gabonmediatime.com',
  'foroyaa.net',
  'interpressnews.ge',
  'stabroeknews.com',
  'lenouvelliste.com',
  'marshallislandsjournal.com',
  'rss.detik.com',
  'haaretz.co.il',
  'tengrinews.kz',
  'alraimedia.com',
  'kpl.gov.la',
  'delfi.lv',
  'lana.gov.ly',
  'volksblatt.li',
  'wort.lu',
  'lexpress.mg',
  'midi-madagasikara.mg',
  'sun.mv/rss/dv',
  'maliweb.net',
  'lematin.ma',
  'alakhbar.info',
  'naurugov.nr',
  'ekantipur.com',
  'nzherald.co.nz',
  'omandaily.om',
  'tribune.com.pk',
  'prensa.com',
  'looppng.com',
  'elcomercio.pe',
  'raya.com',
  'al-sharq.com',
  'newtimes.co.rw',
  'sknvibes.com',
  'stpdigital.com',
  'awoko.org',
  'pravda.sk',
  'thecitizen.co.tz',
  'tchadinfos.com',
  'togosite.com',
  'tdh.gov.tm',
  'turkmenportal.com',
  'tuvaluislands.com',
  'elobservador.com.uy',
  'sabanews.net',
  'newsday.co.zw',
  'independent.com.mt',
  'letemps.ch/rss',
  'timesofmalta.com',
  'dailypost.vu',
  'ziarulnational.md',
  'garoweonline.com/so',
  '7day.news'
];

let feedsRemoved = 0;
let currentContent = content;

// Pour chaque URL à supprimer
urlsToRemove.forEach(url => {
  // Regex pour trouver le bloc de feed complet
  const regex = new RegExp(`\\s*\\{[^}]*url: ['"][^'"]*${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^'"]*['"][^}]*\\},?`, 'g');
  const matches = currentContent.match(regex);
  
  if (matches) {
    matches.forEach(match => {
      currentContent = currentContent.replace(match, '');
      feedsRemoved++;
    });
  }
});

// Nettoyer les virgules doubles
currentContent = currentContent.replace(/,(\s*),/g, ',');

// Nettoyer les virgules avant les commentaires de pays
currentContent = currentContent.replace(/,(\s*)\/\/ �/g, '\n\n  // �');

// Écrire le fichier nettoyé
fs.writeFileSync('services/newsFeedService.js', currentContent, 'utf8');

console.log(`✅ ${feedsRemoved} flux supprimés`);
EOF

echo ""

# Compter les flux après
total_after=$(grep -c "name: '" services/newsFeedService.js)
removed=$((total_before - total_after))

echo "📊 Flux après nettoyage: $total_after"
echo "🗑️  Flux supprimés: $removed"
echo ""
echo "✅ Nettoyage terminé !"
echo ""
echo "💡 Pour restaurer: cp services/newsFeedService.js.backup.* services/newsFeedService.js"
