const cheerio = require('cheerio');
const BaseScraper = require('./baseScraper');
const logger = require('../utils/logger');

class AutoTraderScraper extends BaseScraper {
  constructor() {
    super('AutoTrader', {
      baseUrl: 'https://www.autotrader.ca',
      useHeadlessBrowser: true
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
      location = 'Canada',
      radius = '100',
      page = 1
    } = params;

    const baseUrl = `${this.baseUrl}/cars`;
    const searchParams = new URLSearchParams();
    
    if (make) searchParams.append('make', make);
    if (model) searchParams.append('model', model);
    if (minPrice) searchParams.append('priceMin', minPrice);
    if (maxPrice) searchParams.append('priceMax', maxPrice);
    if (minYear) searchParams.append('yearMin', minYear);
    if (maxYear) searchParams.append('yearMax', maxYear);
    
    searchParams.append('loc', location);
    searchParams.append('radius', radius);
    searchParams.append('page', page);
    searchParams.append('sort', 'relevance');

    return `${baseUrl}?${searchParams.toString()}`;
  }

  async scrape(searchParams = {}) {
    logger.info(`${this.name}: Starting scrape with params:`, searchParams);
    this.updateLastScrapeTime();
  
    const allListings = [];
    const maxPages = searchParams.maxPages || 3; // Reduced to avoid detection
  
    try {
      for (let page = 1; page <= maxPages; page++) {
        const pageParams = { ...searchParams, page };
        const searchUrl = this.buildSearchUrl(pageParams);
        
        logger.debug(`${this.name}: Scraping page ${page}: ${searchUrl}`);
        
        try {
          // Enhanced browser options with advanced stealth
          const html = await this.makeRequestWithBrowser(searchUrl, {
            waitForSelector: '.result-item, .listing-item, [data-testid="listing-card"], .search-result, .vehicle-card, article',
            timeout: 60000, // Increased timeout for Incapsula challenges
            
            // Advanced stealth configuration with enhanced human behavior
            evaluate: async () => {
              // Additional stealth overrides
              delete window.navigator.webdriver;
              
              // Override additional properties for better stealth
              Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined,
                configurable: true
              });
              
              Object.defineProperty(navigator, 'languages', {
                get: () => ['en-CA', 'en-US', 'en'],
                configurable: true
              });
              
              Object.defineProperty(navigator, 'language', {
                get: () => 'en-CA',
                configurable: true
              });
              
              // Enhanced plugin simulation
              Object.defineProperty(navigator, 'plugins', {
                get: () => {
                  const plugins = [
                    { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
                    { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
                    { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
                  ];
                  return plugins;
                },
                configurable: true
              });
              
              // Set Canadian timezone with more detail
              try {
                Intl.DateTimeFormat().resolvedOptions = () => ({
                  timeZone: 'America/Toronto',
                  locale: 'en-CA',
                  calendar: 'gregory',
                  numberingSystem: 'latn'
                });
              } catch (e) {}
              
              // Enhanced human behavior simulation
              const simulateAdvancedHumanBehavior = async () => {
                // Random mouse movements with more realistic patterns
                const mouseMovements = [
                  { x: 100, y: 200 },
                  { x: 300, y: 150 },
                  { x: 500, y: 300 },
                  { x: 800, y: 250 },
                  { x: 1200, y: 400 }
                ];
                
                for (let i = 0; i < mouseMovements.length; i++) {
                  const movement = mouseMovements[i];
                  const event = new MouseEvent('mousemove', {
                    clientX: movement.x + Math.random() * 50,
                    clientY: movement.y + Math.random() * 50,
                    bubbles: true
                  });
                  document.dispatchEvent(event);
                  await new Promise(resolve => setTimeout(resolve, Math.random() * 800 + 200));
                }
                
                // Realistic scrolling with pauses and direction changes
                const scrollPattern = [
                  { y: window.innerHeight * 0.2, delay: 1200, behavior: 'smooth' },
                  { y: window.innerHeight * 0.4, delay: 1800, behavior: 'smooth' },
                  { y: window.innerHeight * 0.6, delay: 2200, behavior: 'smooth' },
                  { y: window.innerHeight * 0.8, delay: 1600, behavior: 'smooth' },
                  { y: window.innerHeight, delay: 1400, behavior: 'smooth' },
                  { y: window.innerHeight * 0.7, delay: 2000, behavior: 'smooth' },
                  { y: window.innerHeight * 0.3, delay: 1800, behavior: 'smooth' },
                  { y: 0, delay: 2500, behavior: 'smooth' }
                ];
                
                for (const step of scrollPattern) {
                  window.scrollTo({
                    top: step.y,
                    behavior: step.behavior
                  });
                  await new Promise(resolve => setTimeout(resolve, step.delay + Math.random() * 1000));
                  
                  // Occasionally pause to simulate reading
                  if (Math.random() > 0.7) {
                    await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));
                  }
                }
                
                // Simulate clicking on random elements (but not actually clicking)
                const clickableElements = document.querySelectorAll('a, button, [role="button"]');
                if (clickableElements.length > 0) {
                  const randomElement = clickableElements[Math.floor(Math.random() * clickableElements.length)];
                  const rect = randomElement.getBoundingClientRect();
                  const clickEvent = new MouseEvent('mouseenter', {
                    clientX: rect.left + rect.width / 2,
                    clientY: rect.top + rect.height / 2,
                    bubbles: true
                  });
                  randomElement.dispatchEvent(clickEvent);
                  await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
                }
              };
              
              await simulateAdvancedHumanBehavior();
              
              // Wait for dynamic content with random variation
              await new Promise(resolve => setTimeout(resolve, 4000 + Math.random() * 3000));
            },
            
            // Enhanced browser options
            extraHTTPHeaders: {
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.9',
              'Accept-Language': 'en-CA,en-US;q=0.9,en;q=0.8',
              'Accept-Encoding': 'gzip, deflate, br',
              'Cache-Control': 'no-cache',
              'Pragma': 'no-cache',
              'Sec-Fetch-Dest': 'document',
              'Sec-Fetch-Mode': 'navigate',
              'Sec-Fetch-Site': 'none',
              'Sec-Fetch-User': '?1',
              'Upgrade-Insecure-Requests': '1',
              'DNT': '1',
              'Connection': 'keep-alive'
            }
          });
          
          const $ = cheerio.load(html);
          
          // Check if we got blocked by Incapsula
          if (html.includes('Incapsula') || html.includes('_Incapsula_Resource') || $('iframe[id="main-iframe"]').length > 0) {
            logger.warn(`${this.name}: Detected Incapsula protection on page ${page}`);
            // Wait longer and retry once
            await this.randomDelay(10000, 15000);
            continue;
          }
          
          // Enhanced selector detection
          const listings = await this.parseListingsPageEnhanced($);
          
          if (listings.length === 0) {
            logger.warn(`${this.name}: No listings found on page ${page}, stopping`);
            break;
          }
          
          allListings.push(...listings);
          logger.info(`${this.name}: Found ${listings.length} listings on page ${page}`);
          
          // Much longer delay between pages to avoid detection
          await this.randomDelay(8000, 12000);
        } catch (pageError) {
          logger.error(`${this.name}: Failed to scrape page ${page}:`, pageError.message);
          if (page === 1) {
            throw pageError;
          }
        }
      }
  
      logger.info(`${this.name}: Completed scrape. Found ${allListings.length} total listings`);
      return allListings;
  
    } catch (error) {
      logger.error(`${this.name}: Scrape failed:`, error.message);
      throw error;
    }
  }
  
