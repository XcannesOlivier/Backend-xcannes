#!/usr/bin/env node

const Parser = require('rss-parser');
const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'media:content', {keepArray: true}],
      ['media:thumbnail', 'media:thumbnail', {keepArray: true}],
    ]
  }
});

async function test() {
  const feed = await parser.parseURL('https://feeds.bbci.co.uk/hindi/rss.xml');
  const item = feed.items[0];
  
  console.log('\n📰 Article:', item.title.substring(0, 80));
  console.log('\n🔍 Structure complète de media:');
  console.log('media:thumbnail:', JSON.stringify(item['media:thumbnail'], null, 2));
  console.log('media:content:', JSON.stringify(item['media:content'], null, 2));
  console.log('enclosure:', JSON.stringify(item.enclosure, null, 2));
  
  // Extraire l'URL
  const imageUrl = item['media:thumbnail']?.[0]?.$?.url || 
                   item['media:content']?.[0]?.$?.url ||
                   item.enclosure?.url;
  
  console.log('\n✅ Image URL extraite:', imageUrl);
}

test().catch(console.error);
