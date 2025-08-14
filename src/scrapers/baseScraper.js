const puppeteer = require('puppeteer');
const axios = require('axios');
const cheerio = require('cheerio');
const UserAgent = require('user-agents');
const { RateLimiterMemory } = require('rate-limiter-flexible');
const proxyManager = require('../proxyManager');
const logger = require('../utils/logger');

class BaseScraper {
  constructor(name, options = {}) {
    this.name = name;
    this.baseUrl = options.baseUrl || '';
    this.useHeadlessBrowser = options.useHeadlessBrowser || process.env.HEADLESS_BROWSER === 'true';
    this.requestTimeout = options.requestTimeout || parseInt(process.env.REQUEST_TIMEOUT_MS) || 30000;
    this.retryAttempts = options.retryAttempts || parseInt(process.env.RETRY_ATTEMPTS) || 3;
    this.retryDelay = options.retryDelay || parseInt(process.env.RETRY_DELAY_MS) || 5000;
    this.fallbackToHttp = options.fallbackToHttp !== false; // Allow fallback to HTTP requests
    
    // Rate limiter
    this.rateLimiter = new RateLimiterMemory({
      points: parseInt(process.env.REQUESTS_PER_MINUTE) || 30,
      duration: 60, // per minute
    });

    this.userAgent = new UserAgent({ deviceCategory: 'desktop' });
    this.browser = null;
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalCarsScraped: 0,
      lastScrapeTime: null
    };
  }

  async initialize() {
    if (this.useHeadlessBrowser && !this.browser) {
      const launchOptions = {
        headless: 'new',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu',
          '--disable-web-security',
          '--disable-features=VizDisplayCompositor'
        ]
      };
      logger.info(`Initializing headless browser for ${this.name}. Headless mode: ${launchOptions.headless}`);

      // Use system Chrome on macOS if available
      if (process.platform === 'darwin') {
        const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
        try {
          const fs = require('fs');
          if (fs.existsSync(chromePath)) {
            launchOptions.executablePath = chromePath;
            logger.info(`Using system Chrome: ${chromePath}`);
          }
        } catch (error) {
          logger.warn(`Could not set Chrome executable path for ${this.name}:`, error.message);
        }
      }

      try {
        this.browser = await puppeteer.launch(launchOptions);
        logger.info(`Browser initialized successfully for ${this.name}. Executable path: ${this.browser.executablePath}`);
      } catch (error) {
        logger.error(`Failed to initialize browser for ${this.name}:`, error); // Log full error object
        
        if (this.fallbackToHttp) {
          logger.warn(`${this.name}: Falling back to HTTP requests (no headless browser)`);
          this.useHeadlessBrowser = false;
          this.browser = null;
        } else {
          throw error;
        }
      }
    }
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async waitForRateLimit() {
    try {
      await this.rateLimiter.consume(this.name);
    } catch (rejRes) {
      const waitTime = rejRes.msBeforeNext || 1000;
      logger.warn(`Rate limit exceeded for ${this.name}. Waiting ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  getRandomUserAgent() {
    if (process.env.ROTATE_USER_AGENTS === 'true') {
      return this.userAgent.random().toString();
    }
    return this.userAgent.toString();
  }

  async makeRequest(url, options = {}) {
    await this.waitForRateLimit();
    
    this.stats.totalRequests++;
    let lastError;

    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        logger.debug(`${this.name}: Attempt ${attempt} for ${url}`);
        
        // Get proxy from proxy manager
        const proxy = await proxyManager.getWorkingProxy();
        
        if (proxy) {
          logger.debug(`${this.name}: Using proxy ${proxy.url} for ${url}`);
        } else {
          logger.debug(`${this.name}: No proxy used for ${url}`);
        }
        
        const requestOptions = {
          timeout: this.requestTimeout,
          headers: {
            'User-Agent': this.getRandomUserAgent(),
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
            ...options.headers
          },
          ...options
        };

        if (proxy) {
          requestOptions.httpAgent = proxy.agent;
          requestOptions.httpsAgent = proxy.agent;
        }

        const response = await axios.get(url, requestOptions);
        this.stats.successfulRequests++;
        logger.debug(`${this.name}: Successfully fetched ${url}`);
        
        return response.data;
      } catch (error) {
        lastError = error;
        logger.warn(`${this.name}: Attempt ${attempt} failed for ${url}:`, error.message);
        
        if (attempt < this.retryAttempts) {
          const delay = this.retryDelay * attempt; // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    this.stats.failedRequests++;
    throw new Error(`Failed to fetch ${url} after ${this.retryAttempts} attempts. Last error: ${lastError.message}`);
  }

  async makeRequestWithBrowser(url, options = {}) {
    if (!this.browser) {
      await this.initialize();
    }

    await this.waitForRateLimit();
    this.stats.totalRequests++;

    const page = await this.browser.newPage();
    
    try {
      // Get proxy from proxy manager
      const proxy = await proxyManager.getWorkingProxy();
      
      if (proxy && proxy.url) {
        logger.debug(`${this.name}: Setting browser proxy to ${proxy.url}`);
        // Set up proxy authentication if the proxy has credentials
        try {
          const url_parts = new URL(proxy.url);
          if (url_parts.username && url_parts.password) {
            await page.authenticate({
              username: url_parts.username,
              password: url_parts.password
            });
          }
        } catch (authError) {
          logger.warn(`${this.name}: Failed to set proxy authentication:`, authError.message);
        }
      } else {
        logger.debug(`${this.name}: No working proxy available for browser request.`);
      }
      
      // Set user agent
      await page.setUserAgent(this.getRandomUserAgent());
      
      // Set viewport
      await page.setViewport({ width: 1920, height: 1080 });

      // Set additional headers
      await page.setExtraHTTPHeaders({
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      });

      // Navigate to page with better error handling
      try {
        await page.goto(url, {
          waitUntil: 'networkidle2',
          timeout: this.requestTimeout
        });
      } catch (navigationError) {
        logger.warn(`${this.name}: Navigation timeout for ${url}, trying with domcontentloaded`);
        await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: this.requestTimeout
        });
      }

      // Wait for specific selectors if provided - with better error handling
      if (options.waitForSelector) {
        try {
          // Split multiple selectors and try each one
          const selectors = options.waitForSelector.split(',').map(s => s.trim());
          let selectorFound = false;
          
          for (const selector of selectors) {
            try {
              await page.waitForSelector(selector, { timeout: 5000 });
              logger.debug(`${this.name}: Found selector: ${selector}`);
              selectorFound = true;
              break;
            } catch (individualSelectorError) {
              // Continue to next selector
              continue;
            }
          }
          
          if (!selectorFound) {
            logger.debug(`${this.name}: None of the selectors found: ${options.waitForSelector}, continuing anyway`);
          }
        } catch (selectorError) {
          logger.debug(`${this.name}: Selector waiting failed: ${selectorError.message}, continuing anyway`);
        }
      }

      // Execute custom script if provided
      if (options.evaluate) {
        try {
          await page.evaluate(options.evaluate);
        } catch (evaluateError) {
          logger.warn(`${this.name}: Custom evaluate script failed:`, evaluateError.message);
        }
      }

      const content = await page.content();
      this.stats.successfulRequests++;
      
      return content;
    } catch (error) {
      this.stats.failedRequests++;
      logger.error(`${this.name}: Browser request failed for ${url}:`, error.message);
      throw error;
    } finally {
      try {
        await page.close();
      } catch (closeError) {
        logger.warn(`${this.name}: Failed to close page:`, closeError.message);
      }
    }
  }

  parsePrice(priceString) {
    if (!priceString) return null;
    
    // Remove currency symbols and convert to number
    const cleanPrice = priceString.replace(/[$,\s]/g, '');
    const price = parseFloat(cleanPrice);
    
    return isNaN(price) ? null : price;
  }

  parseYear(yearString) {
    if (!yearString) return null;
    
    const year = parseInt(yearString);
    return (year && year >= 1900 && year <= new Date().getFullYear() + 1) ? year : null;
  }

  parseMileage(mileageString) {
    if (!mileageString) return null;
    
    const cleanMileage = mileageString.replace(/[,\s]/g, '');
    const mileage = parseFloat(cleanMileage);
    
    return isNaN(mileage) ? null : mileage;
  }

  cleanText(text) {
    if (!text) return '';
    return text.trim().replace(/\s+/g, ' ');
  }

  async scrape(searchParams = {}) {
    throw new Error('Scrape method must be implemented by subclasses');
  }

  async scrapeListings(listingUrls) {
    const results = [];
    
    for (const url of listingUrls) {
      try {
        const listing = await this.scrapeListing(url);
        if (listing) {
          results.push(listing);
          this.stats.totalCarsScraped++;
        }
      } catch (error) {
        logger.error(`${this.name}: Failed to scrape listing ${url}:`, error.message);
      }
    }

    return results;
  }

  async scrapeListing(url) {
    throw new Error('ScrapeListing method must be implemented by subclasses');
  }

  getStats() {
    return {
      ...this.stats,
      successRate: this.stats.totalRequests > 0 
        ? (this.stats.successfulRequests / this.stats.totalRequests * 100).toFixed(2)
        : '0.00'
    };
  }

  updateLastScrapeTime() {
    this.stats.lastScrapeTime = new Date();
  }
}

module.exports = BaseScraper;