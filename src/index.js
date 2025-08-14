require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cron = require('node-cron');
const logger = require('./utils/logger');
const CarAggregator = require('./aggregator');
const CarListing = require('./models/CarListing');
const proxyManager = require('./proxyManager');

class UsedCarAggregatorApp {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;
    this.aggregator = new CarAggregator();
    this.isScrapingInProgress = false;
    this.lastScrapeResult = null;
    
    this.setupMiddleware();
    this.setupRoutes();
    this.setupDatabase();
    this.setupScheduler();
  }

  setupMiddleware() {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));
    
    // CORS middleware
    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      next();
    });

    // Request logging middleware
    this.app.use((req, res, next) => {
      logger.info(`${req.method} ${req.path} - ${req.ip}`);
      next();
    });
  }

  setupRoutes() {
    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        version: require('../package.json').version
      });
    });

    // Start manual scraping
    this.app.post('/api/scrape', async (req, res) => {
      if (this.isScrapingInProgress) {
        return res.status(409).json({
          error: 'Scraping already in progress',
          status: 'in_progress'
        });
      }

      try {
        const searchParams = req.body || {};
        logger.info('Manual scrape requested with params:', searchParams);
        
        // Don't wait for completion, start async
        this.performScraping(searchParams).catch(error => {
          logger.error('Manual scrape failed:', error);
        });

        res.json({
          message: 'Scraping started',
          status: 'started',
          params: searchParams
        });
      } catch (error) {
        logger.error('Failed to start scraping:', error);
        res.status(500).json({
          error: 'Failed to start scraping',
          message: error.message
        });
      }
    });

    // Get scraping status
    this.app.get('/api/scrape/status', (req, res) => {
      res.json({
        inProgress: this.isScrapingInProgress,
        lastScrape: this.lastScrapeResult,
        aggregatorStats: this.aggregator.getStats()
      });
    });

    // Search listings
    this.app.get('/api/listings/search', async (req, res) => {
      try {
        const {
          q: query,
          make,
          model,
          minPrice,
          maxPrice,
          minYear,
          maxYear,
          source,
          location,
          priceCategory,
          limit = 20,
          skip = 0
        } = req.query;

        const filters = {};
        if (make) filters.make = make;
        if (model) filters.model = model;
        if (minPrice) filters.minPrice = parseInt(minPrice);
        if (maxPrice) filters.maxPrice = parseInt(maxPrice);
        if (minYear) filters.minYear = parseInt(minYear);
        if (maxYear) filters.maxYear = parseInt(maxYear);
        if (source) filters.source = source;
        if (location) filters.location = location;
        if (priceCategory) filters.priceCategory = priceCategory;

        const options = {
          limit: Math.min(parseInt(limit), 100),
          skip: parseInt(skip)
        };

        const listings = await CarListing.search(query, filters, options);
        const total = await CarListing.countDocuments({
          isActive: true,
          ...(query ? { $text: { $search: query } } : {}),
          ...this.buildMongoFilters(filters)
        });

        res.json({
          listings,
          pagination: {
            total,
            limit: options.limit,
            skip: options.skip,
            hasMore: total > options.skip + options.limit
          },
          filters: filters
        });
      } catch (error) {
        logger.error('Search failed:', error);
        res.status(500).json({
          error: 'Search failed',
          message: error.message
        });
      }
    });

    // Get listings by make
    this.app.get('/api/listings/make/:make', async (req, res) => {
      try {
        const { make } = req.params;
        const { limit = 20 } = req.query;

        const listings = await CarListing.findByMake(make, {
          limit: Math.min(parseInt(limit), 100)
        });

        res.json({
          make,
          listings,
          count: listings.length
        });
      } catch (error) {
        logger.error('Get listings by make failed:', error);
        res.status(500).json({
          error: 'Failed to get listings',
          message: error.message
        });
      }
    });

    // Get listings in price range
    this.app.get('/api/listings/price/:minPrice/:maxPrice', async (req, res) => {
      try {
        const { minPrice, maxPrice } = req.params;
        const { limit = 20 } = req.query;

        const listings = await CarListing.findInPriceRange(
          parseInt(minPrice),
          parseInt(maxPrice),
          { limit: Math.min(parseInt(limit), 100) }
        );

        res.json({
          priceRange: { min: parseInt(minPrice), max: parseInt(maxPrice) },
          listings,
          count: listings.length
        });
      } catch (error) {
        logger.error('Get listings by price range failed:', error);
        res.status(500).json({
          error: 'Failed to get listings',
          message: error.message
        });
      }
    });

    // Get single listing by ID
    this.app.get('/api/listings/:id', async (req, res) => {
      try {
        const listing = await CarListing.findById(req.params.id);
        if (!listing) {
          return res.status(404).json({
            error: 'Listing not found'
          });
        }

        res.json(listing);
      } catch (error) {
        logger.error('Get listing failed:', error);
        res.status(500).json({
          error: 'Failed to get listing',
          message: error.message
        });
      }
    });

    // Get market analysis
    this.app.get('/api/market-analysis/:make/:model/:year', async (req, res) => {
      try {
        const { make, model, year } = req.params;
        const analysis = await CarListing.getMarketAnalysis(make, model, parseInt(year));

        if (!analysis || analysis.length === 0) {
          return res.json({
            make,
            model,
            year: parseInt(year),
            status: 'insufficient_data',
            message: 'Not enough similar listings for analysis'
          });
        }

        const data = analysis[0];
        res.json({
          make,
          model,
          year: parseInt(year),
          status: 'success',
          averagePrice: Math.round(data.averagePrice),
          medianPrice: Math.round(this.calculateMedian(data.medianPrice)),
          minPrice: data.minPrice,
          maxPrice: data.maxPrice,
          similarListings: data.count
        });
      } catch (error) {
        logger.error('Market analysis failed:', error);
        res.status(500).json({
          error: 'Market analysis failed',
          message: error.message
        });
      }
    });

    // Get aggregation statistics
    this.app.get('/api/stats', async (req, res) => {
      try {
        const dbStats = await this.getDatabaseStats();
        const aggregatorStats = this.aggregator.getStats();
        const proxyStats = proxyManager.getProxyStats();

        res.json({
          database: dbStats,
          aggregator: aggregatorStats,
          proxies: proxyStats,
          system: {
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            timestamp: new Date().toISOString()
          }
        });
      } catch (error) {
        logger.error('Get stats failed:', error);
        res.status(500).json({
          error: 'Failed to get statistics',
          message: error.message
        });
      }
    });

    // Get available makes and models
    this.app.get('/api/metadata/makes', async (req, res) => {
      try {
        const makes = await CarListing.distinct('make', { isActive: true });
        res.json({
          makes: makes.filter(Boolean).sort()
        });
      } catch (error) {
        logger.error('Get makes failed:', error);
        res.status(500).json({
          error: 'Failed to get makes',
          message: error.message
        });
      }
    });

    this.app.get('/api/metadata/models/:make', async (req, res) => {
      try {
        const { make } = req.params;
        const models = await CarListing.distinct('model', {
          make: new RegExp(make, 'i'),
          isActive: true
        });
        res.json({
          make,
          models: models.filter(Boolean).sort()
        });
      } catch (error) {
        logger.error('Get models failed:', error);
        res.status(500).json({
          error: 'Failed to get models',
          message: error.message
        });
      }
    });

    // Proxy management endpoints
    this.app.get('/api/proxies/stats', (req, res) => {
      res.json(proxyManager.getProxyStats());
    });

    this.app.post('/api/proxies/reset', (req, res) => {
      proxyManager.resetFailedProxies();
      res.json({
        message: 'Failed proxies reset successfully'
      });
    });

    // Default route
    this.app.get('/', (req, res) => {
      res.json({
        name: 'Used Car Aggregator API',
        version: require('../package.json').version,
        endpoints: {
          health: 'GET /health',
          scrape: 'POST /api/scrape',
          search: 'GET /api/listings/search',
          stats: 'GET /api/stats',
          makes: 'GET /api/metadata/makes'
        }
      });
    });

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Endpoint not found',
        path: req.originalUrl
      });
    });

    // Error handler
    this.app.use((error, req, res, next) => {
      logger.error('Unhandled error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
      });
    });
  }

  async setupDatabase() {
    try {
      logger.info('Connecting to MongoDB...');
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/used-car-aggregator', {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });
      logger.info('Connected to MongoDB successfully');
    } catch (error) {
      logger.error('MongoDB connection failed:', error);
      process.exit(1);
    }
  }

  setupScheduler() {
    // Check if scheduling is enabled
    const scrapeInterval = process.env.SCRAPE_INTERVAL_MINUTES;
    if (!scrapeInterval || scrapeInterval === '0') {
      logger.info('Scheduled scraping disabled');
      return;
    }

    // Schedule scraping every X minutes
    const cronExpression = `*/${scrapeInterval} * * * *`;
    logger.info(`Setting up scheduled scraping: every ${scrapeInterval} minutes`);

    cron.schedule(cronExpression, async () => {
      if (this.isScrapingInProgress) {
        logger.warn('Skipping scheduled scrape - already in progress');
        return;
      }

      logger.info('Starting scheduled scraping...');
      try {
        await this.performScraping({
          maxPages: 3, // Limit pages for scheduled runs
        });
      } catch (error) {
        logger.error('Scheduled scraping failed:', error);
      }
    });

    // Clean up old listings every day at 2 AM
    cron.schedule('0 2 * * *', async () => {
      logger.info('Starting daily cleanup...');
      try {
        await this.cleanupOldListings();
      } catch (error) {
        logger.error('Daily cleanup failed:', error);
      }
    });
  }

  async performScraping(searchParams = {}) {
    this.isScrapingInProgress = true;
    const startTime = Date.now();

    try {
      logger.info('Starting scraping process...');
      
      // Initialize aggregator
      await this.aggregator.initialize();
      
      // Perform scraping
      const listings = await this.aggregator.scrapeAll(searchParams);
      
      // Save to database
      let savedCount = 0;
      let updatedCount = 0;
      let errorCount = 0;

      for (const listing of listings) {
        try {
          const existingListing = await CarListing.findOne({
            uniqueId: listing.uniqueId
          });

          if (existingListing) {
            // Update existing listing
            Object.assign(existingListing, listing);
            await existingListing.save();
            updatedCount++;
          } else {
            // Create new listing
            const newListing = new CarListing(listing);
            await newListing.save();
            savedCount++;
          }
        } catch (error) {
          logger.error('Failed to save listing:', error.message);
          errorCount++;
        }
      }

      const duration = Date.now() - startTime;
      this.lastScrapeResult = {
        timestamp: new Date(),
        duration,
        totalScraped: listings.length,
        savedCount,
        updatedCount,
        errorCount,
        success: true
      };

      logger.info(`Scraping completed in ${duration}ms: ${savedCount} new, ${updatedCount} updated, ${errorCount} errors`);

    } catch (error) {
      const duration = Date.now() - startTime;
      this.lastScrapeResult = {
        timestamp: new Date(),
        duration,
        error: error.message,
        success: false
      };
      
      logger.error('Scraping process failed:', error);
      throw error;
    } finally {
      this.isScrapingInProgress = false;
      await this.aggregator.cleanup();
    }
  }

  async cleanupOldListings() {
    try {
      // Mark listings older than 7 days as inactive
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 7);

      const result = await CarListing.updateMany(
        { scrapedAt: { $lt: cutoffDate }, isActive: true },
        { isActive: false, lastChecked: new Date() }
      );

      logger.info(`Marked ${result.modifiedCount} old listings as inactive`);

      // Delete very old inactive listings (30+ days)
      const deleteCutoff = new Date();
      deleteCutoff.setDate(deleteCutoff.getDate() - 30);

      const deleteResult = await CarListing.deleteMany({
        scrapedAt: { $lt: deleteCutoff },
        isActive: false
      });

      logger.info(`Deleted ${deleteResult.deletedCount} very old listings`);

    } catch (error) {
      logger.error('Cleanup failed:', error);
    }
  }

  async getDatabaseStats() {
    try {
      const total = await CarListing.countDocuments();
      const active = await CarListing.countDocuments({ isActive: true });
      const bySource = await CarListing.aggregate([
        { $group: { _id: '$source', count: { $sum: 1 } } }
      ]);
      const byPriceCategory = await CarListing.aggregate([
        { $group: { _id: '$priceCategory', count: { $sum: 1 } } }
      ]);

      return {
        total,
        active,
        inactive: total - active,
        bySource: bySource.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        byPriceCategory: byPriceCategory.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {})
      };
    } catch (error) {
      logger.error('Failed to get database stats:', error);
      return { error: error.message };
    }
  }

  buildMongoFilters(filters) {
    const mongoFilters = {};
    
    if (filters.make) {
      mongoFilters.make = new RegExp(filters.make, 'i');
    }
    
    if (filters.model) {
      mongoFilters.model = new RegExp(filters.model, 'i');
    }
    
    if (filters.minPrice || filters.maxPrice) {
      mongoFilters.price = {};
      if (filters.minPrice) mongoFilters.price.$gte = filters.minPrice;
      if (filters.maxPrice) mongoFilters.price.$lte = filters.maxPrice;
    }
    
    if (filters.minYear || filters.maxYear) {
      mongoFilters.year = {};
      if (filters.minYear) mongoFilters.year.$gte = filters.minYear;
      if (filters.maxYear) mongoFilters.year.$lte = filters.maxYear;
    }
    
    if (filters.source) {
      mongoFilters.source = filters.source;
    }
    
    if (filters.priceCategory) {
      mongoFilters.priceCategory = filters.priceCategory;
    }
    
    if (filters.location) {
      mongoFilters.location = new RegExp(filters.location, 'i');
    }
    
    return mongoFilters;
  }

  calculateMedian(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  async start() {
    try {
      // Initialize aggregator
      await this.aggregator.initialize();
      
      // Start server
      this.app.listen(this.port, () => {
        logger.info(`Used Car Aggregator API listening on port ${this.port}`);
        logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
        logger.info(`Scheduled scraping: ${process.env.SCRAPE_INTERVAL_MINUTES ? `every ${process.env.SCRAPE_INTERVAL_MINUTES} minutes` : 'disabled'}`);
      });

      // Handle graceful shutdown
      process.on('SIGTERM', () => this.gracefulShutdown());
      process.on('SIGINT', () => this.gracefulShutdown());

    } catch (error) {
      logger.error('Failed to start application:', error);
      process.exit(1);
    }
  }

  async gracefulShutdown() {
    logger.info('Received shutdown signal, cleaning up...');
    
    try {
      // Close database connection
      await mongoose.connection.close();
      
      // Cleanup aggregator
      await this.aggregator.cleanup();
      
      logger.info('Cleanup completed, shutting down...');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown:', error);
      process.exit(1);
    }
  }
}

// Start application
const app = new UsedCarAggregatorApp();

// Check for command line arguments
const args = process.argv.slice(2);
if (args.includes('--scrape-only')) {
  // Run scraping only (useful for cron jobs)
  app.setupDatabase().then(() => {
    return app.performScraping();
  }).then(() => {
    logger.info('Scraping completed, exiting...');
    process.exit(0);
  }).catch(error => {
    logger.error('Scraping failed:', error);
    process.exit(1);
  });
} else {
  // Start full application
  app.start();
}

module.exports = UsedCarAggregatorApp;