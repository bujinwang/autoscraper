const _ = require('lodash');
const PQueue = require('p-queue').default;
const logger = require('./utils/logger');
const performanceOptimizer = require('./utils/performanceOptimizer');

// Import scrapers
const AutoTraderScraper = require('./scrapers/autotrader');
const KijijiScraper = require('./scrapers/kijiji');
const FacebookMarketplaceScraper = require('./scrapers/facebookMarketplace');

class CarAggregator {
  constructor() {
    this.scrapers = {
      autotrader: new AutoTraderScraper(),
      kijiji: new KijijiScraper(),
      facebook: new FacebookMarketplaceScraper()
    };

    // Enhanced queue with better concurrency management
    this.queue = new PQueue({ 
      concurrency: parseInt(process.env.MAX_CONCURRENT_SCRAPERS) || 3,
      timeout: 300000, // 5 minutes timeout
      throwOnTimeout: false
    });

    // Page-level parallel processing queue
    this.pageQueue = new PQueue({
      concurrency: parseInt(process.env.MAX_CONCURRENT_PAGES) || 5,
      timeout: 120000, // 2 minutes timeout per page
      throwOnTimeout: false
    });

    // Request-level parallel processing queue
    this.requestQueue = new PQueue({
      concurrency: parseInt(process.env.MAX_CONCURRENT_REQUESTS) || 10,
      timeout: 60000, // 1 minute timeout per request
      throwOnTimeout: false
    });

    this.aggregatedData = [];
    this.duplicateDetectionFields = ['title', 'make', 'model', 'year', 'price'];
    this.stats = {
      totalListings: 0,
      uniqueListings: 0,
      duplicatesRemoved: 0,
      scraperStats: {},
      lastAggregationTime: null,
      parallelStats: {
        totalScrapers: 0,
        totalPages: 0,
        totalRequests: 0,
        averageConcurrency: 0,
        peakConcurrency: 0
      }
    };
  }

  async initialize() {
    logger.info('Initializing car aggregator...');
    
    // Initialize all scrapers in parallel
    const initPromises = Object.values(this.scrapers).map(scraper => 
      scraper.initialize().catch(error => {
        logger.error(`Failed to initialize ${scraper.name}:`, error);
      })
    );

    await Promise.all(initPromises);
    logger.info('Car aggregator initialized successfully');
  }

  async scrapeAll(searchParams = {}) {
    logger.info('Starting parallel aggregation process with params:', searchParams);
    this.stats.lastAggregationTime = new Date();
    const startTime = Date.now();

    try {
      // Enhanced parallel scraping with intelligent concurrency
      const results = await this.scrapeAllParallel(searchParams);
      
      // Combine results from all scrapers
      let allListings = [];
      Object.entries(results).forEach(([name, listings]) => {
        allListings = allListings.concat(listings);
        
        this.stats.scraperStats[name] = {
          listingsFound: listings.length,
          lastScrape: new Date(),
          ...(this.scrapers[name].getStats ? this.scrapers[name].getStats() : {})
        };
      });

      this.stats.totalListings = allListings.length;
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      logger.info(`Collected ${allListings.length} listings from all sources in ${(duration/1000).toFixed(2)}s`);

      // Process and deduplicate listings
      const processedListings = this.processListings(allListings);
      this.aggregatedData = processedListings;
      
      this.stats.uniqueListings = processedListings.length;
      this.stats.duplicatesRemoved = this.stats.totalListings - this.stats.uniqueListings;

      logger.info(`Aggregation complete: ${processedListings.length} unique listings (${this.stats.duplicatesRemoved} duplicates removed)`);
      
      return processedListings;
    } catch (error) {
      logger.error('Aggregation process failed:', error);
      throw error;
    }
  }

  async scrapeAllParallel(searchParams = {}) {
    const maxPages = searchParams.maxPages || 3;
    const results = {};

    // Create parallel scraping tasks for each scraper
    const scraperTasks = Object.entries(this.scrapers).map(async ([name, scraper]) => {
      try {
        logger.info(`Starting parallel scrape for ${name}`);
        const listings = await this.scrapeScraperParallel(scraper, searchParams, maxPages);
        results[name] = listings;
        logger.info(`${name} parallel scrape completed: ${listings.length} listings`);
        return { name, listings };
      } catch (error) {
        logger.error(`${name} parallel scraping failed:`, error.message);
        results[name] = [];
        return { name, listings: [] };
      }
    });

    // Execute all scrapers in parallel
    await Promise.all(scraperTasks);
    return results;
  }

