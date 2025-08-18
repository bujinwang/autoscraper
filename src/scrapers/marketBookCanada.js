const cheerio = require('cheerio');
const BaseScraper = require('./baseScraper');
const logger = require('../utils/logger');

class MarketBookCanadaScraper extends BaseScraper {
  constructor() {
    super('MarketBookCanada', {
      baseUrl: 'https://www.marketbook.ca',
      useHeadlessBrowser: true, // MarketBook might require a browser
    });
  }

  /**
   * Builds the search URL for MarketBook.ca based on provided parameters.
   * @param {object} params - Search parameters (e.g., keywords, category, location).
   * @returns {string} The constructed search URL.
   */
  buildSearchUrl(params = {}) {
    let url = `${this.baseUrl}/listings/farm-equipment/for-sale/`;
    const queryParts = [];

    if (params.keywords) {
      queryParts.push(`keywords=${encodeURIComponent(params.keywords)}`);
    }
    if (params.category) {
      // MarketBook categories are often part of the URL path or specific filters
      // This will need to be refined based on actual MarketBook URL structures
      url += `${encodeURIComponent(params.category.toLowerCase().replace(/\s/g, '-'))}/`;
    }
    if (params.location) {
      // MarketBook uses specific location IDs or structured paths
      // This is a placeholder and needs actual mapping
      queryParts.push(`location=${encodeURIComponent(params.location)}`);
    }
    if (params.page) {
      queryParts.push(`page=${params.page}`);
    }

    if (queryParts.length > 0) {
      url += `?${queryParts.join('&')}`;
    }
    logger.debug(`MarketBookCanada: Built search URL: ${url}`);
    return url;
  }

  /**
   * Scrapes listings from a MarketBook.ca search results page.
   * @param {object} searchParams - Parameters for the search.
   * @returns {Array<object>} An array of scraped listing summaries.
   */
  async scrape(searchParams = {}) {
    const searchUrl = this.buildSearchUrl(searchParams);
    logger.info(`MarketBookCanada: Scraping search results from: ${searchUrl}`);

    let html;
    try {
      html = await this.makeRequestWithBrowser(searchUrl, {
        waitForSelector: '.listing-item, .no-results-found', // Wait for listings or no results message
        // Add any specific anti-detection measures for MarketBook if needed
      });
    } catch (error) {
      logger.error(`MarketBookCanada: Failed to fetch search results from ${searchUrl}: ${error.message}`);
      return [];
    }

    const $ = cheerio.load(html);
    const listings = await this.parseListingsPage($);

    logger.info(`MarketBookCanada: Found ${listings.length} listings on ${searchUrl}`);
    return listings;
  }

  /**
   * Parses the HTML of a MarketBook.ca listings page to extract listing summaries.
   * @param {object} $ - Cheerio object of the page HTML.
   * @returns {Array<object>} An array of parsed listing summaries.
   */
  async parseListingsPage($) {
    const listings = [];
    $('.listing-item').each((i, el) => {
      const $listing = $(el);
      const title = $listing.find('.listing-title a').text().trim();
      const url = this.baseUrl + $listing.find('.listing-title a').attr('href');
      const price = $listing.find('.price').text().trim();
      const location = $listing.find('.listing-location').text().trim();
      const imageUrl = $listing.find('.listing-image img').attr('src');

      if (title && url) {
        listings.push({
          title,
          url,
          price: this.parsePrice(price),
          location,
          imageUrl,
          source: this.name,
          // Additional fields can be extracted here if available on the listing summary
        });
      }
    });
    return listings;
  }

  /**
   * Scrapes a single listing page on MarketBook.ca for detailed information.
   * @param {string} url - The URL of the individual listing page.
   * @returns {object} An object containing detailed listing information.
   */
  async scrapeListing(url) {
    logger.info(`MarketBookCanada: Scraping detailed listing from: ${url}`);
    let html;
    try {
      html = await this.makeRequestWithBrowser(url, {
        waitForSelector: '.listing-details-content', // Wait for the main content area
      });
    } catch (error) {
      logger.error(`MarketBookCanada: Failed to fetch detailed listing from ${url}: ${error.message}`);
      return null;
    }

    const $ = cheerio.load(html);
    const details = {};

    details.title = $('.listing-details-title').text().trim();
    details.price = this.parsePrice($('.listing-details-price').text().trim());
    details.location = $('.listing-details-location').text().trim();
    details.description = $('.listing-description').text().trim();
    details.sourceUrl = url;
    details.sourceName = this.name;

    // Extract specific attributes like year, mileage, make, model
    $('.listing-attributes .attribute-row').each((i, el) => {
      const label = $(el).find('.attribute-label').text().trim();
      const value = $(el).find('.attribute-value').text().trim();
      if (label && value) {
        switch (label.toLowerCase()) {
          case 'year':
            details.year = this.parseYear(value);
            break;
          case 'hours': // For heavy equipment, hours are common instead of mileage
          case 'mileage':
            details.mileage = this.parseMileage(value);
            break;
          case 'make':
            details.make = value;
            break;
          case 'model':
            details.model = value;
            break;
          // Add more cases for other relevant attributes
        }
      }
    });

    // Extract images
    details.images = [];
    $('.gallery-thumbnail img').each((i, el) => {
      const src = $(el).attr('src');
      if (src) {
        details.images.push(src);
      }
    });

    // Extract seller information
    details.seller = {};
    const $sellerInfo = $('.seller-info');
    details.seller.name = $sellerInfo.find('.seller-name').text().trim();
    details.seller.phone = $sellerInfo.find('.seller-phone').text().trim();
    details.seller.address = $sellerInfo.find('.seller-address').text().trim();

    logger.debug(`MarketBookCanada: Scraped details for ${details.title}`);
    return details;
  }

  // Helper methods (can be inherited from BaseScraper or overridden)
  parsePrice(priceString) {
    return super.parsePrice(priceString);
  }

  parseYear(yearString) {
    return super.parseYear(yearString);
  }

  parseMileage(mileageString) {
    // MarketBook might use "hours" for heavy equipment
    if (mileageString.toLowerCase().includes('hours')) {
      const match = mileageString.match(/(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*hours/i);
      if (match) {
        return parseInt(match[1].replace(/,/g, ''), 10);
      }
    }
    return super.parseMileage(mileageString);
  }
}

module.exports = MarketBookCanadaScraper;