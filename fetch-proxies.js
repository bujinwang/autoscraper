#!/usr/bin/env node

const ProxyFetcher = require('./src/utils/proxyFetcher');
const logger = require('./src/utils/logger');

async function main() {
  console.log('🚀 Starting Free Proxy Discovery...\n');
  
  const fetcher = new ProxyFetcher();
  
  try {
    // Fetch and test proxies
    const workingProxies = await fetcher.fetchAndTestProxies();
    
    if (workingProxies.length > 0) {
      console.log('\n✅ Working Proxies Found:');
      console.log('========================');
      workingProxies.slice(0, 10).forEach((proxy, index) => {
        console.log(`${index + 1}. ${proxy.proxy} (${proxy.responseTime}ms)`);
      });
      
      if (workingProxies.length > 10) {
        console.log(`... and ${workingProxies.length - 10} more`);
      }
      
      console.log('\n📁 Proxies saved to: working_proxies.txt');
      console.log('\n💡 To use these proxies in your .env file:');
      console.log('HTTP_PROXIES=' + workingProxies.map(p => p.proxy).join(','));
    } else {
      console.log('\n❌ No working proxies found. Try again later.');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

// Run the script
if (require.main === module) {
  main();
}

module.exports = main;
