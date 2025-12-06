#!/usr/bin/env node

const Parser = require('rss-parser');
const parser = new Parser({ 
  timeout: 10000,
  customFields: {
    item: [['media:content', 'media:content'], ['media:thumbnail', 'media:thumbnail'], ['enclosure', 'enclosure']]
  }
});

const indiaFeeds = [
  { name: 'Times of India', url: 'https://timesofindia.indiatimes.com/rssfeedstopstories.cms' },
  { name: 'Hindustan Times', url: 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml' },
  { name: 'The Hindu', url: 'https://www.thehindu.com/news/national/feeder/default.rss' },
  { name: 'Indian Express', url: 'https://indianexpress.com/feed/' },
  { name: 'NDTV India', url: 'https://feeds.feedburner.com/ndtvnews-india-news' },
  { name: 'Zee News Hindi', url: 'https://zeenews.india.com/hindi/rss/india.xml' },
  { name: 'Aaj Tak', url: 'https://www.aajtak.in/rss' },
];

async function testFeed(feed) {
  try {
    console.log(`\n🔍 Testing: ${feed.name}`);
    console.log(`   URL: ${feed.url}`);
    
    const result = await parser.parseURL(feed.url);
    
    if (!result.items || result.items.length === 0) {
      console.log(`   ❌ No articles`);
      return null;
    }
    
    const latestDate = result.items[0].pubDate || result.items[0].isoDate;
    const hasImages = result.items.filter(item => 
      item.enclosure?.url || 
      item['media:content']?.$ || 
      item['media:thumbnail']?.$ ||
      item.content?.includes('<img')
    ).length;
    
    console.log(`   ✅ ${result.items.length} articles`);
    console.log(`   📅 Latest: ${latestDate}`);
    console.log(`   🖼️  Images: ${hasImages}/${result.items.length}`);
    console.log(`   📰 Example: ${result.items[0].title?.substring(0, 60)}...`);
    
    return { ...feed, articleCount: result.items.length, hasImages, latestDate, working: true };
    
  } catch (error) {
    console.log(`   ❌ Error: ${error.message}`);
    return { ...feed, error: error.message, working: false };
  }
}

async function findWorkingFeeds() {
  console.log('🇮🇳 TESTING INDIA RSS FEEDS WITH IMAGES\n');
  console.log('='.repeat(60));
  
  const results = [];
  for (const feed of indiaFeeds) {
    const result = await testFeed(feed);
    if (result) results.push(result);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('\n📊 SUMMARY:\n');
  
  const working = results.filter(r => r.working && r.hasImages > 0);
  
  if (working.length > 0) {
    console.log(`✅ FEEDS WITH IMAGES (${working.length}):`);
    working.forEach(f => {
      console.log(`\n   ${f.name}`);
      console.log(`   URL: ${f.url}`);
      console.log(`   Articles: ${f.articleCount}, Images: ${f.hasImages}, Latest: ${f.latestDate}`);
    });
  } else {
    console.log('❌ No feeds with images found');
  }
}

findWorkingFeeds().catch(console.error);
