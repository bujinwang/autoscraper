const axios = require('axios');
const logger = require('./logger');

class ProxyFetcher {
  constructor() {
    this.workingProxies = [];
    this.testTimeout = 10000;
  }

  // Fetch proxies from FreeProxyList.net
  async fetchFromFreeProxyList() {
    try {
      logger.info('Fetching proxies from FreeProxyList.net...');
      const response = await axios.get('https://free-proxy-list.net/', {
        timeout: 15000
      });

      const html = response.data;
      const proxyRegex = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):(\d+)/g;
      const matches = html.match(proxyRegex);

      if (matches) {
        const proxies = matches.map(match => `http://${match}`);
        logger.info(`Found ${proxies.length} proxies from FreeProxyList.net`);
        return proxies;
      }
      return [];
    } catch (error) {
      logger.error('Error fetching from FreeProxyList.net:', error.message);
      return [];
    }
  }

  // Fetch proxies from ProxyScrape
  async fetchFromProxyScrape() {
    try {
      logger.info('Fetching proxies from ProxyScrape...');
      const response = await axios.get('https://api.proxyscrape.com/v2/?request=get&protocol=http&timeout=10000&country=all&ssl=all&anonymity=all', {
        timeout: 15000
      });

      const proxies = response.data.split('\n')
        .filter(line => line.trim())
        .map(proxy => `http://${proxy.trim()}`);

      logger.info(`Found ${proxies.length} proxies from ProxyScrape`);
      return proxies;
    } catch (error) {
      logger.error('Error fetching from ProxyScrape:', error.message);
      return [];
    }
  }

  // Test a single proxy
  async testProxy(proxyUrl) {
    try {
      const startTime = Date.now();
      const response = await axios.get('http://httpbin.org/ip', {
        proxy: {
          host: proxyUrl.replace('http://', '').split(':')[0],
          port: parseInt(proxyUrl.split(':')[2])
        },
        timeout: this.testTimeout
      });

      const responseTime = Date.now() - startTime;
      
      if (response.data && response.data.origin) {
        logger.debug(`✅ Proxy ${proxyUrl} working (${responseTime}ms)`);
        return {
          proxy: proxyUrl,
          responseTime,
          working: true
        };
      }
      return { proxy: proxyUrl, working: false };
    } catch (error) {
      logger.debug(`❌ Proxy ${proxyUrl} failed: ${error.message}`);
      return { proxy: proxyUrl, working: false };
    }
  }

  // Test multiple proxies concurrently
  async testProxies(proxies, maxConcurrent = 10) {
    logger.info(`Testing ${proxies.length} proxies...`);
    const workingProxies = [];
    
    // Test proxies in batches to avoid overwhelming
    for (let i = 0; i < proxies.length; i += maxConcurrent) {
      const batch = proxies.slice(i, i + maxConcurrent);
      const promises = batch.map(proxy => this.testProxy(proxy));
      
      const results = await Promise.allSettled(promises);
      
      results.forEach(result => {
        if (result.status === 'fulfilled' && result.value.working) {
          workingProxies.push(result.value);
        }
      });

      // Small delay between batches
      if (i + maxConcurrent < proxies.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Sort by response time
    workingProxies.sort((a, b) => a.responseTime - b.responseTime);
    
    logger.info(`Found ${workingProxies.length} working proxies out of ${proxies.length}`);
    return workingProxies;
  }

  // Main method to fetch and test proxies
  async fetchAndTestProxies() {
    logger.info('Starting proxy discovery and testing...');
    
    // Fetch from multiple sources
    const [freeProxyList, proxyScrape] = await Promise.all([
      this.fetchFromFreeProxyList(),
      this.fetchFromProxyScrape()
    ]);

    // Combine and remove duplicates
    const allProxies = [...new Set([...freeProxyList, ...proxyScrape])];
    logger.info(`Total unique proxies found: ${allProxies.length}`);

    // Test all proxies
    const workingProxies = await this.testProxies(allProxies);
    
    // Save working proxies to file
    await this.saveWorkingProxies(workingProxies);
    
    return workingProxies;
  }

  // Save working proxies to a file
  async saveWorkingProxies(workingProxies) {
    const fs = require('fs').promises;
    const proxyList = workingProxies.map(p => p.proxy).join('\n');
    
    try {
      await fs.writeFile('working_proxies.txt', proxyList);
      logger.info(`Saved ${workingProxies.length} working proxies to working_proxies.txt`);
    } catch (error) {
      logger.error('Error saving proxies:', error.message);
    }
  }

  // Load proxies from file
  async loadProxiesFromFile(filename = 'working_proxies.txt') {
    const fs = require('fs').promises;
    try {
      const content = await fs.readFile(filename, 'utf8');
      return content.split('\n').filter(line => line.trim());
    } catch (error) {
      logger.warn(`Could not load proxies from ${filename}:`, error.message);
      return [];
    }
  }
}

module.exports = ProxyFetcher;
