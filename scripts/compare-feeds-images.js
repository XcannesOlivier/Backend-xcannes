#!/usr/bin/env node

const Parser = require('rss-parser');
const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'media:content', {keepArray: true}],
      ['media:thumbnail', 'media:thumbnail', {keepArray: true}],
      ['enclosure', 'enclosure']
    ]
  }
});

async function compareFeedsParsing() {
  console.log('\n🔍 COMPARAISON DES FLUX RSS\n');
  console.log('='.repeat(70));
  
  // Test Der Spiegel
  console.log('\n📰 DER SPIEGEL (Allemagne):');
  const spiegel = await parser.parseURL('https://www.spiegel.de/schlagzeilen/index.rss');
  const spiegelItem = spiegel.items[0];
  console.log('Title:', spiegelItem.title.substring(0, 60));
  console.log('enclosure:', spiegelItem.enclosure?.url?.substring(0, 80));
  console.log('media:thumbnail:', spiegelItem['media:thumbnail']);
  
  const spiegelImage = spiegelItem['media:thumbnail']?.[0]?.$?.url || 
                       spiegelItem['media:content']?.[0]?.$?.url || 
                       spiegelItem.enclosure?.url || 
                       spiegelItem.image?.url || '';
  console.log('✅ Image extraite:', spiegelImage?.substring(0, 80));
  
  // Test BBC Hindi
  console.log('\n📰 BBC HINDI (Inde):');
  const bbc = await parser.parseURL('https://feeds.bbci.co.uk/hindi/rss.xml');
  const bbcItem = bbc.items[0];
  console.log('Title:', bbcItem.title.substring(0, 60));
  console.log('enclosure:', bbcItem.enclosure);
  console.log('media:thumbnail:', bbcItem['media:thumbnail']);
  
  const bbcImage = bbcItem['media:thumbnail']?.[0]?.$?.url || 
                   bbcItem['media:content']?.[0]?.$?.url || 
                   bbcItem.enclosure?.url || 
                   bbcItem.image?.url || '';
  console.log('✅ Image extraite:', bbcImage?.substring(0, 80));
  
  console.log('\n' + '='.repeat(70));
  console.log('\n📊 RÉSULTAT:');
  console.log('Der Spiegel image:', spiegelImage ? '✅ OUI' : '❌ NON');
  console.log('BBC Hindi image:', bbcImage ? '✅ OUI' : '❌ NON');
}

compareFeedsParsing().catch(console.error);
