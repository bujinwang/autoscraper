const UserAgent = require('user-agents');

class UserAgentManager {
  constructor() {
    this.userAgents = [];
    this.currentIndex = 0;
    this.lastRotationTime = Date.now();
    this.rotationInterval = 60000; // 1 minute
    this.initializeUserAgents();
  }

  initializeUserAgents() {
    // Generate a diverse set of realistic user agents
    const userAgentGenerator = new UserAgent({ deviceCategory: 'desktop' });
    
    // Create multiple user agents with different characteristics
    for (let i = 0; i < 20; i++) {
      const ua = userAgentGenerator.random();
      this.userAgents.push({
        string: ua.toString(),
        browser: ua.data.browser,
        os: ua.data.os,
        platform: ua.data.platform,
        lastUsed: 0,
        successRate: 1.0,
        failures: 0
      });
    }

    // Add some specific Canadian user agents
    const canadianUserAgents = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ];

    canadianUserAgents.forEach(uaString => {
      this.userAgents.push({
        string: uaString,
        browser: this.parseBrowser(uaString),
        os: this.parseOS(uaString),
        platform: this.parsePlatform(uaString),
        lastUsed: 0,
        successRate: 1.0,
        failures: 0
      });
    });
  }

  parseBrowser(uaString) {
    if (uaString.includes('Chrome')) return 'Chrome';
    if (uaString.includes('Firefox')) return 'Firefox';
    if (uaString.includes('Safari') && !uaString.includes('Chrome')) return 'Safari';
    if (uaString.includes('Edge')) return 'Edge';
    return 'Unknown';
  }

  parseOS(uaString) {
    if (uaString.includes('Mac OS X')) return 'macOS';
    if (uaString.includes('Windows NT')) return 'Windows';
    if (uaString.includes('Linux')) return 'Linux';
    return 'Unknown';
  }

  parsePlatform(uaString) {
    if (uaString.includes('Macintosh')) return 'MacIntel';
    if (uaString.includes('Windows')) return 'Win32';
    if (uaString.includes('Linux')) return 'Linux x86_64';
    return 'Unknown';
  }

  getNextUserAgent() {
    const now = Date.now();
    
    // Check if it's time to rotate
    if (now - this.lastRotationTime > this.rotationInterval) {
      this.rotateUserAgents();
      this.lastRotationTime = now;
    }

    // Get the best user agent based on success rate and last used time
    const sortedUserAgents = this.userAgents
      .filter(ua => ua.failures < 3)
      .sort((a, b) => {
        // Primary sort by success rate
        if (b.successRate !== a.successRate) {
          return b.successRate - a.successRate;
        }
        // Secondary sort by time since last use
        return a.lastUsed - b.lastUsed;
      });

    if (sortedUserAgents.length === 0) {
      // Reset failures if all user agents have too many failures
      this.userAgents.forEach(ua => ua.failures = 0);
      return this.userAgents[0];
    }

    // Use weighted random selection for top 5 user agents
    const topUserAgents = sortedUserAgents.slice(0, 5);
    const weights = topUserAgents.map((ua, index) => Math.pow(0.8, index));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    
    let random = Math.random() * totalWeight;
    for (let i = 0; i < topUserAgents.length; i++) {
      random -= weights[i];
      if (random <= 0) {
        const selectedUA = topUserAgents[i];
        selectedUA.lastUsed = now;
        return selectedUA.string;
      }
    }

    const selectedUA = topUserAgents[0];
    selectedUA.lastUsed = now;
    return selectedUA.string;
  }

  recordSuccess(userAgentString) {
    const ua = this.userAgents.find(ua => ua.string === userAgentString);
    if (ua) {
      ua.failures = Math.max(0, ua.failures - 1);
      ua.successRate = Math.min(1.0, ua.successRate + 0.05);
    }
  }

  recordFailure(userAgentString) {
    const ua = this.userAgents.find(ua => ua.string === userAgentString);
    if (ua) {
      ua.failures++;
      ua.successRate = Math.max(0.0, ua.successRate - 0.1);
    }
  }

  rotateUserAgents() {
    // Shuffle the user agent list
    for (let i = this.userAgents.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.userAgents[i], this.userAgents[j]] = [this.userAgents[j], this.userAgents[i]];
    }
  }

  getStats() {
    return {
      totalUserAgents: this.userAgents.length,
      healthyUserAgents: this.userAgents.filter(ua => ua.failures === 0).length,
      averageSuccessRate: this.userAgents.length > 0 
        ? this.userAgents.reduce((sum, ua) => sum + ua.successRate, 0) / this.userAgents.length 
        : 0,
      browserDistribution: this.getBrowserDistribution(),
      osDistribution: this.getOSDistribution()
    };
  }

  getBrowserDistribution() {
    const distribution = {};
    this.userAgents.forEach(ua => {
      distribution[ua.browser] = (distribution[ua.browser] || 0) + 1;
    });
    return distribution;
  }

  getOSDistribution() {
    const distribution = {};
    this.userAgents.forEach(ua => {
      distribution[ua.os] = (distribution[ua.os] || 0) + 1;
    });
    return distribution;
  }
}

module.exports = new UserAgentManager();
