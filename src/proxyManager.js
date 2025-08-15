const fs = require('fs');
const path = require('path');
const axios = require('axios');
const logger = require('./utils/logger');

class ProxyManager {
  constructor() {
    this.proxies = [];
    this.workingProxies = [];
    this.proxyStats = new Map(); // Track proxy performance
    this.currentProxyIndex = 0;
    this.lastRotationTime = Date.now();
    this.rotationInterval = 30000; // 30 seconds
    this.maxFailures = 3;
    this.proxyFile = path.join(process.cwd(), 'working_proxies.txt');
    this.loadProxies();
  }

  loadProxies() {
    try {
      if (fs.existsSync(this.proxyFile)) {
        const content = fs.readFileSync(this.proxyFile, 'utf8');
        this.workingProxies = content
          .split('\n')
          .filter(line => line.trim())
          .map(line => {
            const [url, type = 'http'] = line.split('|');
            return { url: url.trim(), type: type.trim(), lastUsed: 0, failures: 0, successRate: 1.0 };
          });
        logger.info(`Loaded ${this.workingProxies.length} working proxies from file`);
      }
    } catch (error) {
      logger.error('Failed to load proxies:', error.message);
    }
  }

  async getWorkingProxy() {
    if (this.workingProxies.length === 0) {
      logger.warn('No working proxies available');
      return null;
    }

    // Check if it's time to rotate proxies
    const now = Date.now();
    if (now - this.lastRotationTime > this.rotationInterval) {
      this.rotateProxies();
      this.lastRotationTime = now;
    }

    // Get the next proxy using intelligent selection
    const proxy = this.getNextProxy();
    
    if (proxy) {
      proxy.lastUsed = now;
      logger.debug(`Selected proxy: ${proxy.url} (type: ${proxy.type})`);
    }

    return proxy;
  }

  getNextProxy() {
    if (this.workingProxies.length === 0) return null;

    // Sort proxies by success rate and last used time
    const sortedProxies = this.workingProxies
      .filter(proxy => proxy.failures < this.maxFailures)
      .sort((a, b) => {
        // Primary sort by success rate
        if (b.successRate !== a.successRate) {
          return b.successRate - a.successRate;
        }
        // Secondary sort by time since last use (prefer less recently used)
        return a.lastUsed - b.lastUsed;
      });

    if (sortedProxies.length === 0) {
      // If all proxies have too many failures, reset failures and try again
      this.workingProxies.forEach(proxy => proxy.failures = 0);
      return this.workingProxies[0];
    }

    // Use weighted random selection for top 3 proxies
    const topProxies = sortedProxies.slice(0, 3);
    const weights = topProxies.map((proxy, index) => Math.pow(0.7, index));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    
    let random = Math.random() * totalWeight;
    for (let i = 0; i < topProxies.length; i++) {
      random -= weights[i];
      if (random <= 0) {
        return topProxies[i];
      }
    }

    return topProxies[0];
  }

  async testProxy(proxy) {
    const testUrl = 'https://httpbin.org/ip';
    const timeout = 10000;

    try {
      const response = await axios.get(testUrl, {
        proxy: {
          host: proxy.host,
          port: proxy.port,
          protocol: proxy.type
        },
        timeout: timeout,
        validateStatus: () => true
      });

      return response.status === 200;
    } catch (error) {
      return false;
    }
  }

  recordProxySuccess(proxyUrl) {
    const proxy = this.workingProxies.find(p => p.url === proxyUrl);
    if (proxy) {
      proxy.failures = Math.max(0, proxy.failures - 1);
      proxy.successRate = Math.min(1.0, proxy.successRate + 0.1);
      logger.debug(`Proxy success recorded: ${proxyUrl}`);
    }
  }

  recordProxyFailure(proxyUrl) {
    const proxy = this.workingProxies.find(p => p.url === proxyUrl);
    if (proxy) {
      proxy.failures++;
      proxy.successRate = Math.max(0.0, proxy.successRate - 0.2);
      logger.debug(`Proxy failure recorded: ${proxyUrl} (failures: ${proxy.failures})`);
      
      // Remove proxy if it has too many failures
      if (proxy.failures >= this.maxFailures) {
        const index = this.workingProxies.indexOf(proxy);
        if (index > -1) {
          this.workingProxies.splice(index, 1);
          logger.warn(`Removed failing proxy: ${proxyUrl}`);
        }
      }
    }
  }

