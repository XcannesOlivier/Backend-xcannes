require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const Parser = require('rss-parser');
const { mongoClient } = require('../utils/mongoClient');

const RSS_REQUEST_TIMEOUT_MS = parseInt(process.env.RSS_REQUEST_TIMEOUT_MS || '8000', 10);

const parser = new Parser({
  timeout: RSS_REQUEST_TIMEOUT_MS,
  customFields: {
    item: [
      ['media:content', 'media:content', {keepArray: true}],
      ['media:thumbnail', 'media:thumbnail', {keepArray: true}],
      ['enclosure', 'enclosure']
    ]
  }
});
const COLLECTION_NAME = 'news_articles';
const MAX_ARTICLES_PER_FEED = 20;
const BATCH_SIZE = 20; // Nombre de flux à traiter en parallèle
const DELAY_BETWEEN_BATCHES = 2000; // 2 secondes entre chaque lot

/**
 * Configuration des flux RSS par pays/langue
 */
const RSS_FEEDS = [
  // 🇦🇫 Afghanistan
  {
    name: 'آریانا نیوز',
    url: 'https://ariananews.af/fa/feed/',
    language: 'Dari',
    country: 'Afghanistan',
    locales: ["fa"]
  },

  // 🇦🇱 Albania
  {
    name: 'Balkanweb',
    url: 'https://www.balkanweb.com/feed/',
    language: 'Albanian',
    country: 'Albania',
    locales: ["sq"]
  },

  // 🇩🇿 Algeria
  {
    name: 'TSA Algérie',
    url: 'https://www.tsa-algerie.com/feed/',
    language: 'French',
    country: 'Algeria',
    locales: ["fr"]
  },

  // 🇦🇩 Andorra
  {
    name: 'Ara Andorra',
    url: 'https://www.ara.ad/rss',
    language: 'Catalan',
    country: 'Andorra',
    locales: ["ca"]
  },

  // 🇦🇴 Angola
  {
    name: 'Expansão',
    url: 'https://www.expansao.co.ao/rss/',
    language: 'Portuguese',
    country: 'Angola',
    locales: ["pt"]
  },

  // 🇦🇬 Antigua and Barbuda
  {
    name: 'Antigua News Room',
    url: 'https://antiguanewsroom.com/feed/',
    language: 'English',
    country: 'Antigua and Barbuda',
    locales: ["en"]
  },

  // 🇦🇷 Argentina
  {
    name: 'Clarín',
    url: 'https://www.clarin.com/rss/lo-ultimo/',
    language: 'Spanish',
    country: 'Argentina',
    locales: ["es"]
  },

  // 🇦🇲 Armenia
  {
    name: 'News.am',
    url: 'https://news.am/arm/rss/',
    language: 'Armenian',
    country: 'Armenia',
    locales: ["hy"]
  },

  // 🇦🇺 Australia
  {
    name: 'ABC News Australia',
    url: 'https://www.abc.net.au/news/feed/51120/rss.xml',
    language: 'English',
    country: 'Australia',
    locales: ["en"]
  },

  // 🇦🇹 Austria
  {
    name: 'Der Standard',
    url: 'https://www.derstandard.at/rss',
    language: 'German',
    country: 'Austria',
    locales: ["de"]
  },

  // 🇦🇿 Azerbaijan
  {
    name: 'Modern.az',
    url: 'https://modern.az/rss/',
    language: 'Azerbaijani',
    country: 'Azerbaijan',
    locales: ["az"]
  },

  // 🇧🇸 Bahamas
  {
    name: 'Eyewitness News',
    url: 'https://ewnews.com/feed/',
    language: 'English',
    country: 'Bahamas',
    locales: ["en"]
  },

  // 🇧🇭 Bahrain
  {
    name: 'Bahrain This Week',
    url: 'https://www.bahrainthisweek.com/feed/',
    language: 'English',
    country: 'Bahrain',
    locales: ["ar","en"]
  },

  // 🇧🇩 Bangladesh
  {
    name: 'প্রথম আলো',
    url: 'https://www.prothomalo.com/feed/',
    language: 'Bengali',
    country: 'Bangladesh',
    locales: ["bn"]
  },

  // 🇧🇧 Barbados
  {
    name: 'Nation News',
    url: 'https://nationnews.com/feed/',
    language: 'English',
    country: 'Barbados',
    locales: ["en"]
  },

  // 🇧🇾 Belarus
  {
    name: 'BelTA',
    url: 'https://www.belta.by/rss',
    language: 'Belarusian',
    country: 'Belarus',
    locales: ["be","ru"]
  },

  // 🇧🇪 Belgium
  {
    name: 'VRT NWS',
    url: 'https://www.vrt.be/vrtnws/nl.rss.articles.xml',
    language: 'Dutch',
    country: 'Belgium',
    locales: ["nl"]
  },

  // 🇧🇿 Belize
  {
    name: 'The San Pedro Sun',
    url: 'https://sanpedrosun.com/feed/',
    language: 'English',
    country: 'Belize',
    locales: ["en"]
  },

  // 🇧🇯 Benin
  {
    name: 'La Nouvelle Tribune',
    url: 'https://lanouvelletribune.info/feed/',
    language: 'French',
    country: 'Benin',
    locales: ["fr"]
  },

  // 🇧🇹 Bhutan
  {
    name: 'The Bhutanese',
    url: 'https://thebhutanese.bt/feed/',
    language: 'English',
    country: 'Bhutan',
    locales: ["dz","en"]
  },

  // 🇧🇴 Bolivia
  {
    name: 'La Razón',
    url: 'https://www.la-razon.com/feed/',
    language: 'Spanish',
    country: 'Bolivia',
    locales: ["es"]
  },

  // 🇧🇦 Bosnia and Herzegovina
  {
    name: 'Klix.ba',
    url: 'https://www.klix.ba/rss',
    language: 'Bosnian',
    country: 'Bosnia and Herzegovina',
    locales: ["bs"]
  },

  // 🇧🇼 Botswana
  {
    name: 'The Botswana Gazette',
    url: 'https://thegazette.news/feed/',
    language: 'English',
    country: 'Botswana',
    locales: ["en"]
  },

  // 🇧🇷 Brazil
  {
    name: 'G1',
    url: 'https://g1.globo.com/rss/g1/',
    language: 'Portuguese',
    country: 'Brazil',
    locales: ["pt"]
  },

  // 🇧🇳 Brunei
  {
    name: 'The Scoop',
    url: 'https://thescoop.co/feed/',
    language: 'Malay',
    country: 'Brunei',
    locales: ["ms","en"]
  },

  // 🇧🇬 Bulgaria
  {
    name: 'Dnevnik',
    url: 'https://www.dnevnik.bg/rss/',
    language: 'Bulgarian',
    country: 'Bulgaria',
    locales: ["bg"]
  },

  // 🇧🇫 Burkina Faso
  {
    name: 'Le Faso',
    url: 'https://lefaso.net/spip.php?page=backend',
    language: 'French',
    country: 'Burkina Faso',
    locales: ["fr"]
  },

  // 🇧🇮 Burundi
  {
    name: 'Iwacu',
    url: 'https://www.iwacu-burundi.org/feed/',
    language: 'French',
    country: 'Burundi',
    locales: ["fr","rn"]
  },

  // 🇰🇭 Cambodia
  {
    name: 'Khmer Times',
    url: 'https://www.khmertimeskh.com/feed/',
    language: 'Khmer',
    country: 'Cambodia',
    locales: ["km"]
  },

  // 🇨🇲 Cameroon
  {
    name: 'Journal du Cameroun',
    url: 'https://www.journalducameroun.com/feed/',
    language: 'French',
    country: 'Cameroon',
    locales: ["fr","en"]
  },

  // 🇨🇻 Cape Verde
  {
    name: 'A Nação',
    url: 'https://anacao.cv/feed/',
    language: 'Portuguese',
    country: 'Cape Verde',
    locales: ["pt"]
  },

  // 🇨🇫 Central African Republic
  {
    name: 'Corbeau News Centrafrique',
    url: 'https://corbeaunews-centrafrique.org/feed/',
    language: 'French',
    country: 'Central African Republic',
    locales: ["fr","sg"]
  },

  // 🇹🇩 Chad
  {
    name: 'AllAfrica Chad',
    url: 'https://allafrica.com/tools/headlines/rdf/chad/headlines.rdf',
    language: 'English',
    country: 'Chad',
    locales: ["fr","en"]
  },

  // 🇨🇳 China
  {
    name: 'RFI Chinese',
    url: 'https://www.rfi.fr/cn/rss',
    language: 'Chinese',
    country: 'China',
    locales: ["zh"]
  },

  // 🇨🇴 Colombia
  {
    name: 'RCN Radio',
    url: 'https://www.rcnradio.com/rss.xml',
    language: 'Spanish',
    country: 'Colombia',
    locales: ["es"]
  },

  // 🇰🇲 Comoros
  {
    name: 'AllAfrica Comoros',
    url: 'https://allafrica.com/tools/headlines/rdf/comoros/headlines.rdf',
    language: 'English',
    country: 'Comoros',
    locales: ["fr","ar","en"]
  },

  // 🇨🇬 Congo
  {
    name: 'Les Dépêches de Brazzaville',
    url: 'https://www.adiac-congo.com/rss.xml',
    language: 'French',
    country: 'Congo',
    locales: ["fr"]
  },

  // 🇨🇷 Costa Rica
  {
    name: 'La Nación',
    url: 'https://www.nacion.com/rss/',
    language: 'Spanish',
    country: 'Costa Rica',
    locales: ["es"]
  },

  // �🇮 Côte d'Ivoire
  {
    name: 'AllAfrica Côte d\'Ivoire',
    url: 'https://allafrica.com/tools/headlines/rdf/cotedivoire/headlines.rdf',
    language: 'English',
    country: 'Côte d\'Ivoire',
    locales: ["fr","en"]
  },

  // 🇭🇷 Croatia
  {
    name: 'Večernji list',
    url: 'https://www.vecernji.hr/rss',
    language: 'Croatian',
    country: 'Croatia',
    locales: ["hr"]
  },

  // 🇨🇺 Cuba
  {
    name: 'Cubadebate',
    url: 'http://www.cubadebate.cu/feed/',
    language: 'Spanish',
    country: 'Cuba',
    locales: ["es"]
  },

  // 🇨🇾 Cyprus
  {
    name: 'Σίγμα Live',
    url: 'https://www.sigmalive.com/rss',
    language: 'Greek',
    country: 'Cyprus',
    locales: ["el"]
  },

  // 🇨🇿 Czech Republic
  {
    name: 'Aktuálně',
    url: 'https://www.aktualne.cz/rss/',
    language: 'Czech',
    country: 'Czech Republic',
    locales: ["cs"]
  },

  // 🌐 Democratic Republic of the Congo
  {
    name: 'Radio Okapi',
    url: 'https://www.radiookapi.net/feed',
    language: 'French',
    country: 'Democratic Republic of the Congo',
    locales: ["fr","ln","sw"]
  },

  // 🇩🇰 Denmark
  {
    name: 'DR Nyheder',
    url: 'https://www.dr.dk/nyheder/service/feeds/allenyheder',
    language: 'Danish',
    country: 'Denmark',
    locales: ["da"]
  },

  // 🇩🇯 Djibouti
  {
    name: 'La Nation Djibouti',
    url: 'http://www.lanation.dj/feed/',
    language: 'French',
    country: 'Djibouti',
    locales: ["fr"]
  },

  // 🇩🇲 Dominica
  {
    name: 'Caribbean National Weekly',
    url: 'https://caribbeannationalweekly.com/feed/',
    language: 'English',
    country: 'Dominica',
    locales: ["en"]
  },

  // 🇩🇴 Dominican Republic
  {
    name: 'Diario Libre',
    url: 'https://www.diariolibre.com/rss/portada.xml',
    language: 'Spanish',
    country: 'Dominican Republic',
    locales: ["es"]
  },

  // 🇪🇨 Ecuador
  {
    name: 'El Comercio',
    url: 'https://www.elcomercio.com/rss/',
    language: 'Spanish',
    country: 'Ecuador',
    locales: ["es"]
  },

  // 🇪🇬 Egypt
  {
    name: 'Mada Masr',
    url: 'https://www.madamasr.com/en/feed/',
    language: 'English',
    country: 'Egypt',
    locales: ["en"]
  },

  // 🇸🇻 El Salvador
  {
    name: 'El Diario de Hoy',
    url: 'https://www.elsalvador.com/feed/',
    language: 'Spanish',
    country: 'El Salvador',
    locales: ["es"]
  },

  // 🇬🇶 Equatorial Guinea
  {
    name: 'Ahora EG',
    url: 'https://ahoraeg.com/feed/',
    language: 'Spanish',
    country: 'Equatorial Guinea',
    locales: ["es"]
  },

  // 🇪🇷 Eritrea
  {
    name: 'Eritrea Live (ERENA)',
    url: 'https://erena.org/feed/',
    language: 'English',
    country: 'Eritrea',
    locales: ["ti","ar","en"]
  },

  // 🇪🇪 Estonia
  {
    name: 'Postimees',
    url: 'https://www.postimees.ee/rss',
    language: 'Estonian',
    country: 'Estonia',
    locales: ["et"]
  },

  // 🇪🇹 Ethiopia
  {
    name: 'Fana BC',
    url: 'https://www.fanabc.com/english/feed/',
    language: 'English',
    country: 'Ethiopia',
    locales: ["en","am"]
  },

  // 🇫🇯 Fiji
  {
    name: 'FBC News',
    url: 'https://fbcnews.com.fj/feed/',
    language: 'English',
    country: 'Fiji',
    locales: ["en"]
  },

  // 🇫🇮 Finland
  {
    name: 'Helsingin Sanomat',
    url: 'https://www.hs.fi/rss/tuoreimmat.xml',
    language: 'Finnish',
    country: 'Finland',
    locales: ["fi"]
  },

  // 🇫🇷 France
  {
    name: 'Le Monde',
    url: 'https://www.lemonde.fr/rss/une.xml',
    language: 'French',
    country: 'France',
    locales: ["fr"]
  },

  // 🇬🇦 Gabon
  {
    name: 'Gabon Review',
    url: 'https://gabonreview.com/feed/',
    language: 'French',
    country: 'Gabon',
    locales: ["fr"]
  },

  // 🇬🇲 Gambia
  {
    name: 'Standard Newspaper',
    url: 'https://standard.gm/feed/',
    language: 'English',
    country: 'Gambia',
    locales: ["en"]
  },

  // 🇬🇪 Georgia
  {
    name: 'Netgazeti',
    url: 'https://netgazeti.ge/feed/',
    language: 'Georgian',
    country: 'Georgia',
    locales: ["ka"]
  },

  // 🇩🇪 Germany
  {
    name: 'Der Spiegel',
    url: 'https://www.spiegel.de/schlagzeilen/index.rss',
    language: 'German',
    country: 'Germany',
    locales: ["de"]
  },

  // 🇬🇭 Ghana
  {
    name: 'Joy News',
    url: 'https://www.myjoyonline.com/feed/',
    language: 'English',
    country: 'Ghana',
    locales: ["en"]
  },

  // 🇬🇷 Greece
  {
    name: 'Το Βήμα',
    url: 'https://www.tovima.gr/feed/',
    language: 'Greek',
    country: 'Greece',
    locales: ["el"]
  },

  // 🇬🇩 Grenada
  {
    name: 'Now Grenada',
    url: 'https://www.nowgrenada.com/feed/',
    language: 'English',
    country: 'Grenada',
    locales: ["en"]
  },

  // 🇬🇹 Guatemala
  {
    name: 'Prensa Libre',
    url: 'https://www.prensalibre.com/feed/',
    language: 'Spanish',
    country: 'Guatemala',
    locales: ["es"]
  },

  // 🇬🇳 Guinea
  {
    name: 'Guinée360',
    url: 'https://www.guinee360.com/feed/',
    language: 'French',
    country: 'Guinea',
    locales: ["fr"]
  },

  // 🇬🇼 Guinea-Bissau
  {
    name: 'PanAfrican Visions',
    url: 'https://panafricanvisions.com/feed/',
    language: 'Portuguese',
    country: 'Guinea-Bissau',
    locales: ["pt"]
  },

  // 🇬🇾 Guyana
  {
    name: 'Kaieteur News',
    url: 'https://www.kaieteurnewsonline.com/feed/',
    language: 'English',
    country: 'Guyana',
    locales: ["en"]
  },

  // 🇭🇹 Haiti
  {
    name: 'AlterPresse',
    url: 'https://www.alterpresse.org/spip.php?page=backend',
    language: 'French',
    country: 'Haiti',
    locales: ["fr","ht"]
  },

  // 🇭🇳 Honduras
  {
    name: 'Proceso Digital',
    url: 'https://proceso.hn/feed/',
    language: 'Spanish',
    country: 'Honduras',
    locales: ["es"]
  },

  // 🇭🇺 Hungary
  {
    name: 'Index',
    url: 'https://index.hu/24ora/rss/',
    language: 'Hungarian',
    country: 'Hungary',
    locales: ["hu"]
  },

  // 🇮🇸 Iceland
  {
    name: 'Morgunblaðið',
    url: 'https://www.mbl.is/feeds/togt/',
    language: 'Icelandic',
    country: 'Iceland',
    locales: ["is"]
  },

  // 🇮🇳 India
  {
    name: 'BBC Hindi',
    url: 'https://feeds.bbci.co.uk/hindi/rss.xml',
    language: 'Hindi',
    country: 'India',
    locales: ["hi"]
  },

  // 🇮🇩 Indonesia
  {
    name: 'Antara News',
    url: 'https://www.antaranews.com/rss/terkini.xml',
    language: 'Indonesian',
    country: 'Indonesia',
    locales: ["id"]
  },

  // 🇮🇷 Iran
  {
    name: 'ایرنا',
    url: 'https://www.irna.ir/rss',
    language: 'Persian',
    country: 'Iran',
    locales: ["fa"]
  },

  // 🇮🇶 Iraq
  {
    name: 'بغداد اليوم',
    url: 'https://baghdadtoday.news/rss',
    language: 'Arabic',
    country: 'Iraq',
    locales: ["ar"]
  },

  // 🇮🇪 Ireland
  {
    name: 'RTÉ News',
    url: 'https://www.rte.ie/rss/news.xml',
    language: 'English',
    country: 'Ireland',
    locales: ["en"]
  },

  // 🇮🇱 Israel
  {
    name: 'ידיעות אחרונות',
    url: 'https://www.ynet.co.il/Integration/StoryRss2.xml',
    language: 'Hebrew',
    country: 'Israel',
    locales: ["he"]
  },

  // 🇮🇹 Italy
  {
    name: 'La Repubblica',
    url: 'https://www.repubblica.it/rss/homepage/rss2.0.xml',
    language: 'Italian',
    country: 'Italy',
    locales: ["it"]
  },

  // 🇯🇲 Jamaica
  {
    name: 'Jamaica Observer',
    url: 'https://www.jamaicaobserver.com/feed/',
    language: 'English',
    country: 'Jamaica',
    locales: ["en"]
  },

  // 🇯🇵 Japan
  {
    name: '朝日新聞',
    url: 'https://www.asahi.com/rss/asahi/newsheadlines.rdf',
    language: 'Japanese',
    country: 'Japan',
    locales: ["ja"]
  },

  // 🇯🇴 Jordan
  {
    name: 'رؤيا الإخباري',
    url: 'https://royanews.tv/rss',
    language: 'Arabic',
    country: 'Jordan',
    locales: ["ar"]
  },

  // 🇰🇿 Kazakhstan
  {
    name: 'Total.kz',
    url: 'https://total.kz/rss',
    language: 'Russian',
    country: 'Kazakhstan',
    locales: ["ru","kk"]
  },

  // 🇰🇪 Kenya
  {
    name: 'The Standard',
    url: 'https://www.standardmedia.co.ke/rss/headlines.php',
    language: 'English',
    country: 'Kenya',
    locales: ["en"]
  },

  // 🇰🇮 Kiribati
  {
    name: 'Islands Business',
    url: 'https://islandsbusiness.com/feed/',
    language: 'English',
    country: 'Kiribati',
    locales: ["gil","en"]
  },

  // 🇽🇰 Kosovo
  {
    name: 'Koha.net',
    url: 'https://www.koha.net/rss/',
    language: 'Albanian',
    country: 'Kosovo',
    locales: ["sq","sr"]
  },

  // 🇰🇬 Kyrgyzstan
  {
    name: '24.kg',
    url: 'https://24.kg/rss/',
    language: 'Russian',
    country: 'Kyrgyzstan',
    locales: ["ru","ky"]
  },

  // 🇱🇦 Laos
  {
    name: 'Laotian Times',
    url: 'https://laotiantimes.com/feed/',
    language: 'English',
    country: 'Laos',
    locales: ["en"]
  },

  // 🇱🇻 Latvia
  {
    name: 'Tvnet',
    url: 'https://www.tvnet.lv/rss',
    language: 'Latvian',
    country: 'Latvia',
    locales: ["lv"]
  },

  // 🇱🇧 Lebanon
  {
    name: 'النهار',
    url: 'https://www.annahar.com/rss',
    language: 'Arabic',
    country: 'Lebanon',
    locales: ["ar"]
  },

  // 🇱🇸 Lesotho
  {
    name: 'Lesotho Times',
    url: 'https://lestimes.com/feed/',
    language: 'English',
    country: 'Lesotho',
    locales: ["en"]
  },

  // 🇱🇷 Liberia
  {
    name: 'Front Page Africa',
    url: 'https://frontpageafricaonline.com/feed/',
    language: 'English',
    country: 'Liberia',
    locales: ["en"]
  },

  // 🇱🇾 Libya
  {
    name: 'Libya Review',
    url: 'https://libyareview.com/feed/',
    language: 'English',
    country: 'Libya',
    locales: ["ar","en"]
  },

  // 🇱🇹 Lithuania
  {
    name: 'Delfi Lithuania',
    url: 'https://www.delfi.lt/rss.php',
    language: 'Lithuanian',
    country: 'Lithuania',
    locales: ["lt"]
  },

  // 🇱🇺 Luxembourg
  {
    name: 'Le Quotidien',
    url: 'https://www.lequotidien.lu/feed/',
    language: 'French',
    country: 'Luxembourg',
    locales: ["fr"]
  },

  // 🇲🇬 Madagascar
  {
    name: 'Midi Madagasikara',
    url: 'https://www.midi-madagasikara.mg/feed/',
    language: 'French',
    country: 'Madagascar',
    locales: ["fr","mg"]
  },

  // 🇲🇼 Malawi
  {
    name: 'Nyasa Times',
    url: 'https://www.nyasatimes.com/feed/',
    language: 'English',
    country: 'Malawi',
    locales: ["en"]
  },

  // 🇲🇾 Malaysia
  {
    name: 'Utusan Malaysia',
    url: 'https://www.utusan.com.my/feed/',
    language: 'Malay',
    country: 'Malaysia',
    locales: ["ms"]
  },

  // 🇲🇻 Maldives
  {
    name: 'PSM News',
    url: 'https://psmnews.mv/feed/',
    language: 'Dhivehi',
    country: 'Maldives',
    locales: ["dv"]
  },

  // 🇲🇱 Mali
  {
    name: 'Studio Tamani',
    url: 'https://www.studiotamani.org/feed/',
    language: 'French',
    country: 'Mali',
    locales: ["fr","bm"]
  },

  // 🇲🇹 Malta
  {
    name: 'Lovin Malta',
    url: 'https://lovinmalta.com/feed/',
    language: 'English',
    country: 'Malta',
    locales: ["en"]
  },

  // 🇲🇭 Marshall Islands
  {
    name: 'Marshall Islands Journal',
    url: 'https://marshallislandsjournal.com/category/news/feed/',
    language: 'English',
    country: 'Marshall Islands',
    locales: ["mh","en"]
  },

  // 🇲🇷 Mauritania
  {
    name: 'Sahara Media',
    url: 'https://saharamedias.net/feed/',
    language: 'French',
    country: 'Mauritania',
    locales: ["fr","ar"]
  },

  // 🇲🇺 Mauritius
  {
    name: 'Le Mauricien',
    url: 'https://www.lemauricien.com/feed/',
    language: 'French',
    country: 'Mauritius',
    locales: ["fr","en"]
  },

  // 🇲🇽 Mexico
  {
    name: 'Milenio',
    url: 'https://www.milenio.com/rss',
    language: 'Spanish',
    country: 'Mexico',
    locales: ["es"]
  },

  // 🇫🇲 Micronesia
  {
    name: 'Micronesia Challenge',
    url: 'http://www.micronesiachallenge.org/feed/',
    language: 'English',
    country: 'Micronesia',
    locales: ["en"]
  },

  // 🇲🇩 Moldova
  {
    name: 'Ziarul de Gardă',
    url: 'https://www.zdg.md/feed/',
    language: 'Romanian',
    country: 'Moldova',
    locales: ["ro"]
  },

  // 🇲🇨 Monaco
  {
    name: 'Monaco-Matin',
    url: 'https://monacomatin.mc/rss',
    language: 'French',
    country: 'Monaco',
    locales: ["fr"]
  },

  // 🇲🇳 Mongolia
  {
    name: 'Ikon.mn',
    url: 'https://ikon.mn/rss',
    language: 'Mongolian',
    country: 'Mongolia',
    locales: ["mn"]
  },

  // 🇲🇪 Montenegro
  {
    name: 'Vijesti',
    url: 'https://www.vijesti.me/rss',
    language: 'Montenegrin',
    country: 'Montenegro',
    locales: ["sr"]
  },

  // 🇲🇦 Morocco
  {
    name: 'Hespress',
    url: 'https://www.hespress.com/feed',
    language: 'Arabic',
    country: 'Morocco',
    locales: ["ar"]
  },

  // 🇲🇿 Mozambique
  {
    name: 'O País',
    url: 'https://opais.co.mz/feed/',
    language: 'Portuguese',
    country: 'Mozambique',
    locales: ["pt"]
  },

  // 🇲🇲 Myanmar
  {
    name: 'Myanmar Now',
    url: 'https://myanmar-now.org/mm/feed',
    language: 'Burmese',
    country: 'Myanmar',
    locales: ["my"]
  },

  // 🇳🇦 Namibia
  {
    name: 'The Namibian',
    url: 'https://www.namibian.com.na/rss',
    language: 'English',
    country: 'Namibia',
    locales: ["en"]
  },

  // 🇳🇷 Nauru
  {
    name: 'Pacific Islands Report',
    url: 'http://www.pireport.org/feed/',
    language: 'English',
    country: 'Nauru',
    locales: ["na","en"]
  },

  // 🇳🇵 Nepal
  {
    name: 'Online Khabar',
    url: 'https://www.onlinekhabar.com/feed',
    language: 'Nepali',
    country: 'Nepal',
    locales: ["ne"]
  },

  // 🇳🇱 Netherlands
  {
    name: 'NOS',
    url: 'https://feeds.nos.nl/nosnieuwsalgemeen',
    language: 'Dutch',
    country: 'Netherlands',
    locales: ["nl"]
  },

  // 🇳🇿 New Zealand
  {
    name: 'Stuff.co.nz',
    url: 'https://www.stuff.co.nz/rss',
    language: 'English',
    country: 'New Zealand',
    locales: ["en"]
  },

  // 🇳🇮 Nicaragua
  {
    name: 'Nicaragua Investiga',
    url: 'https://nicaraguainvestiga.com/feed/',
    language: 'Spanish',
    country: 'Nicaragua',
    locales: ["es"]
  },

  // 🇳🇪 Niger
  {
    name: 'Sahelien',
    url: 'https://sahelien.com/feed/',
    language: 'French',
    country: 'Niger',
    locales: ["fr"]
  },

  // 🇰🇵 North Korea
  {
    name: 'NK News',
    url: 'https://www.nknews.org/feed/',
    language: 'English',
    country: 'North Korea',
    locales: ["ko","en"]
  },

  // 🇲🇰 North Macedonia
  {
    name: 'Meta.mk',
    url: 'https://meta.mk/feed/',
    language: 'Macedonian',
    country: 'North Macedonia',
    locales: ["mk"]
  },

  // 🇳🇴 Norway
  {
    name: 'Aftenposten',
    url: 'https://www.aftenposten.no/rss',
    language: 'Norwegian',
    country: 'Norway',
    locales: ["no"]
  },

  // 🇴🇲 Oman
  {
    name: 'Muscat Daily',
    url: 'https://muscatdaily.com/feed/',
    language: 'English',
    country: 'Oman',
    locales: ["ar","en"]
  },

  // 🇵🇰 Pakistan
  {
    name: 'Dawn',
    url: 'https://www.dawn.com/feed',
    language: 'English',
    country: 'Pakistan',
    locales: ["en","ur"]
  },

  // 🇵🇼 Palau
  {
    name: 'Island Times',
    url: 'https://islandtimes.org/feed/',
    language: 'English',
    country: 'Palau',
    locales: ["en"]
  },

  // 🇵🇦 Panama
  {
    name: 'TVN Noticias',
    url: 'https://www.tvn-2.com/rss/',
    language: 'Spanish',
    country: 'Panama',
    locales: ["es"]
  },

  // 🇵🇬 Papua New Guinea
  {
    name: 'PNG Post Courier',
    url: 'https://postcourier.com.pg/feed/',
    language: 'English',
    country: 'Papua New Guinea',
    locales: ["en"]
  },

  // 🇵🇾 Paraguay
  {
    name: 'Hoy',
    url: 'https://www.hoy.com.py/feed/',
    language: 'Spanish',
    country: 'Paraguay',
    locales: ["es","gn"]
  },

  // 🇵🇪 Peru
  {
    name: 'Perú21',
    url: 'https://peru21.pe/feed/',
    language: 'Spanish',
    country: 'Peru',
    locales: ["es"]
  },

  // 🇵🇭 Philippines
  {
    name: 'Philippine Daily Inquirer',
    url: 'https://www.inquirer.net/fullfeed',
    language: 'English',
    country: 'Philippines',
    locales: ["en"]
  },

  // 🇵🇱 Poland
  {
    name: 'TVN24',
    url: 'https://tvn24.pl/najnowsze.xml',
    language: 'Polish',
    country: 'Poland',
    locales: ["pl"]
  },

  // 🇵🇹 Portugal
  {
    name: 'Observador',
    url: 'https://observador.pt/feed/',
    language: 'Portuguese',
    country: 'Portugal',
    locales: ["pt"]
  },

  // 🇶🇦 Qatar
  {
    name: 'Doha News',
    url: 'https://dohanews.co/feed/',
    language: 'English',
    country: 'Qatar',
    locales: ["ar","en"]
  },

  // 🇷🇴 Romania
  {
    name: 'Adevărul',
    url: 'https://adevarul.ro/rss',
    language: 'Romanian',
    country: 'Romania',
    locales: ["ro"]
  },

  // 🇷🇺 Russia
  {
    name: 'РИА Новости',
    url: 'https://ria.ru/export/rss2/archive/index.xml',
    language: 'Russian',
    country: 'Russia',
    locales: ["ru"]
  },

  // 🇷🇼 Rwanda
  {
    name: 'KT Press',
    url: 'https://ktpress.rw/feed/',
    language: 'English',
    country: 'Rwanda',
    locales: ["en"]
  },

  // 🇰🇳 Saint Kitts and Nevis
  {
    name: 'St Kitts Nevis Observer',
    url: 'https://www.thestkittsnevisobserver.com/feed/',
    language: 'English',
    country: 'Saint Kitts and Nevis',
    locales: ["en"]
  },

  // 🇱🇨 Saint Lucia
  {
    name: 'St Lucia Times',
    url: 'https://www.stluciatimes.com/feed/',
    language: 'English',
    country: 'Saint Lucia',
    locales: ["en"]
  },

  // 🇻🇨 Saint Vincent and the Grenadines
  {
    name: 'iWitness News',
    url: 'https://www.iwnsvg.com/feed/',
    language: 'English',
    country: 'Saint Vincent and the Grenadines',
    locales: ["en"]
  },

  // 🇼🇸 Samoa
  {
    name: 'Samoa Global News',
    url: 'https://samoaglobalnews.com/feed/',
    language: 'English',
    country: 'Samoa',
    locales: ["sm","en"]
  },

  // 🇸🇲 San Marino
  {
    name: 'Libertas San Marino',
    url: 'https://www.libertas.sm/feed/',
    language: 'Italian',
    country: 'San Marino',
    locales: ["it"]
  },

  // 🌐 São Tomé and Príncipe
  {
    name: 'Téla Nón',
    url: 'https://www.telanon.info/feed/',
    language: 'Portuguese',
    country: 'São Tomé and Príncipe',
    locales: ["pt"]
  },

  // 🇸🇦 Saudi Arabia
  {
    name: 'صحيفة سبق',
    url: 'https://sabq.org/feed/',
    language: 'Arabic',
    country: 'Saudi Arabia',
    locales: ["ar"]
  },

  // 🇸🇳 Senegal
  {
    name: 'Senego',
    url: 'https://senego.com/feed',
    language: 'French',
    country: 'Senegal',
    locales: ["fr"]
  },

  // 🇷🇸 Serbia
  {
    name: 'Блиц',
    url: 'https://www.blic.rs/rss/vesti',
    language: 'Serbian',
    country: 'Serbia',
    locales: ["sr"]
  },

  // 🇸🇨 Seychelles
  {
    name: 'Seychelles Broadcasting Corporation',
    url: 'http://www.sbc.sc/feed/',
    language: 'English',
    country: 'Seychelles',
    locales: ["en"]
  },

  // 🇸🇱 Sierra Leone
  {
    name: 'Sierra Leone Telegraph',
    url: 'https://www.thesierraleonetelegraph.com/feed/',
    language: 'English',
    country: 'Sierra Leone',
    locales: ["en"]
  },

  // 🇸🇬 Singapore
  {
    name: 'The Straits Times',
    url: 'https://www.straitstimes.com/news/singapore/rss.xml',
    language: 'English',
    country: 'Singapore',
    locales: ["en"]
  },

  // 🇸🇰 Slovakia
  {
    name: 'SME',
    url: 'https://www.sme.sk/rss-title',
    language: 'Slovak',
    country: 'Slovakia',
    locales: ["sk"]
  },

  // 🇸🇮 Slovenia
  {
    name: 'Delo',
    url: 'https://www.delo.si/rss',
    language: 'Slovenian',
    country: 'Slovenia',
    locales: ["sl"]
  },

  // 🇸🇧 Solomon Islands
  {
    name: 'Island Sun',
    url: 'https://theislandsun.com.sb/feed/',
    language: 'English',
    country: 'Solomon Islands',
    locales: ["en"]
  },

  // 🇸🇴 Somalia
  {
    name: 'Goobjoog',
    url: 'https://goobjoog.com/feed/',
    language: 'Somali',
    country: 'Somalia',
    locales: ["so"]
  },

  // 🇿🇦 South Africa
  {
    name: 'The South African',
    url: 'https://www.thesouthafrican.com/feed/',
    language: 'English',
    country: 'South Africa',
    locales: ["en"]
  },

  // 🇰🇷 South Korea
  {
    name: '한겨레',
    url: 'http://www.hani.co.kr/rss/',
    language: 'Korean',
    country: 'South Korea',
    locales: ["ko"]
  },

  // 🇸🇸 South Sudan
  {
    name: 'جوبا مونيتور',
    url: 'https://www.eyeradio.org/feed/',
    language: 'Arabic',
    country: 'South Sudan',
    locales: ["ar","en"]
  },

  // 🇪🇸 Spain
  {
    name: 'El País',
    url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada',
    language: 'Spanish',
    country: 'Spain',
    locales: ["es"]
  },

  // 🇱🇰 Sri Lanka
  {
    name: 'EconomyNext',
    url: 'https://economynext.com/feed/',
    language: 'English',
    country: 'Sri Lanka',
    locales: ["si","ta","en"]
  },

  // 🇸🇩 Sudan
  {
    name: 'دبنقا سودان',
    url: 'https://www.dabangasudan.org/ar/feed/',
    language: 'Arabic',
    country: 'Sudan',
    locales: ["ar"]
  },

  // 🇸🇷 Suriname
  {
    name: 'Waterkant',
    url: 'https://www.waterkant.net/feed/',
    language: 'Dutch',
    country: 'Suriname',
    locales: ["nl"]
  },

  // 🇸🇪 Sweden
  {
    name: 'Dagens Nyheter',
    url: 'https://www.dn.se/rss/',
    language: 'Swedish',
    country: 'Sweden',
    locales: ["sv"]
  },

  // 🇨🇭 Switzerland
  {
    name: 'Tages-Anzeiger',
    url: 'https://www.tagesanzeiger.ch/rss.html',
    language: 'German',
    country: 'Switzerland',
    locales: ["de"]
  },

  // 🇨🇭 Switzerland (French)
  {
    name: 'Le Monde',
    url: 'https://www.lemonde.fr/rss/une.xml',
    language: 'French',
    country: 'Switzerland',
    locales: ["fr"]
  },

  // 🇨🇭 Switzerland (Italian)
  {
    name: 'La Repubblica',
    url: 'https://www.repubblica.it/rss/homepage/rss2.0.xml',
    language: 'Italian',
    country: 'Switzerland',
    locales: ["it"]
  },

  // 🇸🇾 Syria
  {
    name: 'سانا',
    url: 'https://www.sana.sy/?feed=rss2',
    language: 'Arabic',
    country: 'Syria',
    locales: ["ar"]
  },

  // 🇹🇯 Tajikistan
  {
    name: 'Asia-Plus',
    url: 'https://asiaplustj.info/ru/rss',
    language: 'Russian',
    country: 'Tajikistan',
    locales: ["ru","tg"]
  },

  // 🇹🇿 Tanzania
  {
    name: 'Daily News Tanzania',
    url: 'https://dailynews.co.tz/feed/',
    language: 'English',
    country: 'Tanzania',
    locales: ["en"]
  },

  // 🇹🇭 Thailand
  {
    name: 'ไทยรัฐ',
    url: 'https://www.thairath.co.th/rss/news',
    language: 'Thai',
    country: 'Thailand',
    locales: ["th"]
  },

  // 🇹🇱 Timor-Leste
  {
    name: 'Tatoli',
    url: 'https://www.tatoli.tl/feed/',
    language: 'Portuguese',
    country: 'Timor-Leste',
    locales: ["pt"]
  },

  // 🇹🇬 Togo
  {
    name: 'Togotopnews',
    url: 'https://www.togotopnews.com/feed',
    language: 'French',
    country: 'Togo',
    locales: ["fr"]
  },

  // 🇹🇴 Tonga
  {
    name: 'Matangi Tonga',
    url: 'https://matangitonga.to/rss.xml',
    language: 'English',
    country: 'Tonga',
    locales: ["to","en"]
  },

  // 🇹🇹 Trinidad and Tobago
  {
    name: 'Newsday Trinidad',
    url: 'https://newsday.co.tt/feed/',
    language: 'English',
    country: 'Trinidad and Tobago',
    locales: ["en"]
  },

  // 🇹🇳 Tunisia
  {
    name: 'Tunisia Live',
    url: 'https://www.tunisie-tribune.com/feed/',
    language: 'French',
    country: 'Tunisia',
    locales: ["fr","ar"]
  },

  // 🇹🇷 Turkey
  {
    name: 'Hürriyet',
    url: 'https://www.hurriyet.com.tr/rss/gundem',
    language: 'Turkish',
    country: 'Turkey',
    locales: ["tr"]
  },

  // 🇹🇲 Turkmenistan
  {
    name: 'Turkmen News',
    url: 'https://turkmen.news/feed/',
    language: 'English',
    country: 'Turkmenistan',
    locales: ["tk","ru","en"]
  },

  // 🇹🇻 Tuvalu
  {
    name: 'RNZ Pacific',
    url: 'https://www.rnz.co.nz/rss/pacific.xml',
    language: 'English',
    country: 'Tuvalu',
    locales: ["en"]
  },

  // 🇺🇬 Uganda
  {
    name: 'Observer Uganda',
    url: 'https://www.observer.ug/feed',
    language: 'English',
    country: 'Uganda',
    locales: ["en"]
  },

  // 🇺🇦 Ukraine
  {
    name: 'Українська правда',
    url: 'https://www.pravda.com.ua/rss/',
    language: 'Ukrainian',
    country: 'Ukraine',
    locales: ["uk"]
  },

  // 🇦🇪 United Arab Emirates
  {
    name: 'RT Arabic',
    url: 'https://arabic.rt.com/rss',
    language: 'Arabic',
    country: 'United Arab Emirates',
    locales: ["ar"]
  },

  // 🇬🇧 United Kingdom
  {
    name: 'BBC News',
    url: 'http://feeds.bbci.co.uk/news/rss.xml',
    language: 'English',
    country: 'United Kingdom',
    locales: ["en"]
  },

  // 🇺🇸 United States
  {
    name: 'NPR',
    url: 'https://feeds.npr.org/1001/rss.xml',
    language: 'English',
    country: 'United States',
    locales: ["en"]
  },

  // 🇺🇾 Uruguay
  {
    name: 'Telemundo',
    url: 'https://www.telemundo.com.uy/rss',
    language: 'Spanish',
    country: 'Uruguay',
    locales: ["es"]
  },

  // 🇺🇿 Uzbekistan
  {
    name: 'Газета.uz',
    url: 'https://www.gazeta.uz/ru/rss/',
    language: 'Russian',
    country: 'Uzbekistan',
    locales: ["ru","uz"]
  },

  // 🇻🇺 Vanuatu
  {
    name: 'Vanuatu Independent',
    url: 'https://vanuatuindependent.com/feed/',
    language: 'English',
    country: 'Vanuatu',
    locales: ["en"]
  },

  // 🇻🇦 Vatican City
  {
    name: 'Radio Vaticana',
    url: 'https://www.vaticannews.va/it/vaticano.rss.xml',
    language: 'Italian',
    country: 'Vatican City',
    locales: ["it"]
  },

  // 🇻🇪 Venezuela
  {
    name: 'El Nacional',
    url: 'https://www.elnacional.com/feed/',
    language: 'Spanish',
    country: 'Venezuela',
    locales: ["es"]
  },

  // 🇻🇳 Vietnam
  {
    name: 'VnExpress',
    url: 'https://vnexpress.net/rss/tin-moi-nhat.rss',
    language: 'Vietnamese',
    country: 'Vietnam',
    locales: ["vi"]
  },

  // 🇾🇪 Yemen
  {
    name: 'الصحوة نت',
    url: 'https://alsahwa-yemen.net/rss',
    language: 'Arabic',
    country: 'Yemen',
    locales: ["ar"]
  },

  // 🇿🇲 Zambia
  {
    name: 'Lusaka Times',
    url: 'https://www.lusakatimes.com/feed/',
    language: 'English',
    country: 'Zambia',
    locales: ["en"]
  },

  // 🇿🇼 Zimbabwe
  {
    name: 'ZimLive',
    url: 'https://www.zimlive.com/feed/',
    language: 'English',
    country: 'Zimbabwe',
    locales: ["en"]
  }
];


