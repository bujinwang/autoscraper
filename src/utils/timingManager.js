class TimingManager {
  constructor() {
    this.lastRequestTime = 0;
    this.requestPatterns = [];
    this.minDelay = 2000; // 2 seconds minimum
    this.maxDelay = 8000; // 8 seconds maximum
    this.initializePatterns();
  }

  initializePatterns() {
    // Define realistic human browsing patterns
    this.requestPatterns = [
      // Fast browsing (quick clicks)
      { minDelay: 1000, maxDelay: 3000, probability: 0.2 },
      // Normal browsing
      { minDelay: 2000, maxDelay: 5000, probability: 0.5 },
      // Slow browsing (reading content)
      { minDelay: 4000, maxDelay: 8000, probability: 0.2 },
      // Very slow browsing (deep reading)
      { minDelay: 6000, maxDelay: 12000, probability: 0.1 }
    ];
  }

  async waitForNextRequest() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    // Calculate appropriate delay based on patterns
    const delay = this.calculateDelay();
    
    // Ensure minimum time between requests
    const actualDelay = Math.max(delay, this.minDelay - timeSinceLastRequest);
    
    if (actualDelay > 0) {
      await this.sleep(actualDelay);
    }
    
    this.lastRequestTime = Date.now();
  }

  calculateDelay() {
    // Use weighted random selection based on patterns
    const random = Math.random();
    let cumulativeProbability = 0;
    
    for (const pattern of this.requestPatterns) {
      cumulativeProbability += pattern.probability;
      if (random <= cumulativeProbability) {
        return this.getRandomDelay(pattern.minDelay, pattern.maxDelay);
      }
    }
    
    // Fallback to normal pattern
    return this.getRandomDelay(2000, 5000);
  }

  getRandomDelay(min, max) {
    // Add some randomness to make it less predictable
    const baseDelay = Math.random() * (max - min) + min;
    const jitter = (Math.random() - 0.5) * 1000; // ±500ms jitter
    return Math.max(0, baseDelay + jitter);
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Simulate human-like page interaction delays
  async simulatePageInteraction() {
    const interactionTypes = [
      { type: 'scroll', delay: 500, probability: 0.4 },
      { type: 'read', delay: 2000, probability: 0.3 },
      { type: 'click', delay: 100, probability: 0.2 },
      { type: 'hover', delay: 300, probability: 0.1 }
    ];

    const random = Math.random();
    let cumulativeProbability = 0;
    
    for (const interaction of interactionTypes) {
      cumulativeProbability += interaction.probability;
      if (random <= cumulativeProbability) {
        await this.sleep(interaction.delay);
        break;
      }
    }
  }

  // Add random delays between page loads
  async addPageLoadDelay() {
    const pageLoadDelays = [
      { delay: 3000, probability: 0.3 }, // Quick page load
      { delay: 5000, probability: 0.4 }, // Normal page load
      { delay: 8000, probability: 0.2 }, // Slow page load
      { delay: 12000, probability: 0.1 } // Very slow page load
    ];

    const random = Math.random();
    let cumulativeProbability = 0;
    
    for (const pageDelay of pageLoadDelays) {
      cumulativeProbability += pageDelay.probability;
      if (random <= cumulativeProbability) {
        await this.sleep(pageDelay.delay);
        break;
      }
    }
  }

  // Simulate realistic session patterns
  async simulateSessionPattern() {
    const sessionPatterns = [
      { type: 'morning', delays: [2000, 3000, 4000], probability: 0.3 },
      { type: 'afternoon', delays: [1500, 2500, 3500], probability: 0.4 },
      { type: 'evening', delays: [3000, 5000, 7000], probability: 0.2 },
      { type: 'night', delays: [4000, 6000, 8000], probability: 0.1 }
    ];

    const random = Math.random();
    let cumulativeProbability = 0;
    
    for (const pattern of sessionPatterns) {
      cumulativeProbability += pattern.probability;
      if (random <= cumulativeProbability) {
        const delay = pattern.delays[Math.floor(Math.random() * pattern.delays.length)];
        await this.sleep(delay);
        break;
      }
    }
  }

  // Add exponential backoff for failed requests
  async exponentialBackoff(attempt, baseDelay = 1000) {
    const delay = baseDelay * Math.pow(2, attempt - 1);
    const jitter = Math.random() * 1000;
    await this.sleep(delay + jitter);
  }

  // Get current time since last request
  getTimeSinceLastRequest() {
    return Date.now() - this.lastRequestTime;
  }

  // Reset timing (useful for new sessions)
  reset() {
    this.lastRequestTime = 0;
  }
}

module.exports = new TimingManager();
