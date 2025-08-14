const cheerio = require('cheerio');
const BaseScraper = require('./baseScraper');
const logger = require('../utils/logger');

class FacebookMarketplaceScraper extends BaseScraper {
  constructor() {
    super('FacebookMarketplace', {
      baseUrl: 'https://www.facebook.com/marketplace',
      useHeadlessBrowser: true, // Facebook requires browser rendering
      fallbackToHttp: true // Allow fallback to HTTP requests if browser fails
    });
  }

  buildSearchUrl(params = {}) {
    const {
      make = '',
      model = '',
      minPrice = '',
      maxPrice = '',
      minYear = '',
      maxYear = '',
      location = '',
      radius = '100'
    } = params;

    const searchUrl = `${this.baseUrl}/category/vehicles`;
    const searchParams = new URLSearchParams();

    // Build query string
    let query = '';
    if (make) query += make + ' ';
    if (model) query += model + ' ';
    if (query) searchParams.append('query', query.trim());

    if (minPrice) searchParams.append('minPrice', minPrice);
    if (maxPrice) searchParams.append('maxPrice', maxPrice);
    if (location) searchParams.append('locationLatitude', ''); // Facebook uses lat/lng
    if (radius) searchParams.append('radius', radius);
    
    // Add vehicle-specific filters
    searchParams.append('vehicleType', 'car');
    if (minYear) searchParams.append('minYear', minYear);
    if (maxYear) searchParams.append('maxYear', maxYear);

    return `${searchUrl}?${searchParams.toString()}`;
  }

  async scrape(searchParams = {}) {
    logger.info(`${this.name}: Starting scrape with params:`, searchParams);
    this.updateLastScrapeTime();

    const allListings = [];

    try {
      const searchUrl = this.buildSearchUrl(searchParams);
      logger.debug(`${this.name}: Scraping: ${searchUrl}`);

      const html = await this.makeRequestWithBrowser(searchUrl, {
        waitForSelector: '[data-testid="marketplace-listing-item-image"], .x1yc5aml',
        evaluate: async () => {
          // Scroll to load more listings
          const scrollDelay = 2000;
          let lastHeight = document.body.scrollHeight;
          let scrollCount = 0;
          const maxScrolls = 5;

          while (scrollCount < maxScrolls) {
            window.scrollTo(0, document.body.scrollHeight);
            await new Promise(resolve => setTimeout(resolve, scrollDelay));
            
            const newHeight = document.body.scrollHeight;
            if (newHeight === lastHeight) {
              break;
            }
            lastHeight = newHeight;
            scrollCount++;
          }
        }
      });

      const $ = cheerio.load(html);
      const listings = await this.parseListingsPage($);

      allListings.push(...listings);
      logger.info(`${this.name}: Found ${listings.length} listings`);

      // Note: Facebook Marketplace detail pages require login, so we work with available data
      // For production use, you'd need to implement proper Facebook authentication

      logger.info(`${this.name}: Completed scrape. Found ${allListings.length} total listings`);
      return allListings;

    } catch (error) {
      logger.error(`${this.name}: Scrape failed:`, error.message);
      throw error;
    }
  }

  async parseListingsPage($) {
    const listings = [];
    
    // Facebook Marketplace uses dynamic class names, so we look for common patterns
    // These selectors may no longer work:
    const listingSelectors = [
      '[data-testid="marketplace-listing-item"]',
      '[role="button"][tabindex="0"]',
      'a[href*="/marketplace/item/"]'
    ];

    for (const selector of listingSelectors) {
      $(selector).each((index, element) => {
        try {
          const $listing = $(element);
          
          // Skip if this doesn't look like a vehicle listing
          const href = $listing.attr('href');
          if (!href || !href.includes('/marketplace/item/')) {
            return;
          }

          // Extract basic information
          const title = this.extractTitle($listing);
          const price = this.extractPrice($listing);
          const location = this.extractLocation($listing);
          const imageUrl = this.extractImageUrl($listing);
          
          // Build detail URL
          const detailUrl = href.startsWith('http') ? href : `https://www.facebook.com${href}`;

          // Parse title for make, model, year
          const { make, model, year } = this.parseTitleInfo(title);

          const listing = {
            source: this.name,
            title: title,
            make: make,
            model: model,
            year: year,
            price: price,
            location: location,
            imageUrl: imageUrl,
            detailUrl: detailUrl,
            scrapedAt: new Date()
          };

          // Only add if we have essential information
          if (listing.title && listing.detailUrl) {
            listings.push(listing);
          }
        } catch (error) {
          logger.warn(`${this.name}: Failed to parse listing:`, error.message);
        }
      });

      if (listings.length > 0) {
        break; // Found listings with this selector
      }
    }

    return listings;
  }

  extractTitle($listing) {
    const titleSelectors = [
      '[data-testid="marketplace-listing-title"]',
      'span[dir="auto"]',
      'div[data-testid] span',
      'span:not([class*="x"])', // Facebook often uses utility classes starting with 'x'
    ];

    for (const selector of titleSelectors) {
      const titleElement = $listing.find(selector).first();
      const title = this.cleanText(titleElement.text());
      if (title && title.length > 10) { // Basic validation
        return title;
      }
    }

    return '';
  }