/**
 * Récupère et parse un flux RSS
 */
async function fetchRSSFeed(feedConfig) {
  try {
    console.log(`[NewsFeed] Fetching RSS: ${feedConfig.name}`);
    const feed = await parser.parseURL(feedConfig.url);
    
    // Utiliser le premier code locale comme langue de stockage
    const languageCode = feedConfig.locales && feedConfig.locales[0] ? feedConfig.locales[0] : 'en';
    
    const articles = feed.items.slice(0, MAX_ARTICLES_PER_FEED).map(item => ({
      title: item.title || '',
      description: item.contentSnippet || item.description || '',
      image: item['media:thumbnail']?.[0]?.$?.url || 
             item['media:content']?.[0]?.$?.url || 
             item.enclosure?.url || 
             item.image?.url || '',
      url: item.link || '',
      publishedAt: item.pubDate ? new Date(item.pubDate) : new Date(),
      source: feedConfig.name,
      language: languageCode,  // ← CODE au lieu du nom complet
      country: feedConfig.country,
      categories: item.categories || []
    }));
    
    console.log(`[NewsFeed] ${feedConfig.name}: ${articles.length} articles fetched`);
    return articles;
    
  } catch (error) {
    console.error(`[NewsFeed] Error fetching RSS ${feedConfig.name}:`, error.message);
    return [];
  }
}

