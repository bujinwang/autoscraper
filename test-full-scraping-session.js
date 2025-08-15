#!/usr/bin/env node

const logger = require('./src/utils/logger');
const CarAggregator = require('./src/aggregator');
const userAgentManager = require('./src/utils/userAgentManager');
const timingManager = require('./src/utils/timingManager');
const proxyManager = require('./src/proxyManager');

async function runFullScrapingSession() {
  console.log('🚀 Starting Full Scraping Session with Enhanced Anti-Detection\n');
  
  const startTime = Date.now();
  const aggregator = new CarAggregator();
  
  try {
    // Initialize the aggregator
    console.log('📋 Initializing aggregator...');
    await aggregator.initialize();
    
    // Display initial stats
    console.log('\n📊 Initial System Stats:');
    const uaStats = userAgentManager.getStats();
    const proxyStats = proxyManager.getStats();
    
    console.log(`  User Agents: ${uaStats.totalUserAgents} (${uaStats.healthyUserAgents} healthy)`);
    console.log(`  Proxies: ${proxyStats.totalProxies} (${proxyStats.healthyProxies} healthy)`);
    console.log(`  Average UA Success Rate: ${(uaStats.averageSuccessRate * 100).toFixed(1)}%`);
    console.log(`  Average Proxy Success Rate: ${(proxyStats.averageSuccessRate * 100).toFixed(1)}%`);
    
    // Run comprehensive scraping
    console.log('\n🔍 Starting comprehensive scraping...');
    const searchParams = {
      maxPages: 3, // Reduced for testing
      make: '',
      model: '',
      minPrice: '',
      maxPrice: '',
      minYear: '',
      maxYear: '',
      location: 'Canada',
      radius: '100'
    };
    
    console.log('  Search Parameters:', searchParams);
    
    const results = await aggregator.scrapeAll(searchParams);
    
    // Calculate session statistics
    const endTime = Date.now();
    const sessionDuration = (endTime - startTime) / 1000;
    const aggregatorStats = aggregator.getStats();
    
    // Display results
    console.log('\n📈 Scraping Session Results:');
    console.log(`  Session Duration: ${sessionDuration.toFixed(2)} seconds`);
    console.log(`  Total Listings Found: ${aggregatorStats.totalListings}`);
    console.log(`  Unique Listings: ${aggregatorStats.uniqueListings}`);
    console.log(`  Duplicates Removed: ${aggregatorStats.duplicatesRemoved}`);
    
    console.log('\n📊 Per-Source Results:');
    Object.entries(aggregatorStats.scraperStats).forEach(([source, stats]) => {
      console.log(`  ${source}: ${stats.listingsFound} listings`);
    });
    
    // Display sample listings
    if (results.length > 0) {
      console.log('\n📋 Sample Listings:');
      results.slice(0, 5).forEach((listing, index) => {
        console.log(`  ${index + 1}. ${listing.title}`);
        console.log(`     Price: ${listing.price}, Year: ${listing.year}`);
        console.log(`     Source: ${listing.source}, Location: ${listing.location || 'N/A'}`);
        console.log('');
      });
    }
    
    // Final system stats
    console.log('\n📊 Final System Stats:');
    const finalUaStats = userAgentManager.getStats();
    const finalProxyStats = proxyManager.getStats();
    
    console.log(`  User Agents: ${finalUaStats.totalUserAgents} (${finalUaStats.healthyUserAgents} healthy)`);
    console.log(`  Proxies: ${finalProxyStats.totalProxies} (${finalProxyStats.healthyProxies} healthy)`);
    console.log(`  Average UA Success Rate: ${(finalUaStats.averageSuccessRate * 100).toFixed(1)}%`);
    console.log(`  Average Proxy Success Rate: ${(finalProxyStats.averageSuccessRate * 100).toFixed(1)}%`);
    
    // Performance metrics
    const listingsPerSecond = results.length / sessionDuration;
    console.log(`\n⚡ Performance Metrics:`);
    console.log(`  Listings per second: ${listingsPerSecond.toFixed(2)}`);
    console.log(`  Average time per listing: ${(sessionDuration / results.length * 1000).toFixed(0)}ms`);
    
    console.log('\n✅ Full scraping session completed successfully!');
    
    return {
      success: true,
      results,
      stats: aggregatorStats,
      sessionDuration,
      listingsPerSecond
    };
    
  } catch (error) {
    console.error('\n❌ Scraping session failed:', error.message);
    logger.error('Full scraping session failed:', error);
    
    return {
      success: false,
      error: error.message
    };
  } finally {
    // Cleanup
    await aggregator.cleanup();
  }
}

// Run the full session
runFullScrapingSession().then(result => {
  if (result.success) {
    console.log('\n🎉 Session Summary:');
    console.log(`  Status: SUCCESS`);
    console.log(`  Total Listings: ${result.results.length}`);
    console.log(`  Duration: ${result.sessionDuration.toFixed(2)}s`);
    console.log(`  Performance: ${result.listingsPerSecond.toFixed(2)} listings/s`);
  } else {
    console.log('\n💥 Session Summary:');
    console.log(`  Status: FAILED`);
    console.log(`  Error: ${result.error}`);
  }
}).catch(error => {
  console.error('❌ Unexpected error:', error.message);
  process.exit(1);
});
