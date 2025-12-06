#!/usr/bin/env node

const Parser = require('rss-parser');
const parser = new Parser({ 
  timeout: 10000,
  customFields: {
    item: [['media:content', 'media:content'], ['media:thumbnail', 'media:thumbnail'], ['enclosure', 'enclosure']]
  }
});

const hindiFeeds = [
  { name: 'BBC Hindi', url: 'https://feeds.bbci.co.uk/hindi/rss.xml' },
  { name: 'Amar Ujala (current)', url: 'https://www.amarujala.com/rss/breaking-news.xml' },
  { name: 'Dainik Jagran', url: 'https://www.jagran.com/rss/news.xml' },
  { name: 'Navbharat Times', url: 'https://navbharattimes.indiatimes.com/rssfeedstopstories.cms' },
  { name: 'Zee News Hindi', url: 'https://zeenews.india.com/hindi/rss/india.xml' },
  { name: 'Aaj Tak', url: 'https://www.aajtak.in/rss/top-stories' },
  { name: 'India TV Hindi', url: 'https://www.indiatvnews.com/rss/india.xml' },
  { name: 'Patrika', url: 'https://www.patrika.com/rss/breaking-news.xml' },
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
      (item.content && item.content.includes('<img'))
    ).length;
    
    console.log(`   ✅ ${result.items.length} articles`);
    console.log(`   📅 Latest: ${latestDate}`);
    console.log(`   🖼️  Images: ${hasImages}/${result.items.length} (${Math.round(hasImages/result.items.length*100)}%)`);
    console.log(`   📰 Example: ${result.items[0].title?.substring(0, 60)}...`);
    
    if (hasImages > 0) {
      const firstWithImage = result.items.find(item => 
        item.enclosure?.url || item['media:content']?.$ || item['media:thumbnail']?.$
      );
      if (firstWithImage) {
        const imageUrl = firstWithImage.enclosure?.url || 
                        firstWithImage['media:content']?.$ || 
                        firstWithImage['media:thumbnail']?.$;
        console.log(`   🔗 Sample image: ${typeof imageUrl === 'string' ? imageUrl.substring(0, 80) : JSON.stringify(imageUrl).substring(0, 80)}`);
      }
    }
    
    return { ...feed, articleCount: result.items.length, hasImages, latestDate, working: true, percentage: Math.round(hasImages/result.items.length*100) };
    
  } catch (error) {
    console.log(`   ❌ Error: ${error.message}`);
    return { ...feed, error: error.message, working: false };
  }
}

async function findWorkingFeeds() {
  console.log('🇮🇳 TESTING HINDI RSS FEEDS WITH IMAGES\n');
  console.log('='.repeat(70));
  
  const results = [];
  for (const feed of hindiFeeds) {
    const result = await testFeed(feed);
    if (result) results.push(result);
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  
  console.log('\n' + '='.repeat(70));
  console.log('\n📊 SUMMARY:\n');
  
  const working = results.filter(r => r.working && r.hasImages > 0);
  
  if (working.length > 0) {
    console.log(`✅ HINDI FEEDS WITH IMAGES (${working.length}):`);
    working.sort((a, b) => b.percentage - a.percentage);
    working.forEach(f => {
      console.log(`\n   ${f.name} - ${f.percentage}% avec images`);
      console.log(`   URL: ${f.url}`);
      console.log(`   Articles: ${f.articleCount}, Images: ${f.hasImages}`);
    });
  } else {
    console.log('❌ No Hindi feeds with images found');
  }
}

findWorkingFeeds().catch(console.error);