/**
 * Stocke les articles dans MongoDB
 */
async function storeArticles(articles) {
  try {
    const db = await mongoClient.connect();
    if (!db) {
      console.warn('[NewsFeed] MongoDB not available');
      return 0;
    }
    
    const collection = db.collection(COLLECTION_NAME);
    
    let stored = 0;
    let duplicates = 0;
    
    for (const article of articles) {
      try {
        // Vérifier si l'article existe déjà (par URL)
        const existing = await collection.findOne({ url: article.url });
        
        if (!existing) {
          await collection.insertOne({
            ...article,
            createdAt: new Date()
          });
          stored++;
        } else {
          duplicates++;
        }
      } catch (error) {
        if (error.code === 11000) {
          duplicates++;
        } else {
          console.error('[NewsFeed] Error inserting article:', error.message);
        }
      }
    }
    
    console.log(`[NewsFeed] Stored ${stored} new articles, ${duplicates} duplicates skipped`);
    return stored;
    
  } catch (error) {
    console.error('[NewsFeed] Error storing articles:', error);
    return 0;
  }
}

/**
 * Récupère les articles depuis MongoDB
 */
async function getArticles(country = "United Kingdom", limit = 20) {
  try {
    const db = await mongoClient.connect();
    if (!db) {
      console.warn('[NewsFeed] MongoDB not available');
      return [];
    }
    
    const collection = db.collection(COLLECTION_NAME);
    
    // Filtre : articles des dernières 7 jours avec le nom du pays
    const last7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    
    const articles = await collection
      .find({ 
        country: country,  // ← Recherche directe par nom de pays
        publishedAt: { $gte: last7Days }
      })
      .sort({ publishedAt: -1 })
      .limit(limit)
      .toArray();
    
    console.log(`[NewsFeed] Found ${articles.length} articles for country: ${country}`);
    
    return articles.map(article => ({
      title: article.title,
      description: article.description,
      image: article.image,
      url: article.url,
      publishedAt: article.publishedAt,
      source: article.source,
      language: article.language,
      country: article.country
    }));
    
  } catch (error) {
    console.error('[NewsFeed] Error getting articles:', error);
    return [];
  }
}

