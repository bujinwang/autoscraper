const fs = require('fs');
const path = require('path');
const logger = require('./logger');

class PerformanceOptimizer {
  constructor() {
    this.cache = new Map();
    this.connectionPool = new Map();
    this.resourceUsage = {
      memory: 0,
      cpu: 0,
      connections: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
    this.optimizationSettings = {
      maxCacheSize: 1000,
      maxConnections: 10,
      cacheTTL: 5 * 60 * 1000, // 5 minutes
      enableCompression: true,
      enableCaching: true,
      enableConnectionPooling: true,
      enableResourceMonitoring: true
    };
    
    this.startResourceMonitoring();
  }

  // Cache Management
  setCache(key, value, ttl = this.optimizationSettings.cacheTTL) {
    if (!this.optimizationSettings.enableCaching) return;
    
    if (this.cache.size >= this.optimizationSettings.maxCacheSize) {
      this.evictOldestCache();
    }
    
    const expiry = Date.now() + ttl;
    this.cache.set(key, { value, expiry });
  }

  getCache(key) {
    if (!this.optimizationSettings.enableCaching) return null;
    
    const cached = this.cache.get(key);
    if (!cached) {
      this.resourceUsage.cacheMisses++;
      return null;
    }
    
    if (Date.now() > cached.expiry) {
      this.cache.delete(key);
      this.resourceUsage.cacheMisses++;
      return null;
    }
    
    this.resourceUsage.cacheHits++;
    return cached.value;
  }

  evictOldestCache() {
    let oldestKey = null;
    let oldestTime = Date.now();
    
    for (const [key, cached] of this.cache.entries()) {
      if (cached.expiry < oldestTime) {
        oldestTime = cached.expiry;
        oldestKey = key;
      }
    }
    
    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  clearCache() {
    this.cache.clear();
    this.resourceUsage.cacheHits = 0;
    this.resourceUsage.cacheMisses = 0;
    logger.info('Cache cleared');
  }

  // Connection Pooling
  getConnection(key) {
    if (!this.optimizationSettings.enableConnectionPooling) return null;
    
    const connection = this.connectionPool.get(key);
    if (connection && !connection.inUse) {
      connection.inUse = true;
      connection.lastUsed = Date.now();
      return connection;
    }
    
    return null;
  }

  releaseConnection(key) {
    const connection = this.connectionPool.get(key);
    if (connection) {
      connection.inUse = false;
      connection.lastUsed = Date.now();
    }
  }

  createConnection(key, connectionData) {
    if (this.connectionPool.size >= this.optimizationSettings.maxConnections) {
      this.evictOldestConnection();
    }
    
    const connection = {
      ...connectionData,
      inUse: false,
      created: Date.now(),
      lastUsed: Date.now()
    };
    
    this.connectionPool.set(key, connection);
    return connection;
  }

  evictOldestConnection() {
    let oldestKey = null;
    let oldestTime = Date.now();
    
    for (const [key, connection] of this.connectionPool.entries()) {
      if (!connection.inUse && connection.lastUsed < oldestTime) {
        oldestTime = connection.lastUsed;
        oldestKey = key;
      }
    }
    
    if (oldestKey) {
      this.connectionPool.delete(oldestKey);
    }
  }

  // Resource Monitoring
  startResourceMonitoring() {
    if (!this.optimizationSettings.enableResourceMonitoring) return;
    
    setInterval(() => {
      this.updateResourceUsage();
    }, 30000); // Every 30 seconds
  }

  updateResourceUsage() {
    const usage = process.memoryUsage();
    this.resourceUsage.memory = usage.heapUsed / 1024 / 1024; // MB
    this.resourceUsage.connections = this.connectionPool.size;
    
    // Calculate cache hit rate
    const totalCacheAccess = this.resourceUsage.cacheHits + this.resourceUsage.cacheMisses;
    const cacheHitRate = totalCacheAccess > 0 ? (this.resourceUsage.cacheHits / totalCacheAccess) * 100 : 0;
    
    if (cacheHitRate < 50) {
      logger.warn(`Low cache hit rate: ${cacheHitRate.toFixed(2)}%`);
    }
    
    if (this.resourceUsage.memory > 500) { // 500MB
      logger.warn(`High memory usage: ${this.resourceUsage.memory.toFixed(2)}MB`);
      this.optimizeMemory();
    }
  }

  optimizeMemory() {
    // Clear old cache entries
    const now = Date.now();
    for (const [key, cached] of this.cache.entries()) {
      if (now > cached.expiry) {
        this.cache.delete(key);
      }
    }
    
    // Clear unused connections
    for (const [key, connection] of this.connectionPool.entries()) {
      if (!connection.inUse && (now - connection.lastUsed) > 300000) { // 5 minutes
        this.connectionPool.delete(key);
      }
    }
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
  }

  // Performance Optimization Strategies
  optimizeRequestStrategy(requests) {
    // Group requests by domain to minimize connection overhead
    const groupedRequests = new Map();
    
    requests.forEach(request => {
      const domain = new URL(request.url).hostname;
      if (!groupedRequests.has(domain)) {
        groupedRequests.set(domain, []);
      }
      groupedRequests.get(domain).push(request);
    });
    
    // Sort requests by priority and dependencies
    const optimizedRequests = [];
    
    for (const [domain, domainRequests] of groupedRequests) {
      // Sort by priority (if specified)
      domainRequests.sort((a, b) => (b.priority || 0) - (a.priority || 0));
      optimizedRequests.push(...domainRequests);
    }
    
    return optimizedRequests;
  }

  optimizeConcurrency(requests, maxConcurrency = 3) {
    // Implement intelligent concurrency based on request type and priority
    const highPriority = requests.filter(r => r.priority > 5);
    const normalPriority = requests.filter(r => r.priority <= 5 && r.priority > 0);
    const lowPriority = requests.filter(r => !r.priority || r.priority === 0);
    
    const concurrencyMap = {
      high: Math.min(highPriority.length, Math.ceil(maxConcurrency * 0.6)),
      normal: Math.min(normalPriority.length, Math.ceil(maxConcurrency * 0.3)),
      low: Math.min(lowPriority.length, Math.ceil(maxConcurrency * 0.1))
    };
    
    return {
      requests: [...highPriority, ...normalPriority, ...lowPriority],
      concurrency: concurrencyMap
    };
  }

  // Compression and Optimization
  compressData(data) {
    if (!this.optimizationSettings.enableCompression) return data;
    
    // Simple compression for repeated patterns
    if (typeof data === 'string' && data.length > 1000) {
      // Remove extra whitespace and newlines
      return data.replace(/\s+/g, ' ').trim();
    }
    
    return data;
  }

  decompressData(data) {
    if (!this.optimizationSettings.enableCompression) return data;
    
    // Restore compressed data if needed
    return data;
  }

  // Performance Metrics
  getPerformanceMetrics() {
    const totalCacheAccess = this.resourceUsage.cacheHits + this.resourceUsage.cacheMisses;
    const cacheHitRate = totalCacheAccess > 0 ? (this.resourceUsage.cacheHits / totalCacheAccess) * 100 : 0;
    
    return {
      cache: {
        size: this.cache.size,
        hitRate: cacheHitRate.toFixed(2) + '%',
        hits: this.resourceUsage.cacheHits,
        misses: this.resourceUsage.cacheMisses
      },
      connections: {
        active: this.connectionPool.size,
        maxConnections: this.optimizationSettings.maxConnections,
        utilization: ((this.connectionPool.size / this.optimizationSettings.maxConnections) * 100).toFixed(2) + '%'
      },
      resources: {
        memoryUsage: this.resourceUsage.memory.toFixed(2) + 'MB',
        cacheSize: this.cache.size,
        connectionPoolSize: this.connectionPool.size
      },
      optimization: {
        cachingEnabled: this.optimizationSettings.enableCaching,
        connectionPoolingEnabled: this.optimizationSettings.enableConnectionPooling,
        compressionEnabled: this.optimizationSettings.enableCompression,
        monitoringEnabled: this.optimizationSettings.enableResourceMonitoring
      }
    };
  }

  // Configuration Management
  updateSettings(newSettings) {
    Object.assign(this.optimizationSettings, newSettings);
    logger.info('Performance optimization settings updated');
  }

  getSettings() {
    return { ...this.optimizationSettings };
  }

  // Cleanup
  cleanup() {
    this.clearCache();
    this.connectionPool.clear();
    logger.info('Performance optimizer cleaned up');
  }
}

module.exports = new PerformanceOptimizer();
