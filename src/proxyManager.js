const { HttpProxyAgent } = require('http-proxy-agent');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { SocksProxyAgent } = require('socks-proxy-agent');
const axios = require('axios');
const logger = require('./utils/logger');

class ProxyManager {
  constructor() {
    this.httpProxies = this.parseProxies(process.env.HTTP_PROXIES);
    this.socksProxies = this.parseProxies(process.env.SOCKS_PROXIES);
    this.allProxies = [...this.httpProxies, ...this.socksProxies];
    this.currentIndex = 0;
    this.failedProxies = new Set();
    this.proxyStats = new Map();
    
    this.initializeStats();
  }

  parseProxies(proxyString) {
    if (!proxyString) return [];
    return proxyString.split(',').map(proxy => proxy.trim()).filter(Boolean);
  }

  initializeStats() {
    this.allProxies.forEach(proxy => {
      this.proxyStats.set(proxy, {
        requests: 0,
        failures: 0,
        lastUsed: null,
        avgResponseTime: 0
      });
    });
  }

  getNextProxy() {
    if (this.allProxies.length === 0) {
      return null;
    }

    // Filter out failed proxies
    const availableProxies = this.allProxies.filter(proxy => 
      !this.failedProxies.has(proxy)
    );

    if (availableProxies.length === 0) {
      // Reset failed proxies if all are failed
      logger.warn('All proxies failed or are marked as failed, resetting failed proxy list and trying first proxy.');
      this.failedProxies.clear();
      return this.allProxies[0]; // Return the first proxy after reset
    }

    // Round-robin selection
    const proxy = availableProxies[this.currentIndex % availableProxies.length];
    this.currentIndex++;
    
    return proxy;
  }

  createProxyAgent(proxyUrl) {
    if (!proxyUrl) return null;

    try {
      if (proxyUrl.startsWith('socks')) {
        return new SocksProxyAgent(proxyUrl);
      } else if (proxyUrl.startsWith('https://')) {
        return new HttpsProxyAgent(proxyUrl);
      } else {
        return new HttpProxyAgent(proxyUrl);
      }
    } catch (error) {
      logger.error(`Failed to create proxy agent for ${proxyUrl}:`, error.message);
      return null;
    }
  }

  async testProxy(proxyUrl, timeout = 10000) {
    const agent = this.createProxyAgent(proxyUrl);
    if (!agent) return false;

    try {
      const startTime = Date.now();
      const response = await axios.get('http://httpbin.org/ip', {
        httpAgent: agent,
        httpsAgent: agent,
        timeout
      });
      
      const responseTime = Date.now() - startTime;
      
      // Update stats
      const stats = this.proxyStats.get(proxyUrl);
      if (stats) {
        stats.requests++;
        stats.lastUsed = new Date();
        stats.avgResponseTime = (stats.avgResponseTime + responseTime) / 2;
      }

      logger.debug(`✅ Proxy ${proxyUrl} test successful. Response time: ${responseTime}ms. Origin: ${response.data.origin}`);
      return true;
    } catch (error) {
      logger.warn(`❌ Proxy ${proxyUrl} test failed: ${error.message}`);
      this.markProxyAsFailed(proxyUrl);
      return false;
    }
  }

  markProxyAsFailed(proxyUrl) {
    this.failedProxies.add(proxyUrl);
    const stats = this.proxyStats.get(proxyUrl);
    if (stats) {
      stats.failures++;
    }
    
    logger.warn(`Marked proxy as failed: ${proxyUrl}`);
    
    // Reset failed proxies after 1 hour
    setTimeout(() => {
      this.failedProxies.delete(proxyUrl);
      logger.info(`Reset failed status for proxy: ${proxyUrl}`);
    }, 60 * 60 * 1000);
  }

  async getWorkingProxy() {
    if (this.allProxies.length === 0) {
      return null;
    }

    const maxAttempts = this.allProxies.length;
    let attempts = 0;

    while (attempts < maxAttempts) {
      const proxy = this.getNextProxy();
      if (!proxy) break;

      // Skip recently failed proxies
      if (this.failedProxies.has(proxy)) {
        attempts++;
        continue;
      }

      // Test proxy if it hasn't been used recently
      const stats = this.proxyStats.get(proxy);
      const shouldTest = !stats.lastUsed || 
        (Date.now() - stats.lastUsed.getTime()) > 30 * 60 * 1000; // 30 minutes

      if (shouldTest) {
        logger.debug(`Proxy ${proxy} has not been used recently or has no stats. Testing it now.`);
        const isWorking = await this.testProxy(proxy);
        if (!isWorking) {
          attempts++;
          logger.debug(`Proxy ${proxy} failed test, trying next one.`);
          continue;
        }
      } else {
        logger.debug(`Proxy ${proxy} was recently used and is assumed working.`);
      }

      return {
        url: proxy,
        agent: this.createProxyAgent(proxy)
      };
    }

    logger.warn('No working proxies available after all attempts.');
    return null;
  }

  getProxyStats() {
    const stats = {};
    for (const [proxy, data] of this.proxyStats) {
      stats[proxy] = {
        ...data,
        isFailed: this.failedProxies.has(proxy)
      };
    }
    return stats;
  }

  resetFailedProxies() {
    this.failedProxies.clear();
    logger.info('Reset all failed proxies');
  }
}

module.exports = new ProxyManager();