/**
 * Tâche principale : fetch et store tous les flux RSS par lots
 */
async function fetchAndStoreNews() {
  const timestamp = new Date().toISOString();
  console.log(`[NewsFeed] [${timestamp}] Starting RSS fetch cycle...`);
  console.log(`[NewsFeed] Configured feeds: ${RSS_FEEDS.length}`);
  console.log(`[NewsFeed] Processing in batches of ${BATCH_SIZE} feeds`);
  
  try {
    let allArticles = [];
    let totalProcessed = 0;
    
    // Diviser les flux en lots
    for (let i = 0; i < RSS_FEEDS.length; i += BATCH_SIZE) {
      const batch = RSS_FEEDS.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(RSS_FEEDS.length / BATCH_SIZE);
      
      console.log(`[NewsFeed] Processing batch ${batchNumber}/${totalBatches} (${batch.length} feeds)...`);
      
      // Traiter le lot en parallèle
      const batchPromises = batch.map(feedConfig => fetchRSSFeed(feedConfig));
      const batchResults = await Promise.all(batchPromises);
      
      // Agréger les résultats
      batchResults.forEach(articles => {
        allArticles = allArticles.concat(articles);
      });
      
      totalProcessed += batch.length;
      console.log(`[NewsFeed] Batch ${batchNumber}/${totalBatches} complete. Total processed: ${totalProcessed}/${RSS_FEEDS.length}`);
      
      // Délai entre les lots (sauf pour le dernier)
      if (i + BATCH_SIZE < RSS_FEEDS.length) {
        console.log(`[NewsFeed] Waiting ${DELAY_BETWEEN_BATCHES}ms before next batch...`);
        await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
      }
    }
    
    console.log(`[NewsFeed] [${timestamp}] Total articles fetched: ${allArticles.length}`);
    
    if (allArticles.length > 0) {
      const stored = await storeArticles(allArticles);
      console.log(`[NewsFeed] [${timestamp}] Cycle complete: ${stored} new articles stored`);
    } else {
      console.log(`[NewsFeed] [${timestamp}] No articles fetched`);
    }
    
  } catch (error) {
    console.error(`[NewsFeed] [${timestamp}] Error in fetch cycle:`, error);
  }
}

