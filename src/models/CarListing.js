const mongoose = require('mongoose');

const carListingSchema = new mongoose.Schema({
  // Basic information
  uniqueId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  source: {
    type: String,
    required: true,
    enum: ['AutoTrader', 'Kijiji', 'FacebookMarketplace'],
    index: true
  },
  title: {
    type: String,
    required: true,
    text: true // Enable text search
  },
  
  // Vehicle details
  make: {
    type: String,
    index: true
  },
  model: {
    type: String,
    index: true
  },
  year: {
    type: Number,
    index: true
  },
  price: {
    type: Number,
    required: true,
    index: true
  },
  mileage: {
    type: Number,
    index: true
  },
  vin: {
    type: String,
    sparse: true,
    index: true
  },
  
  // Technical specifications
  transmission: String,
  fuelType: String,
  bodyType: String,
  drivetrain: String,
  engine: String,
  cylinders: String,
  doors: Number,
  passengers: Number,
  
  // Appearance
  exteriorColor: String,
  interiorColor: String,
  
  // Location and seller
  location: {
    type: String,
    index: true
  },
  distance: String,
  seller: {
    name: String,
    type: String,
    phone: String,
    address: String,
    location: String
  },
  dealer: {
    name: String,
    phone: String,
    address: String
  },
  
  // Content
  description: {
    type: String,
    text: true
  },
  features: [String],
  images: [String],
  imageUrl: String,
  
  // URLs
  detailUrl: {
    type: String,
    required: true
  },
  
  // Calculated fields
  priceCategory: {
    type: String,
    enum: ['budget', 'economy', 'mid_range', 'premium', 'luxury', 'unknown'],
    index: true
  },
  ageCategory: {
    type: String,
    enum: ['new', 'recent', 'mature', 'older', 'vintage', 'unknown'],
    index: true
  },
  pricePerYear: Number,
  searchScore: {
    type: Number,
    index: true
  },
  qualityScore: Number,
  
  // Market analysis
  marketAnalysis: {
    status: String,
    similarListings: Number,
    averagePrice: Number,
    medianPrice: Number,
    pricePosition: {
      type: String,
      enum: ['below_market', 'market_price', 'above_market', 'unknown']
    }
  },
  
  // Metadata
  scrapedAt: {
    type: Date,
    required: true,
    index: true
  },
  postedDate: String,
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  lastChecked: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  collection: 'car_listings'
});

// Indexes for common queries
carListingSchema.index({ make: 1, model: 1 });
carListingSchema.index({ price: 1, year: 1 });
carListingSchema.index({ source: 1, scrapedAt: -1 });
carListingSchema.index({ searchScore: -1, qualityScore: -1 });
carListingSchema.index({ 'marketAnalysis.pricePosition': 1 });

// Compound text index for search
carListingSchema.index({
  title: 'text',
  make: 'text',
  model: 'text',
  description: 'text'
}, {
  name: 'search_index',
  weights: {
    title: 10,
    make: 8,
    model: 8,
    description: 1
  }
});

// Static methods
carListingSchema.statics.findByMake = function(make, options = {}) {
  const query = { 
    make: new RegExp(make, 'i'),
    isActive: true
  };
  
  return this.find(query)
    .sort({ searchScore: -1, scrapedAt: -1 })
    .limit(options.limit || 50);
};

carListingSchema.statics.findInPriceRange = function(minPrice, maxPrice, options = {}) {
  const query = {
    price: { $gte: minPrice, $lte: maxPrice },
    isActive: true
  };
  
  return this.find(query)
    .sort({ searchScore: -1, price: 1 })
    .limit(options.limit || 50);
};

carListingSchema.statics.search = function(searchQuery, filters = {}, options = {}) {
  let query = { isActive: true };
  
  // Text search
  if (searchQuery) {
    query.$text = { $search: searchQuery };
  }
  
  // Apply filters
  if (filters.make) {
    query.make = new RegExp(filters.make, 'i');
  }
  
  if (filters.model) {
    query.model = new RegExp(filters.model, 'i');
  }
  
  if (filters.minPrice || filters.maxPrice) {
    query.price = {};
    if (filters.minPrice) query.price.$gte = filters.minPrice;
    if (filters.maxPrice) query.price.$lte = filters.maxPrice;
  }
  
  if (filters.minYear || filters.maxYear) {
    query.year = {};
    if (filters.minYear) query.year.$gte = filters.minYear;
    if (filters.maxYear) query.year.$lte = filters.maxYear;
  }
  
  if (filters.source) {
    query.source = filters.source;
  }
  
  if (filters.priceCategory) {
    query.priceCategory = filters.priceCategory;
  }
  
  if (filters.location) {
    query.location = new RegExp(filters.location, 'i');
  }
  
  // Build sort criteria
  let sort = {};
  if (searchQuery) {
    sort.score = { $meta: 'textScore' };
  }
  sort.searchScore = -1;
  sort.scrapedAt = -1;
  
  return this.find(query)
    .sort(sort)
    .limit(options.limit || 50)
    .skip(options.skip || 0);
};

carListingSchema.statics.getMarketAnalysis = function(make, model, year) {
  return this.aggregate([
    {
      $match: {
        make: new RegExp(make, 'i'),
        model: new RegExp(model, 'i'),
        year: { $gte: year - 2, $lte: year + 2 },
        price: { $exists: true, $gt: 0 },
        isActive: true
      }
    },
    {
      $group: {
        _id: null,
        averagePrice: { $avg: '$price' },
        medianPrice: { $push: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' },
        count: { $sum: 1 }
      }
    }
  ]);
};

// Instance methods
carListingSchema.methods.updateMarketAnalysis = function() {
  return this.constructor.getMarketAnalysis(this.make, this.model, this.year)
    .then(analysis => {
      if (analysis && analysis.length > 0) {
        const data = analysis[0];
        this.marketAnalysis = {
          status: 'analyzed',
          similarListings: data.count,
          averagePrice: Math.round(data.averagePrice),
          medianPrice: Math.round(this.calculateMedian(data.medianPrice)),
          pricePosition: this.price < data.averagePrice * 0.9 ? 'below_market' :
                        this.price > data.averagePrice * 1.1 ? 'above_market' : 'market_price'
        };
      }
      return this.save();
    });
};

carListingSchema.methods.calculateMedian = function(numbers) {
  const sorted = numbers.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

carListingSchema.methods.markInactive = function() {
  this.isActive = false;
  this.lastChecked = new Date();
  return this.save();
};

// Pre-save middleware
carListingSchema.pre('save', function(next) {
  // Update lastChecked on every save
  this.lastChecked = new Date();
  
  // Generate uniqueId if not present
  if (!this.uniqueId) {
    const data = `${this.source}-${this.title}-${this.price}-${this.year}`;
    this.uniqueId = Buffer.from(data).toString('base64').slice(0, 16);
  }
  
  next();
});

module.exports = mongoose.model('CarListing', carListingSchema);