const cheerio = require('cheerio');
const BaseScraper = require('./baseScraper');
const logger = require('../utils/logger');

class KijijiScraper extends BaseScraper {
  constructor() {
    super('Kijiji', {
      baseUrl: 'https://www.kijiji.ca',
      useHeadlessBrowser: true, // Kijiji has more anti-bot measures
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
      location = 'canada',
      radius = '100',
      page = 1
    } = params;

    // Kijiji uses different URL structure
    let searchUrl = `${this.baseUrl}/b-cars-vehicles/`;
    
    // Add location
    searchUrl += `${location}/`;
    
    // Add category
    searchUrl += 'c174';
    
    // Add search parameters
    const searchParams = new URLSearchParams();
    
    if (make || model) {
      searchParams.append('q', `${make} ${model}`.trim());
    }
    
    if (minPrice) searchParams.append('priceMin', minPrice);
    if (maxPrice) searchParams.append('priceMax', maxPrice);
    if (minYear) searchParams.append('yearMin', minYear);
    if (maxYear) searchParams.append('yearMax', maxYear);
    if (radius) searchParams.append('radius', radius);
    if (page > 1) searchParams.append('page', page);

    return searchParams.toString() ? 
      `${searchUrl}?${searchParams.toString()}` : 
      searchUrl;
  }

  async scrape(searchParams = {}) {
    logger.info(`${this.name}: Starting scrape with params:`, searchParams);
    this.updateLastScrapeTime();

    const allListings = [];
    let currentPage = 1;
    const maxPages = searchParams.maxPages || 5;

    try {
      while (currentPage <= maxPages) {
        const searchUrl = this.buildSearchUrl({ ...searchParams, page: currentPage });
        logger.debug(`${this.name}: Scraping page ${currentPage}: ${searchUrl}`);

        const html = await this.makeRequestWithBrowser(searchUrl, {
          waitForSelector: '.search-item, .regular-ad',
          evaluate: () => {
            // Scroll to load more content if needed
            window.scrollTo(0, document.body.scrollHeight);
          }
        });
        
        const $ = cheerio.load(html);
        const listings = await this.parseListingsPage($);
        
        if (listings.length === 0) {
          logger.info(`${this.name}: No more listings found on page ${currentPage}`);
          break;
        }

        allListings.push(...listings);
        logger.info(`${this.name}: Found ${listings.length} listings on page ${currentPage}`);
        
        currentPage++;

        // Add delay between pages
        if (currentPage <= maxPages) {
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
      }

      // Scrape detailed information for each listing
      const detailedListings = [];
      for (const listing of allListings) {
        try {
          if (listing.detailUrl) {
            const detailedListing = await this.scrapeListing(listing.detailUrl);
            if (detailedListing) {
              detailedListings.push({
                ...listing,
                ...detailedListing
              });
            }
          }
          
          // Add delay between detail requests
          await new Promise(resolve => setTimeout(resolve, 1500));
        } catch (error) {
          logger.warn(`${this.name}: Failed to get details for listing:`, error.message);
          detailedListings.push(listing);
        }
      }

      logger.info(`${this.name}: Completed scrape. Found ${detailedListings.length} total listings`);
      return detailedListings;

    } catch (error) {
      logger.error(`${this.name}: Scrape failed:`, error.message);
      throw error;
    }
  }

  async parseListingsPage($) {
    const listings = [];
    
    $('.search-item, .regular-ad, [data-testid="listing-card"]').each((index, element) => {
      try {
        const $listing = $(element);
        
        // Extract basic information
        const titleElement = $listing.find('.title, [data-testid="listing-title"] a, .info-container a').first();
        const title = this.cleanText(titleElement.text());
        
        const priceElement = $listing.find('.price, [data-testid="listing-price"]').first();
        const price = this.parsePrice(priceElement.text());
        
        const locationElement = $listing.find('.location, [data-testid="listing-location"]').first();
        const location = this.cleanText(locationElement.text());
        
        // Extract detail URL
        const detailUrl = titleElement.attr('href');
        const fullDetailUrl = detailUrl ? 
          (detailUrl.startsWith('http') ? detailUrl : `${this.baseUrl}${detailUrl}`) : null;

        // Extract image
        const imageElement = $listing.find('img, [data-testid="listing-image"]').first();
        const imageUrl = imageElement.attr('src') || imageElement.attr('data-src');

        // Extract distance/posted date
        const distanceElement = $listing.find('.distance, [data-testid="listing-distance"]').first();
        const distance = this.cleanText(distanceElement.text());
        
        const dateElement = $listing.find('.date-posted, [data-testid="listing-date"]').first();
        const postedDate = this.cleanText(dateElement.text());

        // Parse title for make, model, year
        const { make, model, year } = this.parseTitleInfo(title);

        // Extract mileage from description if available
        const descriptionElement = $listing.find('.description, [data-testid="listing-description"]').first();
        const description = this.cleanText(descriptionElement.text());
        const mileage = this.extractMileageFromText(description);

        const listing = {
          source: this.name,
          title: title,
          make: make,
          model: model,
          year: year,
          price: price,
          mileage: mileage,
          location: location,
          distance: distance,
          postedDate: postedDate,
          imageUrl: imageUrl,
          detailUrl: fullDetailUrl,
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

    return listings;
  }

  async scrapeListing(url) {
    try {
      logger.debug(`${this.name}: Scraping listing details: ${url}`);
      
      const html = await this.makeRequestWithBrowser(url, {
        // Updated selectors with fallbacks - remove the warning-causing ones
        waitForSelector: '.vip-details, .ad-attributes, .vehicle-info, .listing-details, .adview-details'
      });
      
      const $ = cheerio.load(html);

      // Extract detailed information with more robust selectors
      const details = {
        vin: this.extractAttributeValue($, 'VIN', 'Stock #', 'Stock Number'),
        transmission: this.extractAttributeValue($, 'Transmission', 'Trans'),
        fuelType: this.extractAttributeValue($, 'Fuel Type', 'Fuel'),
        bodyType: this.extractAttributeValue($, 'Body Type', 'Body Style'),
        drivetrain: this.extractAttributeValue($, 'Drivetrain', 'Drive'),
        exteriorColor: this.extractAttributeValue($, 'Exterior colour', 'Exterior Color', 'Color'),
        interiorColor: this.extractAttributeValue($, 'Interior colour', 'Interior Color'),
        engine: this.extractAttributeValue($, 'Engine', 'Motor'),
        cylinders: this.extractAttributeValue($, 'Cylinders', 'Cyl'),
        doors: this.extractAttributeValue($, 'Doors'),
        passengers: this.extractAttributeValue($, 'Passengers', 'Seating'),
        description: this.cleanText($('.descriptionContainer, .vip-description, [data-testid="listing-description-text"], .ad-description').first().text()),
        features: [],
        images: []
      };

      // Extract mileage if not found in listing page
      if (!details.mileage) {
        details.mileage = this.parseMileage(this.extractAttributeValue($, 'Kilometers', 'Mileage', 'Odometer', 'KM'));
      }

      // Extract additional images with better selectors
      $('.heroImageContainer img, .image-gallery img, [data-testid="listing-image"], .ad-images img, .vip-gallery img').each((index, element) => {
        const imgSrc = $(element).attr('src') || $(element).attr('data-src');
        if (imgSrc && !details.images.includes(imgSrc)) {
          details.images.push(imgSrc);
        }
      });

      // Extract seller information with updated selectors
      details.seller = {
        name: this.cleanText($('.seller-name, [data-testid="seller-name"], .vip-seller-name, .dealer-name').first().text()),
        type: this.cleanText($('.seller-type, [data-testid="seller-type"], .vip-seller-type').first().text()),
        location: this.cleanText($('.seller-location, [data-testid="seller-location"], .vip-location').first().text())
      };

      // Extract phone number if available
      const phoneElement = $('.phone-number, [data-testid="phone-number"], .vip-phone').first();
      if (phoneElement.length) {
        details.seller.phone = this.cleanText(phoneElement.text());
      }

      return details;
    } catch (error) {
      logger.error(`${this.name}: Failed to scrape listing details from ${url}:`, error.message);
      return null;
    }
  }

  extractAttributeValue($, ...attributeNames) {
    for (const attributeName of attributeNames) {
      // Updated selectors with modern Kijiji structure
      const selectors = [
        // Modern Kijiji selectors
        `[data-testid*="${attributeName.toLowerCase().replace(/\s+/g, '-')}"]`,
        `.ad-attribute:contains("${attributeName}") .ad-attribute-value`,
        `.vehicle-info:contains("${attributeName}") + .vehicle-info-value`,
        `.listing-attribute:contains("${attributeName}") .attribute-value`,
        `.vip-details:contains("${attributeName}") .detail-value`,
        // Legacy selectors (kept for backward compatibility)
        `.vehicleAttributeValue:contains("${attributeName}") + .vehicleAttributeValue`,
        `.adAttribute:contains("${attributeName}") .adAttributeValue`,
        `.attribute:contains("${attributeName}") .value`,
        // Generic fallbacks
        `td:contains("${attributeName}") + td`,
        `dt:contains("${attributeName}") + dd`
      ];

      for (const selector of selectors) {
        try {
          const element = $(selector).first();
          if (element.length) {
            const value = this.cleanText(element.text());
            if (value) {
              return value;
            }
          }
        } catch (selectorError) {
          // Continue to next selector if this one fails
          continue;
        }
      }

      // Try finding in table format with more robust search
      let foundValue = null;
      $('tr, .row, .detail-row').each((index, row) => {
        if (foundValue) return false; // Break if found
        
        const $row = $(row);
        const allText = $row.text().toLowerCase();
        
        if (allText.includes(attributeName.toLowerCase())) {
          // Try to find the value part
          const cells = $row.find('td, .col, .detail-col, .value');
          if (cells.length >= 2) {
            const valueCell = cells.last();
            const value = this.cleanText(valueCell.text());
            if (value && !value.toLowerCase().includes(attributeName.toLowerCase())) {
              foundValue = value;
              return false; // Break
            }
          }
        }
      });
      
      if (foundValue) {
        return foundValue;
      }
    }

    return null;
  }

  extractMileageFromText(text) {
    if (!text) return null;
    
    const mileagePatterns = [
      /(\d+(?:,\d{3})*)\s*km/i,
      /(\d+(?:,\d{3})*)\s*kilometers/i,
      /(\d+(?:,\d{3})*)\s*miles/i
    ];

    for (const pattern of mileagePatterns) {
      const match = text.match(pattern);
      if (match) {
        return this.parseMileage(match[1]);
      }
    }

    return null;
  }

  parseTitleInfo(title) {
    if (!title) return { make: null, model: null, year: null };

    // Clean up common Kijiji patterns
    const cleanTitle = title.replace(/\b(FOR SALE|REDUCED|OBO|FIRM|CERTIFIED|SAFETIED)\b/gi, '').trim();
    
    // Common patterns for Kijiji titles
    const parts = cleanTitle.split(' ').filter(part => part.length > 0);
    let year = null;
    let make = null;
    let model = null;

    // Try to find year (4-digit number)
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (/^\d{4}$/.test(part)) {
        const yearNum = parseInt(part);
        if (yearNum >= 1900 && yearNum <= new Date().getFullYear() + 1) {
          year = yearNum;
          
          // Make is usually the next part
          if (i + 1 < parts.length) {
            make = parts[i + 1];
          }
          
          // Model might be the part after make
          if (i + 2 < parts.length) {
            model = parts[i + 2];
          }
          break;
        }
      }
    }

    // Alternative: Make and model first, then year
    if (!year && parts.length >= 3) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const part = parts[i];
        if (/^\d{4}$/.test(part)) {
          const yearNum = parseInt(part);
          if (yearNum >= 1900 && yearNum <= new Date().getFullYear() + 1) {
            year = yearNum;
            if (i >= 2) {
              make = parts[0];
              model = parts[1];
            }
            break;
          }
        }
      }
    }

    return { make, model, year };
  }
}

module.exports = KijijiScraper;