  // Add this new enhanced parsing method
  async parseListingsPageEnhanced($) {
    const listings = [];
    
    // More comprehensive selector list based on modern AutoTrader structure
    const listingSelectors = [
      '[data-testid="listing-card"]',
      '.result-item',
      '.listing-item', 
      '.search-result',
      '.vehicle-card',
      '.listing-container',
      '.car-listing',
      '[class*="listing"]',
      '[class*="result"]',
      '[class*="vehicle"]',
      'article',
      '[role="article"]'
    ];
    
    let foundListings = false;
    
    for (const selector of listingSelectors) {
      const elements = $(selector);
      if (elements.length > 0) {
        foundListings = true;
        logger.debug(`${this.name}: Using selector: ${selector}, found ${elements.length} elements`);
        
        elements.each((index, element) => {
          try {
            const $listing = $(element);
            
            // More flexible text extraction
            const titleSelectors = ['.title', '.listing-title', '[data-testid="listing-title"]', 'h3', 'h4', 'h2', '[class*="title"]', '[class*="name"]'];
            const priceSelectors = ['.price', '.listing-price', '[data-testid="listing-price"]', '.price-amount', '[class*="price"]', '[class*="cost"]'];
            const locationSelectors = ['.location', '.dealer-location', '[data-testid="location"]', '[class*="location"]', '[class*="dealer"]'];
            const mileageSelectors = ['.mileage', '.odometer', '[data-testid="mileage"]', '[class*="mileage"]', '[class*="km"]'];
            
            const title = this.extractTextBySelectors($listing, titleSelectors);
            const priceText = this.extractTextBySelectors($listing, priceSelectors);
            const price = this.parsePrice(priceText);
            const mileageText = this.extractTextBySelectors($listing, mileageSelectors);
            const mileage = this.parseMileage(mileageText);
            const location = this.extractTextBySelectors($listing, locationSelectors);
            
            const imageElement = $listing.find('img').first();
            const imageUrl = imageElement.attr('src') || imageElement.attr('data-src') || imageElement.attr('data-lazy') || null;
            
            const detailLink = $listing.find('a').first();
            const detailUrl = detailLink.length ? 
              (detailLink.attr('href').startsWith('http') ? 
                detailLink.attr('href') : 
                `${this.baseUrl}${detailLink.attr('href')}`) : null;
            
            const { make, model, year } = this.parseTitleInfo(title);
            
            const listing = {
              source: this.name,
              title: title,
              make: make,
              model: model,
              year: year,
              price: price,
              mileage: mileage,
              location: location,
              imageUrl: imageUrl,
              detailUrl: detailUrl,
              scrapedAt: new Date()
            };
            
            if (listing.detailUrl || (listing.title && listing.price)) {
              listings.push(listing);
              logger.debug(`${this.name}: Found listing: ${listing.title} - ${listing.price}`);
            }
          } catch (error) {
            logger.warn(`${this.name}: Failed to parse listing:`, error.message);
          }
        });
        
        break;
      }
    }
    
    if (!foundListings) {
      logger.warn(`${this.name}: No listings found with any selector`);
    }
    
    return listings;
  }
  