  extractPrice($listing) {
    const priceSelectors = [
      '[data-testid="marketplace-listing-price"]',
      'span:contains("$")',
      'div:contains("$")'
    ];

    for (const selector of priceSelectors) {
      const priceElement = $listing.find(selector).first();
      const priceText = this.cleanText(priceElement.text());
      if (priceText && priceText.includes('$')) {
        return this.parsePrice(priceText);
      }
    }

    return null;
  }

  extractLocation($listing) {
    const locationSelectors = [
      '[data-testid="marketplace-listing-location"]',
      'span[dir="auto"]:last-child',
      'div:last-child span'
    ];

    for (const selector of locationSelectors) {
      const locationElement = $listing.find(selector).first();
      const location = this.cleanText(locationElement.text());
      if (location && !location.includes('$') && location.length > 2) {
        return location;
      }
    }

    return '';
  }

  extractImageUrl($listing) {
    const imageSelectors = [
      '[data-testid="marketplace-listing-item-image"] img',
      'img[src*="scontent"]',
      'img[src*="fbcdn"]',
      'img'
    ];

    for (const selector of imageSelectors) {
      const imageElement = $listing.find(selector).first();
      const imageUrl = imageElement.attr('src') || imageElement.attr('data-src');
      if (imageUrl && (imageUrl.includes('scontent') || imageUrl.includes('fbcdn'))) {
        return imageUrl;
      }
    }

    return null;
  }

  async scrapeListing(url) {
    // Note: Facebook Marketplace detail pages typically require authentication
    // This is a basic implementation that may not work without proper login
    logger.warn(`${this.name}: Detail scraping for Facebook Marketplace requires authentication`);
    
    try {
      const html = await this.makeRequestWithBrowser(url, {
        waitForSelector: '[data-testid="marketplace-listing-title"]'
      });
      
      const $ = cheerio.load(html);

      const details = {
        description: this.cleanText($('[data-testid="marketplace-listing-description"]').text()),
        seller: {
          name: this.cleanText($('[data-testid="seller-name"], .seller-info').first().text()),
          location: this.cleanText($('[data-testid="seller-location"]').text())
        },
        images: []
      };

      // Extract additional images
      $('img[src*="scontent"], img[src*="fbcdn"]').each((index, element) => {
        const imgSrc = $(element).attr('src');
        if (imgSrc && !details.images.includes(imgSrc)) {
          details.images.push(imgSrc);
        }
      });

      return details;
    } catch (error) {
      logger.error(`${this.name}: Failed to scrape listing details from ${url}:`, error.message);
      return null;
    }
  }

  parseTitleInfo(title) {
    if (!title) return { make: null, model: null, year: null };

    // Facebook Marketplace titles are often less structured
    // Clean up common patterns
    const cleanTitle = title
      .replace(/\b(FOR SALE|MUST GO|OBO|FIRM|CASH ONLY|NEED GONE|ASAP)\b/gi, '')
      .replace(/[!@#$%^&*()]/g, ' ')
      .trim();
    
    const parts = cleanTitle.split(/\s+/).filter(part => part.length > 0);
    let year = null;
    let make = null;
    let model = null;

    // Look for year pattern
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (/^\d{4}$/.test(part)) {
        const yearNum = parseInt(part);
        if (yearNum >= 1900 && yearNum <= new Date().getFullYear() + 1) {
          year = yearNum;
          
          // Make is usually adjacent to year
          if (i > 0) {
            make = parts[i - 1];
          } else if (i + 1 < parts.length) {
            make = parts[i + 1];
          }
          
          // Model is often the next part after make
          const makeIndex = parts.indexOf(make);
          if (makeIndex >= 0 && makeIndex + 1 < parts.length) {
            const nextPart = parts[makeIndex + 1];
            if (nextPart !== year.toString()) {
              model = nextPart;
            }
          }
          break;
        }
      }
    }

    // Fallback: try to identify common car makes at the beginning
    const commonMakes = [
      'toyota', 'honda', 'ford', 'chevrolet', 'chevy', 'nissan', 'bmw', 'mercedes', 
      'audi', 'volkswagen', 'vw', 'mazda', 'subaru', 'hyundai', 'kia', 'lexus',
      'acura', 'infiniti', 'cadillac', 'buick', 'gmc', 'dodge', 'chrysler', 'jeep',
      'volvo', 'saab', 'mitsubishi', 'suzuki', 'isuzu'
    ];

    if (!make) {
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i].toLowerCase();
        if (commonMakes.includes(part)) {
          make = parts[i];
          
          // Model is likely the next part
          if (i + 1 < parts.length && !/^\d{4}$/.test(parts[i + 1])) {
            model = parts[i + 1];
          }
          break;
        }
      }
    }

    return { make, model, year };
  }
}

module.exports = FacebookMarketplaceScraper;