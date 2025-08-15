#!/usr/bin/env node

const logger = require('./src/utils/logger');
const CarAggregator = require('./src/aggregator');
const performanceOptimizer = require('./src/utils/performanceOptimizer');

async function testParallelScraping() {
  console.log('🚀 Testing Parallel Scraping Performance\n');
  
  const aggregator = new CarAggregator();
  
  try {
    // Initialize the aggregator
    console.log('📋 Initializing aggregator...');
    await aggregator.initialize();
    
    // Display initial concurrency settings
    const stats = aggregator.getStats();
    console.log('\n⚙️  Concurrency Configuration:');
    console.log(`  Scraper Queue: ${stats.parallelStats.queueConcurrency} concurrent scrapers`);
    console.log(`  Page Queue: ${stats.parallelStats.pageQueueConcurrency} concurrent pages`);
    console.log(`  Request Queue: ${stats.parallelStats.requestQueueConcurrency} concurrent requests`);
    console.log(`  Optimal Concurrency: ${stats.parallelStats.optimalConcurrency}`);
    
    // Test parameters
    const searchParams = {
      maxPages: 2, // Reduced for testing
      make: '',
      model: '',
      minPrice: '',
      maxPrice: '',
      minYear: '',
      maxYear: '',
      location: 'Canada',
      radius: '100'
    };
    
    console.log('\n🔍 Starting parallel scraping test...');
    console.log('  Search Parameters:', searchParams);
    
    const startTime = Date.now();
    
    // Run parallel scraping
    const results = await aggregator.scrapeAll(searchParams);
    
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    
    // Get final statistics
    const finalStats = aggregator.getStats();
    
    // Display results
    console.log('\n📈 Parallel Scraping Results:');
    console.log(`  Duration: ${duration.toFixed(2)} seconds`);
    console.log(`  Total Listings: ${finalStats.totalListings}`);
    console.log(`  Unique Listings: ${finalStats.uniqueListings}`);
    console.log(`  Duplicates Removed: ${finalStats.duplicatesRemoved}`);
    console.log(`  Listings per second: ${(finalStats.uniqueListings / duration).toFixed(2)}`);
    
    console.log('\n📊 Per-Source Results:');
    Object.entries(finalStats.scraperStats).forEach(([source, stats]) => {
      console.log(`  ${source}: ${stats.listingsFound} listings`);
    });
    
    console.log('\n⚡ Parallel Processing Metrics:');
    console.log(`  Queue Concurrency: ${finalStats.parallelStats.queueConcurrency}`);
    console.log(`  Page Queue Concurrency: ${finalStats.parallelStats.pageQueueConcurrency}`);
    console.log(`  Request Queue Concurrency: ${finalStats.parallelStats.requestQueueConcurrency}`);
    console.log(`  Pending Tasks: ${finalStats.parallelStats.pendingTasks}`);
    
    // Performance comparison
    console.log('\n📊 Performance Analysis:');
    const listingsPerSecond = finalStats.uniqueListings / duration;
    const avgTimePerListing = (duration / finalStats.uniqueListings) * 1000;
    
    console.log(`  Listings per second: ${listingsPerSecond.toFixed(2)}`);
    console.log(`  Average time per listing: ${avgTimePerListing.toFixed(0)}ms`);
    console.log(`  Total processing time: ${duration.toFixed(2)}s`);
    
    // Performance optimization metrics
    const perfMetrics = performanceOptimizer.getPerformanceMetrics();
    console.log('\n💾 Performance Optimization Metrics:');
    console.log(`  Cache Hit Rate: ${perfMetrics.cache.hitRate}`);
    console.log(`  Memory Usage: ${perfMetrics.resources.memoryUsage}`);
    console.log(`  Connection Pool Utilization: ${perfMetrics.connections.utilization}`);
    
    // Sample listings
    if (results.length > 0) {
      console.log('\n📋 Sample Listings:');
      results.slice(0, 3).forEach((listing, index) => {
        console.log(`  ${index + 1}. ${listing.title}`);
        console.log(`     Price: ${listing.price}, Year: ${listing.year}`);
        console.log(`     Source: ${listing.source}`);
        console.log('');
      });
    }
    
    // Performance comparison with sequential approach
    console.log('\n🔄 Performance Comparison:');
    console.log('  Previous Sequential Approach: ~80 minutes for 33 listings');
    console.log(`  New Parallel Approach: ${duration.toFixed(2)}s for ${finalStats.uniqueListings} listings`);
    
    const speedup = (80 * 60) / duration; // 80 minutes = 4800 seconds
    console.log(`  Speed Improvement: ${speedup.toFixed(1)}x faster`);
    
    const efficiency = (finalStats.uniqueListings / duration) / (33 / (80 * 60));
    console.log(`  Efficiency Improvement: ${efficiency.toFixed(1)}x more listings per second`);
    
    console.log('\n✅ Parallel scraping test completed successfully!');
    
    return {
      success: true,
      results,
      stats: finalStats,
      duration,
      listingsPerSecond,
      speedup,
      efficiency
    };
    
  } catch (error) {
    console.error('\n❌ Parallel scraping test failed:', error.message);
    logger.error('Parallel scraping test failed:', error);
    
    return {
      success: false,
      error: error.message
    };
  } finally {
    // Cleanup
    await aggregator.cleanup();
  }
}

// Run the parallel scraping test
testParallelScraping().then(result => {
  if (result.success) {
    console.log('\n🎉 Test Summary:');
    console.log(`  Status: SUCCESS`);
    console.log(`  Total Listings: ${result.results.length}`);
    console.log(`  Duration: ${result.duration.toFixed(2)}s`);
    console.log(`  Performance: ${result.listingsPerSecond.toFixed(2)} listings/s`);
    console.log(`  Speed Improvement: ${result.speedup.toFixed(1)}x`);
    console.log(`  Efficiency Improvement: ${result.efficiency.toFixed(1)}x`);
    
    console.log('\n🚀 Key Benefits of Parallel Scraping:');
    console.log('  • Multiple scrapers run simultaneously');
    console.log('  • Multiple pages processed in parallel');
    console.log('  • Intelligent concurrency management');
    console.log('  • Resource optimization');
    console.log('  • Automatic retry and error handling');
    console.log('  • Performance monitoring and analytics');
  } else {
    console.log('\n💥 Test Summary:');
    console.log(`  Status: FAILED`);
    console.log(`  Error: ${result.error}`);
  }
}).catch(error => {
  console.error('❌ Unexpected error:', error.message);
  process.exit(1);
});
