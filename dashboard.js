#!/usr/bin/env node

const logger = require('./src/utils/logger');
const userAgentManager = require('./src/utils/userAgentManager');
const timingManager = require('./src/utils/timingManager');
const proxyManager = require('./src/proxyManager');
const sessionManager = require('./src/utils/sessionManager');
const analytics = require('./src/utils/analytics');
const performanceOptimizer = require('./src/utils/performanceOptimizer');

async function displayDashboard() {
  console.clear();
  console.log('🚀 Enhanced AutoScraper Dashboard\n');
  console.log('=' .repeat(60));
  
  // System Overview
  console.log('\n📊 SYSTEM OVERVIEW');
  console.log('-' .repeat(40));
  
  const uaStats = userAgentManager.getStats();
  const proxyStats = proxyManager.getStats();
  const sessionStats = sessionManager.getStats();
  const perfMetrics = performanceOptimizer.getPerformanceMetrics();
  
  console.log(`User Agents: ${uaStats.totalUserAgents} (${uaStats.healthyUserAgents} healthy)`);
  console.log(`Proxies: ${proxyStats.totalProxies} (${proxyStats.healthyProxies} healthy)`);
  console.log(`Sessions: ${sessionStats.totalSessions} (${sessionStats.activeSessions} active)`);
  console.log(`Cache Hit Rate: ${perfMetrics.cache.hitRate}`);
  console.log(`Memory Usage: ${perfMetrics.resources.memoryUsage}`);
  
  // Anti-Detection Status
  console.log('\n🔒 ANTI-DETECTION STATUS');
  console.log('-' .repeat(40));
  
  console.log(`UA Success Rate: ${uaStats.averageSuccessRate.toFixed(1)}%`);
  console.log(`Proxy Success Rate: ${(proxyStats.averageSuccessRate * 100).toFixed(1)}%`);
  console.log(`Session Success Rate: ${sessionStats.successRate.toFixed(1)}%`);
  console.log(`Total Blocked Requests: ${analytics.metrics.antiDetection.totalBlockedRequests}`);
  console.log(`Total Captcha Challenges: ${analytics.metrics.antiDetection.totalCaptchaChallenges}`);
  console.log(`Total Incapsula Blocks: ${analytics.metrics.antiDetection.totalIncapsulaBlocks}`);
  
  // Performance Metrics
  console.log('\n⚡ PERFORMANCE METRICS');
  console.log('-' .repeat(40));
  
  const analyticsReport = analytics.getPerformanceReport();
  console.log(`Total Sessions: ${analyticsReport.overview.totalSessions}`);
  console.log(`Success Rate: ${analyticsReport.overview.successRate}`);
  console.log(`Total Listings: ${analyticsReport.overview.totalListings}`);
  console.log(`Average Session Duration: ${analyticsReport.overview.averageSessionDuration}`);
  console.log(`Average Listings Per Session: ${analyticsReport.overview.averageListingsPerSession}`);
  console.log(`Request Success Rate: ${analyticsReport.performance.requestSuccessRate}`);
  console.log(`Average Response Time: ${analyticsReport.performance.averageResponseTime}`);
  
  // Source Performance
  console.log('\n📈 SOURCE PERFORMANCE');
  console.log('-' .repeat(40));
  
  Object.entries(analyticsReport.sources).forEach(([source, stats]) => {
    console.log(`${source}: ${stats.listings} listings, ${stats.successRate.toFixed(1)}% success rate`);
  });
  
  // Geographic Distribution
  console.log('\n🌍 GEOGRAPHIC DISTRIBUTION');
  console.log('-' .repeat(40));
  
  const geoStats = sessionManager.getGeographicSessions();
  geoStats.forEach((sessions, location) => {
    console.log(`${location}: ${sessions.length} sessions`);
  });
  
  // Cache Performance
  console.log('\n💾 CACHE PERFORMANCE');
  console.log('-' .repeat(40));
  
  console.log(`Cache Size: ${perfMetrics.cache.size}/${performanceOptimizer.optimizationSettings.maxCacheSize}`);
  console.log(`Cache Hit Rate: ${perfMetrics.cache.hitRate}`);
  console.log(`Cache Hits: ${perfMetrics.cache.hits}`);
  console.log(`Cache Misses: ${perfMetrics.cache.misses}`);
  
  // Connection Pool Status
  console.log('\n🔗 CONNECTION POOL STATUS');
  console.log('-' .repeat(40));
  
  console.log(`Active Connections: ${perfMetrics.connections.active}/${perfMetrics.connections.maxConnections}`);
  console.log(`Utilization: ${perfMetrics.connections.utilization}`);
  
  // Recent Activity
  console.log('\n📅 RECENT ACTIVITY');
  console.log('-' .repeat(40));
  
  const trends = analytics.getTrendsReport(1); // Last 1 day
  if (trends.dailyTrends.length > 0) {
    const today = trends.dailyTrends[0];
    console.log(`Today: ${today.sessions} sessions, ${today.listings} listings, ${today.successRate.toFixed(1)}% success`);
  }
  
  // Optimization Status
  console.log('\n⚙️  OPTIMIZATION STATUS');
  console.log('-' .repeat(40));
  
  console.log(`Caching: ${perfMetrics.optimization.cachingEnabled ? '✅' : '❌'}`);
  console.log(`Connection Pooling: ${perfMetrics.optimization.connectionPoolingEnabled ? '✅' : '❌'}`);
  console.log(`Compression: ${perfMetrics.optimization.compressionEnabled ? '✅' : '❌'}`);
  console.log(`Resource Monitoring: ${perfMetrics.optimization.monitoringEnabled ? '✅' : '❌'}`);
  
  console.log('\n' + '=' .repeat(60));
  console.log('Dashboard updated at:', new Date().toLocaleString());
}