/**
 * Crée les index MongoDB
 */
async function createIndexes() {
  try {
    const db = await mongoClient.connect();
    if (!db) return;
    
    const collection = db.collection(COLLECTION_NAME);
    
    // Index unique sur URL pour éviter les duplicates
    await collection.createIndex({ url: 1 }, { unique: true });
    
    // Index sur langue + date pour les requêtes
    await collection.createIndex({ language: 1, publishedAt: -1 });
    
    // TTL index : supprimer automatiquement les articles > 3 jours
    await collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3 * 24 * 60 * 60 });
    
    console.log('[NewsFeed] MongoDB indexes created');
  } catch (error) {
    console.error('[NewsFeed] Error creating indexes:', error);
  }
}

/**
 * Démarre le service avec interval de 30 minutes
 */
async function startNewsFeedService() {
  console.log('[NewsFeed] Starting news feed service...');
  console.log('[NewsFeed] Will fetch RSS every 30 minutes');
  
  try {
    // Créer les index
    await createIndexes();
    
    // Premier fetch immédiat
    await fetchAndStoreNews();
    
    // Puis toutes les 30 minutes
    const interval = 30 * 60 * 1000; // 30 minutes
    setInterval(fetchAndStoreNews, interval);
    
    console.log(`[NewsFeed] Service started successfully (interval: ${interval}ms = 30 min)`);
    
  } catch (error) {
    console.error('[NewsFeed] Error starting service:', error);
    process.exit(1);
  }
}

// Exports
module.exports = {
  startNewsFeedService,
  getArticles,
  fetchAndStoreNews,
  RSS_FEEDS
};

// Démarrer le service si exécuté directement
if (require.main === module) {
  startNewsFeedService();
}
