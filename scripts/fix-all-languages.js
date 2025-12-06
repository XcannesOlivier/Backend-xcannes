#!/usr/bin/env node

/**
 * Script pour corriger automatiquement tous les flux RSS en anglais
 * et les remplacer par des versions en langues locales authentiques
 */

const fs = require('fs');
const path = require('path');

const SERVICE_FILE = path.join(__dirname, '..', 'services', 'newsFeedService.js');

// Mapping des pays vers leurs flux RSS en langue locale
const LOCAL_FEEDS = {
  'Brazil': [
    { name: 'Folha de S.Paulo', url: 'https://www1.folha.uol.com.br/rss/emcimadahora.xml', language: 'Portuguese', locales: ['pt'] },
    { name: 'O Globo', url: 'https://oglobo.globo.com/rss.xml', language: 'Portuguese', locales: ['pt'] }
  ],
  'India': [
    { name: 'दैनिक जागरण', url: 'https://www.jagran.com/rss/news.xml', language: 'Hindi', locales: ['hi'] },
    { name: 'आज तक', url: 'https://www.aajtak.in/rss/aajtak.xml', language: 'Hindi', locales: ['hi'] }
  ],
  'Indonesia': [
    { name: 'Kompas', url: 'https://www.kompas.com/rss/', language: 'Indonesian', locales: ['id'] },
    { name: 'Detik', url: 'https://rss.detik.com/index.php/detikcom', language: 'Indonesian', locales: ['id'] }
  ],
  'South Korea': [
    { name: '조선일보', url: 'https://www.chosun.com/arc/outboundfeeds/rss/', language: 'Korean', locales: ['ko'] },
    { name: '한겨레', url: 'http://www.hani.co.kr/rss/', language: 'Korean', locales: ['ko'] }
  ],
  'Thailand': [
    { name: 'ไทยรัฐ', url: 'https://www.thairath.co.th/rss/news', language: 'Thai', locales: ['th'] },
    { name: 'เดลินิวส์', url: 'https://www.dailynews.co.th/rss/feed.xml', language: 'Thai', locales: ['th'] }
  ],
  'Vietnam': [
    { name: 'VnExpress', url: 'https://vnexpress.net/rss/tin-moi-nhat.rss', language: 'Vietnamese', locales: ['vi'] },
    { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/tin-moi-nhat.rss', language: 'Vietnamese', locales: ['vi'] }
  ],
  'Turkey': [
    { name: 'Hürriyet', url: 'https://www.hurriyet.com.tr/rss/gundem', language: 'Turkish', locales: ['tr'] },
    { name: 'Sabah', url: 'https://www.sabah.com.tr/rss/gundem.xml', language: 'Turkish', locales: ['tr'] }
  ],
  'Iran': [
    { name: 'ایرنا', url: 'https://www.irna.ir/rss', language: 'Persian', locales: ['fa'] },
    { name: 'تسنیم', url: 'https://www.tasnimnews.com/fa/rss/feed/0/8/0', language: 'Persian', locales: ['fa'] }
  ],
  'Poland': [
    { name: 'Gazeta Wyborcza', url: 'https://rss.gazeta.pl/pub/rss/gazetawyborcza_wiadomosci.xml', language: 'Polish', locales: ['pl'] },
    { name: 'Rzeczpospolita', url: 'https://www.rp.pl/rss/1019.xml', language: 'Polish', locales: ['pl'] }
  ],
  'Ukraine': [
    { name: 'Українська правда', url: 'https://www.pravda.com.ua/rss/', language: 'Ukrainian', locales: ['uk'] },
    { name: 'УНІАН', url: 'https://rss.unian.net/site/news_ukr.rss', language: 'Ukrainian', locales: ['uk'] }
  ],
  'Egypt': [
    { name: 'اليوم السابع', url: 'https://www.youm7.com/rss/SectionRss?SectionID=1', language: 'Arabic', locales: ['ar'] },
    { name: 'الأهرام', url: 'http://gate.ahram.org.eg/rssFeed/Feed.aspx', language: 'Arabic', locales: ['ar'] }
  ],
  'Morocco': [
    { name: 'هسبريس', url: 'https://www.hespress.com/feed', language: 'Arabic', locales: ['ar'] },
    { name: 'le360', url: 'https://fr.le360.ma/rss', language: 'French', locales: ['fr'] }
  ],
  'Algeria': [
    { name: 'الشروق', url: 'https://www.echoroukonline.com/rss', language: 'Arabic', locales: ['ar'] },
    { name: 'النهار', url: 'https://www.ennaharonline.com/rss', language: 'Arabic', locales: ['ar'] }
  ],
  'Tunisia': [
    { name: 'الشروق', url: 'https://www.alchourouk.com/feed', language: 'Arabic', locales: ['ar'] },
    { name: 'Mosaique FM', url: 'https://www.mosaiquefm.net/fr/rss', language: 'French', locales: ['fr'] }
  ],
  'Iraq': [
    { name: 'السومرية', url: 'https://www.alsumaria.tv/xml/rss-ar.xml', language: 'Arabic', locales: ['ar'] },
    { name: 'الصباح', url: 'http://alsabaah.iq/rss.php', language: 'Arabic', locales: ['ar'] }
  ],
  'Syria': [
    { name: 'سانا', url: 'https://www.sana.sy/?feed=rss2', language: 'Arabic', locales: ['ar'] },
    { name: 'البعث', url: 'http://albaath.news/rss', language: 'Arabic', locales: ['ar'] }
  ],
  'Lebanon': [
    { name: 'النهار', url: 'https://www.annahar.com/rss', language: 'Arabic', locales: ['ar'] },
    { name: 'الأخبار', url: 'https://al-akhbar.com/RSS', language: 'Arabic', locales: ['ar'] }
  ],
  'Kuwait': [
    { name: 'القبس', url: 'https://alqabas.com/feed/', language: 'Arabic', locales: ['ar'] },
    { name: 'الراي', url: 'https://www.alraimedia.com/Rss/ar/news', language: 'Arabic', locales: ['ar'] }
  ],
  'Oman': [
    { name: 'الشبيبة', url: 'https://shabiba.com/rss', language: 'Arabic', locales: ['ar'] },
    { name: 'عمان', url: 'https://www.omandaily.om/rss', language: 'Arabic', locales: ['ar'] }
  ],
  'Qatar': [
    { name: 'الراية', url: 'https://www.raya.com/rss/', language: 'Arabic', locales: ['ar'] },
    { name: 'الشرق', url: 'https://www.al-sharq.com/rss', language: 'Arabic', locales: ['ar'] }
  ],
  'UAE': [
    { name: 'الخليج', url: 'https://www.alkhaleej.ae/rss', language: 'Arabic', locales: ['ar'] },
    { name: 'البيان', url: 'https://www.albayan.ae/rss', language: 'Arabic', locales: ['ar'] }
  ],
  'Yemen': [
    { name: 'سبأ', url: 'http://www.sabanews.net/ar/rss.xml', language: 'Arabic', locales: ['ar'] },
    { name: 'المصدر أونلاين', url: 'https://almasdaronline.com/feed', language: 'Arabic', locales: ['ar'] }
  ],
  'Pakistan': [
    { name: 'جنگ', url: 'https://jang.com.pk/rss/1', language: 'Urdu', locales: ['ur'] },
    { name: 'Dawn', url: 'https://www.dawn.com/feeds/home', language: 'Urdu', locales: ['ur'] }
  ],
  'Bangladesh': [
    { name: 'প্রথম আলো', url: 'https://www.prothomalo.com/feed/', language: 'Bengali', locales: ['bn'] },
    { name: 'কালের কণ্ঠ', url: 'https://www.kalerkantho.com/rss.xml', language: 'Bengali', locales: ['bn'] }
  ],
  'Malaysia': [
    { name: 'Berita Harian', url: 'https://www.bharian.com.my/rss/berita-nasional', language: 'Malay', locales: ['ms'] },
    { name: 'Harian Metro', url: 'https://www.hmetro.com.my/rss/terkini', language: 'Malay', locales: ['ms'] }
  ],
  'Philippines': [
    { name: 'Inquirer', url: 'https://www.inquirer.net/fullfeed', language: 'Filipino', locales: ['tl'] },
    { name: 'Rappler', url: 'https://www.rappler.com/feed/', language: 'Filipino', locales: ['tl'] }
  ],
  'Nepal': [
    { name: 'कान्तिपुर', url: 'https://ekantipur.com/rss', language: 'Nepali', locales: ['ne'] },
    { name: 'हिमाल खबर', url: 'https://www.himalkhabar.com/rss', language: 'Nepali', locales: ['ne'] }
  ],
  'Sri Lanka': [
    { name: 'දිනමිණ', url: 'https://www.dinamina.lk/feed/', language: 'Sinhala', locales: ['si'] },
    { name: 'லங்கா தீபம்', url: 'http://www.lankaatheepa.lk/rss', language: 'Tamil', locales: ['ta'] }
  ],
  'Cambodia': [
    { name: 'ភ្នំពេញប៉ុស្តិ៍', url: 'https://www.phnompenhpost.com/rss.xml', language: 'Khmer', locales: ['km'] },
    { name: 'Khmer Times', url: 'https://www.khmertimeskh.com/feed/', language: 'Khmer', locales: ['km'] }
  ],
  'Laos': [
    { name: 'ຂ່າວສານລາວ', url: 'http://www.kpl.gov.la/rss.xml', language: 'Lao', locales: ['lo'] },
    { name: 'Lao News Agency', url: 'http://kpl.gov.la/En/rss.xml', language: 'Lao', locales: ['lo'] }
  ],
  'Mongolia': [
    { name: 'Монцамэ', url: 'https://montsame.mn/mn/rss', language: 'Mongolian', locales: ['mn'] },
    { name: 'Өдрийн сонин', url: 'https://www.sonin.mn/rss', language: 'Mongolian', locales: ['mn'] }
  ],
  'Kazakhstan': [
    { name: 'Tengrinews', url: 'https://tengrinews.kz/rss/', language: 'Russian', locales: ['ru', 'kk'] },
    { name: 'Kazinform', url: 'https://www.inform.kz/ru/rss', language: 'Russian', locales: ['ru', 'kk'] }
  ],
  'Uzbekistan': [
    { name: 'UzReport', url: 'https://uzreport.news/rss', language: 'Uzbek', locales: ['uz'] },
    { name: 'Газета.uz', url: 'https://www.gazeta.uz/ru/rss/', language: 'Russian', locales: ['ru', 'uz'] }
  ],
  'Kyrgyzstan': [
    { name: 'Kabar', url: 'http://kabar.kg/rss/news.rss', language: 'Russian', locales: ['ru', 'ky'] },
    { name: '24.kg', url: 'https://24.kg/rss/', language: 'Russian', locales: ['ru', 'ky'] }
  ],
  'Tajikistan': [
    { name: 'Ховар', url: 'http://khovar.tj/rus/feed/', language: 'Russian', locales: ['ru', 'tg'] },
    { name: 'Asia-Plus', url: 'https://asiaplustj.info/ru/rss', language: 'Russian', locales: ['ru', 'tg'] }
  ],
  'Turkmenistan': [
    { name: 'TDH', url: 'http://tdh.gov.tm/rss/news.xml', language: 'Turkmen', locales: ['tk'] },
    { name: 'Türkmenportal', url: 'https://turkmenportal.com/rss', language: 'Turkmen', locales: ['tk'] }
  ],
  'Georgia': [
    { name: 'ინტერპრესნიუსი', url: 'https://interpressnews.ge/ka/rss/', language: 'Georgian', locales: ['ka'] },
    { name: 'ფორმულა', url: 'https://formulanews.ge/RSS/News', language: 'Georgian', locales: ['ka'] }
  ],
  'Hungary': [
    { name: 'Index', url: 'https://index.hu/24ora/rss/', language: 'Hungarian', locales: ['hu'] },
    { name: 'Origo', url: 'https://www.origo.hu/contentpartner/rss/origoall/origo.rss', language: 'Hungarian', locales: ['hu'] }
  ],
  'Czech Republic': [
    { name: 'iDNES', url: 'https://www.idnes.cz/rss.aspx', language: 'Czech', locales: ['cs'] },
    { name: 'Aktuálně', url: 'https://www.aktualne.cz/rss/', language: 'Czech', locales: ['cs'] }
  ],
  'Slovakia': [
    { name: 'SME', url: 'https://www.sme.sk/rss-title', language: 'Slovak', locales: ['sk'] },
    { name: 'Pravda', url: 'https://www.pravda.sk/rss/', language: 'Slovak', locales: ['sk'] }
  ],
  'Romania': [
    { name: 'Adevărul', url: 'https://adevarul.ro/rss', language: 'Romanian', locales: ['ro'] },
    { name: 'Digi24', url: 'https://www.digi24.ro/rss', language: 'Romanian', locales: ['ro'] }
  ],
  'Bulgaria': [
    { name: 'Dnevnik', url: 'https://www.dnevnik.bg/rss/', language: 'Bulgarian', locales: ['bg'] },
    { name: '24 часа', url: 'https://www.24chasa.bg/rss', language: 'Bulgarian', locales: ['bg'] }
  ],
  'Serbia': [
    { name: 'Блиц', url: 'https://www.blic.rs/rss/vesti', language: 'Serbian', locales: ['sr'] },
    { name: 'Курир', url: 'https://www.kurir.rs/rss', language: 'Serbian', locales: ['sr'] }
  ],
  'Croatia': [
    { name: 'Večernji list', url: 'https://www.vecernji.hr/rss', language: 'Croatian', locales: ['hr'] },
    { name: '24sata', url: 'https://www.24sata.hr/feeds/latest.xml', language: 'Croatian', locales: ['hr'] }
  ],
  'Slovenia': [
    { name: 'Delo', url: 'https://www.delo.si/rss', language: 'Slovenian', locales: ['sl'] },
    { name: '24ur', url: 'https://www.24ur.com/rss', language: 'Slovenian', locales: ['sl'] }
  ],
  'Greece': [
    { name: 'Καθημερινή', url: 'https://www.kathimerini.gr/rss', language: 'Greek', locales: ['el'] },
    { name: 'Το Βήμα', url: 'https://www.tovima.gr/feed/', language: 'Greek', locales: ['el'] }
  ],
  'Albania': [
    { name: 'Gazeta Shqiptare', url: 'http://www.gazeta-shqip.com/rss.xml', language: 'Albanian', locales: ['sq'] },
    { name: 'Panorama', url: 'https://www.panorama.com.al/feed/', language: 'Albanian', locales: ['sq'] }
  ],
  'North Macedonia': [
    { name: 'Нова Македонија', url: 'https://www.novamakedonija.com.mk/rss.xml', language: 'Macedonian', locales: ['mk'] },
    { name: 'Сител', url: 'https://sitel.com.mk/rss', language: 'Macedonian', locales: ['mk'] }
  ],
  'Bosnia and Herzegovina': [
    { name: 'Oslobođenje', url: 'https://www.oslobodjenje.ba/rss', language: 'Bosnian', locales: ['bs'] },
    { name: 'Klix', url: 'https://www.klix.ba/rss', language: 'Bosnian', locales: ['bs'] }
  ],
  'Kosovo': [
    { name: 'Koha Ditore', url: 'https://www.koha.net/rss/', language: 'Albanian', locales: ['sq'] },
    { name: 'Telegrafi', url: 'https://telegrafi.com/feed/', language: 'Albanian', locales: ['sq'] }
  ],
  'Montenegro': [
    { name: 'Дан', url: 'https://www.dan.co.me/?feed=rss2', language: 'Montenegrin', locales: ['sr'] },
    { name: 'Вијести', url: 'https://www.vijesti.me/rss', language: 'Montenegrin', locales: ['sr'] }
  ],
  'Lithuania': [
    { name: 'Delfi', url: 'https://www.delfi.lt/rss/main.xml', language: 'Lithuanian', locales: ['lt'] },
    { name: '15min', url: 'https://www.15min.lt/rss', language: 'Lithuanian', locales: ['lt'] }
  ],
  'Latvia': [
    { name: 'Delfi', url: 'https://www.delfi.lv/rss/', language: 'Latvian', locales: ['lv'] },
    { name: 'Tvnet', url: 'https://www.tvnet.lv/rss', language: 'Latvian', locales: ['lv'] }
  ],
  'Estonia': [
    { name: 'Postimees', url: 'https://www.postimees.ee/rss', language: 'Estonian', locales: ['et'] },
    { name: 'Delfi', url: 'https://www.delfi.ee/rss', language: 'Estonian', locales: ['et'] }
  ],
  'Finland': [
    { name: 'Helsingin Sanomat', url: 'https://www.hs.fi/rss/tuoreimmat.xml', language: 'Finnish', locales: ['fi'] },
    { name: 'Ilta-Sanomat', url: 'https://www.is.fi/rss/tuoreimmat.xml', language: 'Finnish', locales: ['fi'] }
  ],
  'Sweden': [
    { name: 'Dagens Nyheter', url: 'https://www.dn.se/rss/', language: 'Swedish', locales: ['sv'] },
    { name: 'Aftonbladet', url: 'https://rss.aftonbladet.se/rss2/small/pages/sections/senastenytt/', language: 'Swedish', locales: ['sv'] }
  ],
  'Norway': [
    { name: 'Aftenposten', url: 'https://www.aftenposten.no/rss', language: 'Norwegian', locales: ['no'] },
    { name: 'VG', url: 'https://www.vg.no/rss/feed/', language: 'Norwegian', locales: ['no'] }
  ],
  'Denmark': [
    { name: 'Politiken', url: 'https://politiken.dk/rss/', language: 'Danish', locales: ['da'] },
    { name: 'DR', url: 'https://www.dr.dk/nyheder/service/feeds/allenyheder', language: 'Danish', locales: ['da'] }
  ],
  'Iceland': [
    { name: 'Morgunblaðið', url: 'https://www.mbl.is/feeds/togt/', language: 'Icelandic', locales: ['is'] },
    { name: 'RÚV', url: 'https://www.ruv.is/rss/frettir', language: 'Icelandic', locales: ['is'] }
  ],
  'Mexico': [
    { name: 'El Universal', url: 'https://www.eluniversal.com.mx/rss.xml', language: 'Spanish', locales: ['es'] },
    { name: 'La Jornada', url: 'https://www.jornada.com.mx/rss/edicion.xml', language: 'Spanish', locales: ['es'] }
  ],
  'Argentina': [
    { name: 'Clarín', url: 'https://www.clarin.com/rss/lo-ultimo/', language: 'Spanish', locales: ['es'] },
    { name: 'La Nación', url: 'https://www.lanacion.com.ar/arcio/rss/', language: 'Spanish', locales: ['es'] }
  ],
  'Colombia': [
    { name: 'El Tiempo', url: 'https://www.eltiempo.com/rss/colombia.xml', language: 'Spanish', locales: ['es'] },
    { name: 'El Espectador', url: 'https://www.elespectador.com/rss/', language: 'Spanish', locales: ['es'] }
  ],
  'Peru': [
    { name: 'El Comercio', url: 'https://elcomercio.pe/feed/', language: 'Spanish', locales: ['es'] },
    { name: 'La República', url: 'https://larepublica.pe/feed', language: 'Spanish', locales: ['es'] }
  ],
  'Chile': [
    { name: 'El Mercurio', url: 'http://www.emol.com/rss/rss.asp', language: 'Spanish', locales: ['es'] },
    { name: 'La Tercera', url: 'https://www.latercera.com/feed/', language: 'Spanish', locales: ['es'] }
  ],
  'Venezuela': [
    { name: 'El Nacional', url: 'https://www.elnacional.com/feed/', language: 'Spanish', locales: ['es'] },
    { name: 'El Universal', url: 'https://www.eluniversal.com/rss/', language: 'Spanish', locales: ['es'] }
  ],
  'Ecuador': [
    { name: 'El Comercio', url: 'https://www.elcomercio.com/feed/', language: 'Spanish', locales: ['es'] },
    { name: 'El Universo', url: 'https://www.eluniverso.com/rss/', language: 'Spanish', locales: ['es'] }
  ],
  'Bolivia': [
    { name: 'La Razón', url: 'https://www.la-razon.com/feed/', language: 'Spanish', locales: ['es'] },
    { name: 'El Deber', url: 'https://eldeber.com.bo/rss.php', language: 'Spanish', locales: ['es'] }
  ],
  'Paraguay': [
    { name: 'ABC Color', url: 'https://www.abc.com.py/feed/', language: 'Spanish', locales: ['es'] },
    { name: 'Última Hora', url: 'https://www.ultimahora.com/rss', language: 'Spanish', locales: ['es'] }
  ],
  'Uruguay': [
    { name: 'El País', url: 'https://www.elpais.com.uy/rss/', language: 'Spanish', locales: ['es'] },
    { name: 'El Observador', url: 'https://www.elobservador.com.uy/rss/', language: 'Spanish', locales: ['es'] }
  ]
};

console.log('🔧 Correction automatique des flux RSS en langues locales\n');
console.log(`📊 ${Object.keys(LOCAL_FEEDS).length} pays à corriger\n`);

// Lire le fichier
let content = fs.readFileSync(SERVICE_FILE, 'utf8');
let corrections = 0;

// Pour chaque pays dans le mapping
for (const [country, feeds] of Object.entries(LOCAL_FEEDS)) {
  console.log(`\n🌍 ${country}:`);
  
  // Chercher la section du pays dans le fichier
  const countryPattern = new RegExp(`// �[A-Z]{2} ${country}\\s+{[^}]+name: '[^']+',\\s+url: '[^']+',\\s+language: 'English',\\s+country: '${country}'`, 'g');
  
  const matches = content.match(countryPattern);
  
  if (matches && feeds.length >= 2) {
    // Extraire la section complète (2 flux)
    const sectionStart = content.indexOf(`// �`);
    const nextCountryIndex = content.indexOf(`\n  // �`, sectionStart + 1);
    
    // Construire le nouveau contenu pour ce pays
    const flag = content.match(new RegExp(`// (�[A-Z]{2}) ${country}`))?.[1] || '🌍';
    const newFeeds = `  // ${flag} ${country}\n` +
      feeds.map(feed => 
        `  {\n` +
        `    name: '${feed.name}',\n` +
        `    url: '${feed.url}',\n` +
        `    language: '${feed.language}',\n` +
        `    country: '${country}',\n` +
        `    locales: ${JSON.stringify(feed.locales)}\n` +
        `  }`
      ).join(',\n');
    
    // Remplacer dans le contenu
    const oldSection = content.match(new RegExp(`// ${flag} ${country}[\\s\\S]*?(?=\\n  // �|$)`))?.[0];
    if (oldSection) {
      content = content.replace(oldSection, newFeeds);
      corrections++;
      console.log(`  ✅ Corrigé avec ${feeds[0].language}`);
    }
  } else {
    console.log(`  ⏭️  Déjà corrigé ou non trouvé`);
  }
}

// Écrire le fichier modifié
fs.writeFileSync(SERVICE_FILE, content, 'utf8');

console.log(`\n\n✅ Correction terminée !`);
console.log(`📝 ${corrections} pays corrigés`);
console.log(`\n🔄 Redémarrez le service pour appliquer les changements:`);
console.log(`   pm2 restart xcannes-newsfeed\n`);