async function runInteractiveDemo() {
  console.log('\n🎯 INTERACTIVE DEMO MODE');
  console.log('-' .repeat(40));
  
  // Demo 1: Session Management
  console.log('\n1. Creating new session...');
  const sessionId = sessionManager.createSession({
    userAgent: userAgentManager.getNextUserAgent(),
    proxy: proxyManager.getWorkingProxy(),
    location: 'Canada',
    timezone: 'America/Toronto'
  });
  console.log(`   Session created: ${sessionId}`);
  
  // Demo 2: Performance Optimization
  console.log('\n2. Testing cache performance...');
  const testKey = 'test-cache-key';
  const testData = { message: 'Hello World', timestamp: Date.now() };
  performanceOptimizer.setCache(testKey, testData);
  const cachedData = performanceOptimizer.getCache(testKey);
  console.log(`   Cache test: ${cachedData ? '✅ Hit' : '❌ Miss'}`);
  
  // Demo 3: Analytics Recording
  console.log('\n3. Recording analytics data...');
  analytics.recordScrapingSession({
    success: true,
    duration: 5000,
    totalListings: 25,
    uniqueListings: 23,
    duplicatesRemoved: 2,
    sourceStats: {
      autotrader: { listingsFound: 25, successRate: 100 }
    }
  });
  console.log('   Analytics recorded');
  
  // Demo 4: Timing Simulation
  console.log('\n4. Simulating realistic timing...');
  await timingManager.simulatePageInteraction();
  await timingManager.addPageLoadDelay();
  console.log('   Timing simulation completed');
  
  // Demo 5: Anti-Detection Test
  console.log('\n5. Testing anti-detection measures...');
  const ua = userAgentManager.getNextUserAgent();
  const proxy = proxyManager.getWorkingProxy();
  console.log(`   User Agent: ${ua.substring(0, 50)}...`);
  console.log(`   Proxy: ${proxy ? proxy.url : 'None'}`);
  
  // Update dashboard
  await displayDashboard();
}

// Main dashboard loop
async function startDashboard() {
  console.log('🚀 Starting Enhanced AutoScraper Dashboard...\n');
  
  // Initial display
  await displayDashboard();
  
  // Run interactive demo
  await runInteractiveDemo();
  
  // Continuous updates
  setInterval(async () => {
    await displayDashboard();
  }, 30000); // Update every 30 seconds
  
  console.log('\n📊 Dashboard is running. Press Ctrl+C to exit.');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n🛑 Shutting down dashboard...');
  performanceOptimizer.cleanup();
  process.exit(0);
});

// Start the dashboard
startDashboard().catch(error => {
  console.error('❌ Dashboard failed to start:', error.message);
  process.exit(1);
});