  async scrapeScraperParallel(scraper, searchParams, maxPages) {
    const allListings = [];
    const pageTasks = [];

    // Create parallel page scraping tasks
    for (let page = 1; page <= maxPages; page++) {
      const pageParams = { ...searchParams, page };
      
      const pageTask = this.pageQueue.add(async () => {
        try {
          logger.debug(`${scraper.name}: Scraping page ${page} in parallel`);
          const pageListings = await this.scrapePageWithRetry(scraper, pageParams);
          return { page, listings: pageListings };
        } catch (error) {
          logger.error(`${scraper.name}: Failed to scrape page ${page}:`, error.message);
          return { page, listings: [] };
        }
      });

      pageTasks.push(pageTask);
    }

    // Execute all pages in parallel with controlled concurrency
    const pageResults = await Promise.all(pageTasks);
    
    // Combine results from all pages
    pageResults.forEach(({ listings }) => {
      allListings.push(...listings);
    });

    return allListings;
  }

  async scrapePageWithRetry(scraper, pageParams, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Use performance optimizer for request optimization
        const optimizedParams = performanceOptimizer.optimizeRequestStrategy([pageParams])[0];
        
        const listings = await scraper.scrape(optimizedParams);
        
        // Record success in analytics
        if (listings && listings.length > 0) {
          logger.info(`${scraper.name}: Found ${listings.length} listings on page ${pageParams.page}`);
        }
        
        return listings || [];
      } catch (error) {
        logger.warn(`${scraper.name}: Attempt ${attempt} failed for page ${pageParams.page}:`, error.message);
        
        if (attempt === maxRetries) {
          throw error;
        }
        
        // Exponential backoff
        const delay = Math.pow(2, attempt) * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  async scrapeWithErrorHandling(scraper, searchParams) {
    try {
      logger.info(`Starting scrape for ${scraper.name}`);
      const listings = await scraper.scrape(searchParams);
      logger.info(`${scraper.name} completed: ${listings.length} listings`);
      return listings;
    } catch (error) {
      logger.error(`${scraper.name} scraping failed:`, error.message);
      return [];
    }
  }

  // Enhanced parallel processing for large datasets
  async processListingsParallel(listings) {
    logger.info('Processing and deduplicating listings in parallel...');
    
    const batchSize = 100;
    const batches = [];
    
    // Split listings into batches for parallel processing
    for (let i = 0; i < listings.length; i += batchSize) {
      batches.push(listings.slice(i, i + batchSize));
    }
    
    // Process batches in parallel
    const batchTasks = batches.map(batch => 
      this.requestQueue.add(() => this.processBatch(batch))
    );
    
    const batchResults = await Promise.all(batchTasks);
    
    // Combine batch results
    const processedListings = batchResults.flat();
    
    // Final deduplication and sorting
    const uniqueListings = this.removeDuplicates(processedListings);
    const sortedListings = this.sortListings(uniqueListings);
    
    return sortedListings;
  }

  async processBatch(batch) {
    // Normalize listings in batch
    const normalizedBatch = batch.map(listing => this.normalizeListing(listing));
    
    // Filter valid listings
    const validBatch = normalizedBatch.filter(listing => this.isValidListing(listing));
    
    // Enrich listings
    const enrichedBatch = validBatch.map(listing => this.enrichListing(listing));
    
    return enrichedBatch;
  }

  processListings(listings) {
    logger.info('Processing and deduplicating listings...');

    // Use parallel processing for large datasets
    if (listings.length > 100) {
      return this.processListingsParallel(listings);
    }

    // Step 1: Normalize listing data
    const normalizedListings = listings.map(listing => this.normalizeListing(listing));

    // Step 2: Remove invalid listings
    const validListings = normalizedListings.filter(listing => this.isValidListing(listing));
    
    logger.info(`${validListings.length}/${listings.length} listings passed validation`);

    // Step 3: Remove duplicates
    const uniqueListings = this.removeDuplicates(validListings);
    
    logger.info(`Removed ${validListings.length - uniqueListings.length} duplicate listings`);

    // Step 4: Enrich data
    const enrichedListings = uniqueListings.map(listing => this.enrichListing(listing));

    // Step 5: Sort listings
    const sortedListings = this.sortListings(enrichedListings);

    return sortedListings;
  }

  normalizeListing(listing) {
    const normalized = { ...listing };

    // Normalize text fields
    if (normalized.title) normalized.title = this.normalizeText(normalized.title);
    if (normalized.make) normalized.make = this.normalizeText(normalized.make);
    if (normalized.model) normalized.model = this.normalizeText(normalized.model);
    if (normalized.location) normalized.location = this.normalizeText(normalized.location);

    // Normalize price
    if (normalized.price && typeof normalized.price === 'string') {
      normalized.price = this.parsePrice(normalized.price);
    }

    // Normalize year
    if (normalized.year && typeof normalized.year === 'string') {
      normalized.year = parseInt(normalized.year);
    }

    // Normalize mileage
    if (normalized.mileage && typeof normalized.mileage === 'string') {
      normalized.mileage = this.parseMileage(normalized.mileage);
    }

    // Add computed fields
    normalized.priceCategory = this.categorizePriceRange(normalized.price);
    normalized.ageCategory = this.categorizeVehicleAge(normalized.year);
    normalized.uniqueId = this.createDuplicateSignature(normalized);

    return normalized;
  }

  normalizeText(text) {
    if (!text) return '';
    return text.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  parsePrice(priceString) {
    if (!priceString) return null;
    const cleanPrice = priceString.toString().replace(/[$,\s]/g, '');
    const price = parseFloat(cleanPrice);
    return isNaN(price) ? null : price;
  }

  parseMileage(mileageString) {
    if (!mileageString) return null;
    const cleanMileage = mileageString.toString().replace(/[,\s]/g, '');
    const mileage = parseFloat(cleanMileage);
    return isNaN(mileage) ? null : mileage;
  }

  isValidListing(listing) {
    // Basic validation rules
    const hasTitle = listing.title && listing.title.length > 5;
    const hasPrice = listing.price && listing.price > 0 && listing.price < 1000000;
    const hasYear = !listing.year || (listing.year >= 1900 && listing.year <= new Date().getFullYear() + 1);
    const hasSource = listing.source;

    return hasTitle && hasPrice && hasYear && hasSource;
  }

  removeDuplicates(listings) {
    const duplicateGroups = new Map();

    // Group potential duplicates
    listings.forEach(listing => {
      const signature = this.createDuplicateSignature(listing);
      if (!duplicateGroups.has(signature)) {
        duplicateGroups.set(signature, []);
      }
      duplicateGroups.get(signature).push(listing);
    });

    // Select best listing from each group
    const uniqueListings = [];
    for (const [signature, group] of duplicateGroups) {
      if (group.length === 1) {
        uniqueListings.push(group[0]);
      } else {
        // Find best listing in duplicate group
        const bestListing = this.selectBestListing(group);
        uniqueListings.push(bestListing);
      }
    }

    return uniqueListings;
  }

  createDuplicateSignature(listing) {
    // Create a signature for duplicate detection
    const title = this.normalizeText(listing.title || '');
    const make = this.normalizeText(listing.make || '');
    const model = this.normalizeText(listing.model || '');
    const year = listing.year || '';
    const price = Math.round((listing.price || 0) / 100) * 100; // Round to nearest 100

    return `${make}-${model}-${year}-${price}`;
  }

  selectBestListing(duplicateGroup) {
    // Scoring system to select the best listing from duplicates
    const scoredListings = duplicateGroup.map(listing => {
      let score = 0;

      // Prefer listings with more complete information
      if (listing.description) score += 2;
      if (listing.vin) score += 3;
      if (listing.mileage) score += 1;
      if (listing.transmission) score += 1;
      if (listing.fuelType) score += 1;
      if (listing.images && listing.images.length > 0) score += 2;
      if (listing.features && listing.features.length > 0) score += 1;

      // Prefer certain sources (adjust based on data quality)
      if (listing.source === 'AutoTrader') score += 2;
      if (listing.source === 'Kijiji') score += 1;

      // Prefer more recent scrapes
      const hoursOld = (Date.now() - new Date(listing.scrapedAt).getTime()) / (1000 * 60 * 60);
      if (hoursOld < 1) score += 1;

      return { listing, score };
    });

    // Return listing with highest score
    const bestScored = scoredListings.reduce((best, current) => 
      current.score > best.score ? current : best
    );

    return bestScored.listing;
  }

  enrichListing(listing) {
    const enriched = { ...listing };

    // Add calculated fields
    enriched.pricePerYear = this.calculatePricePerYear(listing.price, listing.year);
    enriched.searchScore = this.calculateSearchScore(listing);
    enriched.qualityScore = this.calculateQualityScore(listing);
    
    // Add market analysis
    enriched.marketAnalysis = this.performMarketAnalysis(listing);

    return enriched;
  }

  calculatePricePerYear(price, year) {
    if (!price || !year) return null;
    const currentYear = new Date().getFullYear();
    const age = Math.max(currentYear - year, 1);
    return Math.round(price / age);
  }

  calculateSearchScore(listing) {
    let score = 0;

    // Base score from price (normalized)
    if (listing.price) {
      score += Math.min(listing.price / 1000, 50); // Max 50 points for price
    }

    // Add points for completeness
    if (listing.description) score += 10;
    if (listing.images && listing.images.length > 0) score += 5;
    if (listing.mileage) score += 5;
    if (listing.vin) score += 10;

    // Deduct points for age
    if (listing.year) {
      const age = new Date().getFullYear() - listing.year;
      score -= Math.min(age * 0.5, 20); // Max 20 point deduction for age
    }

    return Math.max(score, 0);
  }

  calculateQualityScore(listing) {
    let score = 0;
    let maxScore = 0;

    // Check for essential fields
    const essentialFields = ['title', 'price', 'make', 'model', 'year'];
    essentialFields.forEach(field => {
      maxScore += 2;
      if (listing[field]) score += 2;
    });

    // Check for additional fields
    const additionalFields = ['mileage', 'transmission', 'fuelType', 'vin', 'description'];
    additionalFields.forEach(field => {
      maxScore += 1;
      if (listing[field]) score += 1;
    });

    // Check for images
    maxScore += 2;
    if (listing.images && listing.images.length > 0) {
      score += Math.min(listing.images.length, 2);
    }

    return maxScore > 0 ? (score / maxScore * 100).toFixed(1) : 0;
  }

  performMarketAnalysis(listing) {
    // Simple market analysis based on current data
    const similarListings = this.aggregatedData.filter(other => 
      other.make === listing.make && 
      other.model === listing.model && 
      Math.abs((other.year || 0) - (listing.year || 0)) <= 2
    );

    if (similarListings.length < 2) {
      return { status: 'insufficient_data' };
    }

    const prices = similarListings.map(l => l.price).filter(p => p);
    const avgPrice = prices.reduce((sum, p) => sum + p, 0) / prices.length;
    const medianPrice = this.calculateMedian(prices);

    const pricePosition = listing.price ? 
      (listing.price < avgPrice * 0.9 ? 'below_market' : 
       listing.price > avgPrice * 1.1 ? 'above_market' : 'market_price') : 
      'unknown';

    return {
      status: 'analyzed',
      similarListings: similarListings.length,
      averagePrice: Math.round(avgPrice),
      medianPrice: Math.round(medianPrice),
      pricePosition
    };
  }

  calculateMedian(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  categorizePriceRange(price) {
    if (!price) return 'unknown';
    if (price < 5000) return 'budget';
    if (price < 15000) return 'economy';
    if (price < 30000) return 'mid_range';
    if (price < 60000) return 'premium';
    return 'luxury';
  }

  categorizeVehicleAge(year) {
    if (!year) return 'unknown';
    const currentYear = new Date().getFullYear();
    const age = currentYear - year;
    
    if (age < 2) return 'new';
    if (age < 5) return 'recent';
    if (age < 10) return 'mature';
    if (age < 20) return 'older';
    return 'vintage';
  }

  generateUniqueId(listing) {
    const data = `${listing.source}-${listing.title}-${listing.price}-${listing.year}`;
    return Buffer.from(data).toString('base64').slice(0, 16);
  }

  sortListings(listings) {
    return listings.sort((a, b) => {
      // Primary sort by search score (descending)
      if (a.searchScore !== b.searchScore) {
        return b.searchScore - a.searchScore;
      }
      
      // Secondary sort by quality score (descending)
      if (a.qualityScore !== b.qualityScore) {
        return parseFloat(b.qualityScore) - parseFloat(a.qualityScore);
      }
      
      // Tertiary sort by scraped date (most recent first)
      return new Date(b.scrapedAt) - new Date(a.scrapedAt);
    });
  }

  // Enhanced concurrency management
  getOptimalConcurrency() {
    const cpuCount = require('os').cpus().length;
    const memoryUsage = process.memoryUsage().heapUsed / 1024 / 1024; // MB
    
    // Adjust concurrency based on system resources
    let optimalConcurrency = Math.min(cpuCount * 2, 8);
    
    if (memoryUsage > 500) {
      optimalConcurrency = Math.max(optimalConcurrency - 2, 2);
    }
    
    return optimalConcurrency;
  }

  // Dynamic concurrency adjustment
  async adjustConcurrency() {
    const optimalConcurrency = this.getOptimalConcurrency();
    
    if (this.queue.concurrency !== optimalConcurrency) {
      this.queue.concurrency = optimalConcurrency;
      logger.info(`Adjusted queue concurrency to ${optimalConcurrency}`);
    }
    
    if (this.pageQueue.concurrency !== optimalConcurrency * 2) {
      this.pageQueue.concurrency = optimalConcurrency * 2;
      logger.info(`Adjusted page queue concurrency to ${optimalConcurrency * 2}`);
    }
  }

  // Cleanup with parallel queue management
  async cleanup() {
    logger.info('Cleaning up aggregator...');
    
    // Clear all queues
    this.queue.clear();
    this.pageQueue.clear();
    this.requestQueue.clear();
    
    // Wait for pending tasks to complete
    await Promise.all([
      this.queue.onIdle(),
      this.pageQueue.onIdle(),
      this.requestQueue.onIdle()
    ]);
    
    // Cleanup scrapers
    const cleanupPromises = Object.values(this.scrapers).map(scraper => 
      scraper.cleanup().catch(error => {
        logger.error(`Failed to cleanup ${scraper.name}:`, error.message);
      })
    );
    
    await Promise.all(cleanupPromises);
    logger.info('Aggregator cleanup completed');
  }

  // Filtering and search methods
  filterByMake(make) {
    return this.aggregatedData.filter(listing => 
      listing.make && listing.make.toLowerCase().includes(make.toLowerCase())
    );
  }

  filterByPriceRange(minPrice, maxPrice) {
    return this.aggregatedData.filter(listing => {
      if (!listing.price) return false;
      if (minPrice && listing.price < minPrice) return false;
      if (maxPrice && listing.price > maxPrice) return false;
      return true;
    });
  }

  filterByYearRange(minYear, maxYear) {
    return this.aggregatedData.filter(listing => {
      if (!listing.year) return false;
      if (minYear && listing.year < minYear) return false;
      if (maxYear && listing.year > maxYear) return false;
      return true;
    });
  }

  searchListings(query, filters = {}) {
    let results = [...this.aggregatedData];

    // Apply text search
    if (query) {
      const searchTerms = query.toLowerCase().split(/\s+/);
      results = results.filter(listing => {
        const searchableText = `${listing.title} ${listing.make} ${listing.model} ${listing.description || ''}`.toLowerCase();
        return searchTerms.every(term => searchableText.includes(term));
      });
    }

    // Apply filters
    if (filters.make) {
      results = results.filter(listing => 
        listing.make && listing.make.toLowerCase().includes(filters.make.toLowerCase())
      );
    }

    if (filters.minPrice || filters.maxPrice) {
      results = results.filter(listing => {
        if (!listing.price) return false;
        if (filters.minPrice && listing.price < filters.minPrice) return false;
        if (filters.maxPrice && listing.price > filters.maxPrice) return false;
        return true;
      });
    }

    if (filters.minYear || filters.maxYear) {
      results = results.filter(listing => {
        if (!listing.year) return false;
        if (filters.minYear && listing.year < filters.minYear) return false;
        if (filters.maxYear && listing.year > filters.maxYear) return false;
        return true;
      });
    }

    return results;
  }

  // Enhanced statistics with parallel metrics
  getStats() {
    const baseStats = {
      totalListings: this.stats.totalListings,
      uniqueListings: this.stats.uniqueListings,
      duplicatesRemoved: this.stats.duplicatesRemoved,
      scraperStats: this.stats.scraperStats,
      lastAggregationTime: this.stats.lastAggregationTime
    };

    // Add parallel processing statistics
    const parallelStats = {
      queueConcurrency: this.queue.concurrency,
      pageQueueConcurrency: this.pageQueue.concurrency,
      requestQueueConcurrency: this.requestQueue.concurrency,
      queueSize: this.queue.size,
      pageQueueSize: this.pageQueue.size,
      requestQueueSize: this.requestQueue.size,
      pendingTasks: this.queue.pending + this.pageQueue.pending + this.requestQueue.pending,
      optimalConcurrency: this.getOptimalConcurrency()
    };

    return {
      ...baseStats,
      parallelStats
    };
  }
}

module.exports = CarAggregator;