  // Add helper method for flexible text extraction
  extractTextBySelectors($element, selectors) {
    for (const selector of selectors) {
      const text = this.cleanText($element.find(selector).first().text());
      if (text && text.length > 0) {
        return text;
      }
    }
    return '';
  }
  
  // Add random delay method
  async randomDelay(min, max) {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  async scrapeListing(url) {
    try {
      logger.debug(`${this.name}: Scraping listing details: ${url}`);
      
      const html = await this.makeRequest(url);
      const $ = cheerio.load(html);

      const details = {
        vin: this.cleanText($('.vin, [data-test="vin"]').first().text()).replace('VIN:', '').trim(),
        transmission: this.cleanText($('.transmission, [data-test="transmission"]').first().text()),
        fuelType: this.cleanText($('.fuel-type, [data-test="fuel-type"]').first().text()),
        bodyType: this.cleanText($('.body-type, [data-test="body-type"]').first().text()),
        drivetrain: this.cleanText($('.drivetrain, [data-test="drivetrain"]').first().text()),
        exteriorColor: this.cleanText($('.exterior-color, [data-test="exterior-color"]').first().text()),
        interiorColor: this.cleanText($('.interior-color, [data-test="interior-color"]').first().text()),
        engine: this.cleanText($('.engine, [data-test="engine"]').first().text()),
        description: this.cleanText($('.description, .vehicle-description, [data-test="description"]').first().text()),
        features: [],
        images: []
      };

      $('.features-list li, .feature-item').each((index, element) => {
        const feature = this.cleanText($(element).text());
        if (feature) {
          details.features.push(feature);
        }
      });

      $('.image-gallery img, .vehicle-images img').each((index, element) => {
        const imgSrc = $(element).attr('src') || $(element).attr('data-src');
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
    if (!title) return { make: '', model: '', year: null };
    
    const yearMatch = title.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? parseInt(yearMatch[0]) : null;
    
    const words = title.toLowerCase().split(/\s+/);
    let make = '';
    let model = '';
    
    const commonMakes = ['toyota', 'honda', 'ford', 'chevrolet', 'nissan', 'bmw', 'mercedes', 'audi', 'volkswagen', 'hyundai', 'kia', 'mazda', 'subaru', 'lexus', 'acura', 'infiniti', 'cadillac', 'buick', 'gmc', 'jeep', 'ram', 'dodge', 'chrysler', 'lincoln', 'volvo', 'jaguar', 'land rover', 'porsche', 'mini', 'mitsubishi', 'suzuki', 'fiat', 'alfa romeo', 'maserati', 'bentley', 'rolls royce', 'ferrari', 'lamborghini', 'mclaren', 'aston martin', 'tesla'];
    
    for (let i = 0; i < words.length; i++) {
      if (commonMakes.includes(words[i])) {
        make = words[i];
        if (i + 1 < words.length && !yearMatch?.includes(words[i + 1])) {
          model = words[i + 1];
        }
        break;
      }
    }
    
    return {
      make: make.charAt(0).toUpperCase() + make.slice(1),
      model: model.charAt(0).toUpperCase() + model.slice(1),
      year: year
    };
  }
}

module.exports = AutoTraderScraper;