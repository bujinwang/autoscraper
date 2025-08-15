#!/usr/bin/env node

const logger = require('./src/utils/logger');
const userAgentManager = require('./src/utils/userAgentManager');
const timingManager = require('./src/utils/timingManager');
const proxyManager = require('./src/proxyManager');

async function testEnhancedAntiDetection() {
  console.log('🔒 Testing Enhanced Anti-Detection Measures\n');
  
  // Test User Agent Manager
  console.log('📱 Testing User Agent Manager:');
  for (let i = 0; i < 5; i++) {
    const ua = userAgentManager.getNextUserAgent();
    console.log(`  ${i + 1}. ${ua.substring(0, 80)}...`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  console.log('\n📊 User Agent Stats:');
  const uaStats = userAgentManager.getStats();
  console.log(`  Total User Agents: ${uaStats.totalUserAgents}`);
  console.log(`  Healthy User Agents: ${uaStats.healthyUserAgents}`);
  console.log(`  Average Success Rate: ${(uaStats.averageSuccessRate * 100).toFixed(1)}%`);
  console.log(`  Browser Distribution:`, uaStats.browserDistribution);
  console.log(`  OS Distribution:`, uaStats.osDistribution);
  
  // Test Timing Manager
  console.log('\n⏱️  Testing Timing Manager:');
  console.log('  Simulating realistic request patterns...');
  
  const startTime = Date.now();
  for (let i = 0; i < 3; i++) {
    console.log(`  Request ${i + 1}: Waiting for timing...`);
    await timingManager.waitForNextRequest();
    const elapsed = Date.now() - startTime;
    console.log(`    Completed in ${elapsed}ms`);
  }
  
  // Test Proxy Manager
  console.log('\n🌐 Testing Proxy Manager:');
  const proxyStats = proxyManager.getStats();
  console.log(`  Total Proxies: ${proxyStats.totalProxies}`);
  console.log(`  Healthy Proxies: ${proxyStats.healthyProxies}`);
  console.log(`  Average Success Rate: ${(proxyStats.averageSuccessRate * 100).toFixed(1)}%`);
  
  // Test proxy selection
  for (let i = 0; i < 3; i++) {
    const proxy = proxyManager.getWorkingProxy();
    if (proxy) {
      console.log(`  Selected Proxy ${i + 1}: ${proxy.url}`);
      // Simulate success/failure
      if (Math.random() > 0.3) {
        proxyManager.recordProxySuccess(proxy.url);
        console.log(`    ✅ Recorded success`);
      } else {
        proxyManager.recordProxyFailure(proxy.url);
        console.log(`    ❌ Recorded failure`);
      }
    } else {
      console.log(`  No proxy available for selection ${i + 1}`);
    }
  }
  
  // Test advanced timing patterns
  console.log('\n🎯 Testing Advanced Timing Patterns:');
  
  console.log('  Simulating page interaction...');
  await timingManager.simulatePageInteraction();
  
  console.log('  Adding page load delay...');
  await timingManager.addPageLoadDelay();
  
  console.log('  Simulating session pattern...');
  await timingManager.simulateSessionPattern();
  
  console.log('\n✅ Enhanced Anti-Detection Test Complete!');
  console.log('\n📈 Key Improvements:');
  console.log('  • Advanced browser fingerprinting evasion');
  console.log('  • Intelligent user agent rotation');
  console.log('  • Realistic timing patterns');
  console.log('  • Enhanced proxy management');
  console.log('  • Human-like behavior simulation');
  console.log('  • Canvas and WebGL fingerprinting protection');
  console.log('  • Advanced header manipulation');
  console.log('  • Session persistence techniques');
}

// Run the test
testEnhancedAntiDetection().catch(error => {
  console.error('❌ Test failed:', error.message);
  process.exit(1);
});
