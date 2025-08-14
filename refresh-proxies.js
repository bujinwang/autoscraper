#!/usr/bin/env node

const ProxyFetcher = require('./src/utils/proxyFetcher');
const logger = require('./src/utils/logger');

async function refreshProxies() {
  console.log('🔄 Refreshing proxy list...\n');
  
  const fetcher = new ProxyFetcher();
  
  try {
    // Fetch and test new proxies
    const workingProxies = await fetcher.fetchAndTestProxies();
    
    if (workingProxies.length > 0) {
      console.log(`\n✅ Found ${workingProxies.length} fresh working proxies`);
      
      // Update .env file
      const fs = require('fs').promises;
      const envContent = await fs.readFile('.env', 'utf8');
      const proxyString = workingProxies.map(p => p.proxy).join(',');
      
      const updatedEnv = envContent.replace(
        /HTTP_PROXIES=.*/,
        `HTTP_PROXIES=${proxyString}`
      );
      
      await fs.writeFile('.env', updatedEnv);
      console.log('✅ Updated .env file with fresh proxies');
      
      // Show top 5 fastest proxies
      console.log('\n🏆 Top 5 fastest proxies:');
      workingProxies.slice(0, 5).forEach((proxy, index) => {
        console.log(`${index + 1}. ${proxy.proxy} (${proxy.responseTime}ms)`);
      });
      
    } else {
      console.log('\n❌ No working proxies found. Keeping existing ones.');
    }
    
  } catch (error) {
    console.error('❌ Error refreshing proxies:', error.message);
  }
}

// Run the script
if (require.main === module) {
  refreshProxies();
}

module.exports = refreshProxies;
