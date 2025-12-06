#!/usr/bin/env node

const Parser = require('rss-parser');
const parser = new Parser({ timeout: 10000 });

const chinaFeeds = [
  { name: 'Xinhua News (English)', url: 'http://www.xinhuanet.com/english/rss/worldrss.xml' },
  { name: 'China Daily (English)', url: 'https://www.chinadaily.com.cn/rss/china_rss.xml' },
  { name: 'Global Times', url: 'https://www.globaltimes.cn/rss/outbrain.xml' },
  { name: 'CGTN', url: 'https://www.cgtn.com/subscribe/rss/section/china.xml' },
  { name: 'People Daily English', url: 'http://en.people.cn/rss/world.xml' },
  { name: 'Shanghai Daily', url: 'https://www.shine.cn/rss/' },
];

async function testFeed(feed) {
  try {
    console.log(`\n🔍 Testing: ${feed.name}`);
    console.log(`   URL: ${feed.url}`);
    
    const result = await parser.parseURL(feed.url);
    
    if (!result.items || result.items.length === 0) {
      console.log(`   ❌ No articles found`);
      return null;
    }
    
    const latestDate = result.items[0].pubDate || result.items[0].isoDate;
    const articleCount = result.items.length;
    
    console.log(`   ✅ ${articleCount} articles`);
    console.log(`   📅 Latest: ${latestDate}`);
    console.log(`   📰 Example: ${result.items[0].title?.substring(0, 60)}...`);
    
    return { ...feed, articleCount, latestDate, working: true };
    
  } catch (error) {
    console.log(`   ❌ Error: ${error.message}`);
    return { ...feed, error: error.message, working: false };
  }
}

async function findWorkingFeeds() {
  console.log('🇨🇳 TESTING CHINA RSS FEEDS\n');
  console.log('='.repeat(60));
  
  const results = [];
  for (const feed of chinaFeeds) {
    const result = await testFeed(feed);
    if (result) results.push(result);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('\n📊 SUMMARY:\n');
  
  const working = results.filter(r => r.working);
  const broken = results.filter(r => !r.working);
  
  if (working.length > 0) {
    console.log(`✅ WORKING FEEDS (${working.length}):`);
    working.forEach(f => {
      console.log(`\n   ${f.name}`);
      console.log(`   URL: ${f.url}`);
      console.log(`   Articles: ${f.articleCount}, Latest: ${f.latestDate}`);
    });
  }
  
  if (broken.length > 0) {
    console.log(`\n❌ BROKEN FEEDS (${broken.length}):`);
    broken.forEach(f => console.log(`   ${f.name}: ${f.error}`));
  }
}

findWorkingFeeds().catch(console.error);