  rotateProxies() {
    // Shuffle the proxy list to avoid predictable patterns
    for (let i = this.workingProxies.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.workingProxies[i], this.workingProxies[j]] = [this.workingProxies[j], this.workingProxies[i]];
    }
    logger.debug('Proxy rotation completed');
  }

  async refreshProxies() {
    logger.info('Starting proxy refresh...');
    
    try {
      // Fetch new proxies from multiple sources
      const newProxies = await this.fetchProxiesFromSources();
      
      // Test all proxies
      const workingProxies = await this.testProxies(newProxies);
      
      // Update working proxies list
      this.workingProxies = workingProxies;
      
      // Save to file
      this.saveProxies();
      
      logger.info(`Proxy refresh completed. Found ${workingProxies.length} working proxies`);
      return workingProxies.length;
    } catch (error) {
      logger.error('Proxy refresh failed:', error.message);
      return 0;
    }
  }

  async fetchProxiesFromSources() {
    const proxies = new Set();
    
    try {
      // Fetch from multiple free proxy sources
      const sources = [
        'https://api.proxyscrape.com/v2/?request=get&protocol=http&timeout=10000&country=all&ssl=all&anonymity=all',
        'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
        'https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt'
      ];

      for (const source of sources) {
        try {
          const response = await axios.get(source, { timeout: 10000 });
          const lines = response.data.split('\n').filter(line => line.trim());
          
          lines.forEach(line => {
            const proxy = line.trim();
            if (this.isValidProxyFormat(proxy)) {
              proxies.add(proxy);
            }
          });
          
          logger.debug(`Fetched ${lines.length} proxies from ${source}`);
        } catch (error) {
          logger.warn(`Failed to fetch from ${source}:`, error.message);
        }
      }
    } catch (error) {
      logger.error('Failed to fetch proxies from sources:', error.message);
    }

    return Array.from(proxies);
  }

  isValidProxyFormat(proxy) {
    // Basic validation for proxy format (IP:PORT)
    const proxyRegex = /^(\d{1,3}\.){3}\d{1,3}:\d{1,5}$/;
    return proxyRegex.test(proxy);
  }

  async testProxies(proxies) {
    const workingProxies = [];
    const testUrl = 'https://httpbin.org/ip';
    const concurrency = 10; // Test 10 proxies at a time
    
    logger.info(`Testing ${proxies.length} proxies...`);
    
    for (let i = 0; i < proxies.length; i += concurrency) {
      const batch = proxies.slice(i, i + concurrency);
      const promises = batch.map(async (proxy) => {
        try {
          const [host, port] = proxy.split(':');
          const proxyConfig = {
            host: host,
            port: parseInt(port),
            protocol: 'http'
          };

          const response = await axios.get(testUrl, {
            proxy: proxyConfig,
            timeout: 5000,
            validateStatus: () => true
          });

          if (response.status === 200) {
            return {
              url: `http://${proxy}`,
              type: 'http',
              lastUsed: 0,
              failures: 0,
              successRate: 1.0
            };
          }
        } catch (error) {
          // Proxy failed
        }
        return null;
      });

      const results = await Promise.all(promises);
      const validProxies = results.filter(proxy => proxy !== null);
      workingProxies.push(...validProxies);
      
      logger.debug(`Batch ${Math.floor(i / concurrency) + 1}: ${validProxies.length}/${batch.length} proxies working`);
    }

    return workingProxies;
  }

  saveProxies() {
    try {
      const content = this.workingProxies
        .map(proxy => `${proxy.url}|${proxy.type}`)
        .join('\n');
      
      fs.writeFileSync(this.proxyFile, content);
      logger.info(`Saved ${this.workingProxies.length} working proxies to file`);
    } catch (error) {
      logger.error('Failed to save proxies:', error.message);
    }
  }

  getStats() {
    return {
      totalProxies: this.workingProxies.length,
      healthyProxies: this.workingProxies.filter(p => p.failures === 0).length,
      averageSuccessRate: this.workingProxies.length > 0 
        ? this.workingProxies.reduce((sum, p) => sum + p.successRate, 0) / this.workingProxies.length 
        : 0
    };
  }
}

module.exports = new ProxyManager();