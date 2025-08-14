# Used Car Aggregator

A comprehensive Node.js application that scrapes used car listings from multiple sources (AutoTrader, Kijiji, Facebook Marketplace), handles proxy rotation, and provides a unified API for searching and analyzing vehicle data.

## Features

- **Multi-source scraping**: AutoTrader, Kijiji, Facebook Marketplace
- **Proxy management**: Automatic proxy rotation and failure handling
- **Data consolidation**: Duplicate detection and data normalization
- **RESTful API**: Search, filter, and analyze listings
- **Market analysis**: Price analysis and market positioning
- **Scheduled scraping**: Automatic periodic data collection
- **Database persistence**: MongoDB storage with indexing
- **Rate limiting**: Respectful scraping with built-in delays
- **Comprehensive logging**: Winston-based logging system

## Architecture

```
used-car-aggregator/
├── src/
│   ├── scrapers/
│   │   ├── baseScraper.js       # Base scraper class
│   │   ├── autotrader.js        # AutoTrader scraper
│   │   ├── kijiji.js           # Kijiji scraper
│   │   └── facebookMarketplace.js # Facebook Marketplace scraper
│   ├── models/
│   │   └── CarListing.js       # MongoDB schema
│   ├── utils/
│   │   └── logger.js           # Winston logger configuration
│   ├── proxyManager.js         # Proxy rotation and management
│   ├── aggregator.js           # Data aggregation and processing
│   └── index.js                # Main application entry point
├── logs/                       # Log files directory
├── package.json
├── .env
└── README.md
```

## Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd used-car-aggregator
```

2. **Install dependencies**
```bash
npm install
```

3. **Set up environment variables**
Copy `.env.example` to `.env` and configure:
```env
# Database
MONGODB_URI=mongodb://localhost:27017/used-car-aggregator

# Server
PORT=3000
NODE_ENV=development

# Scraping Configuration
SCRAPE_INTERVAL_MINUTES=30
MAX_CONCURRENT_SCRAPERS=3
REQUEST_TIMEOUT_MS=30000
RETRY_ATTEMPTS=3

# Optional Proxy Configuration
HTTP_PROXIES=http://proxy1:port,http://proxy2:port
SOCKS_PROXIES=socks5://proxy1:port,socks5://proxy2:port

# Rate Limiting
REQUESTS_PER_MINUTE=30

# Logging
LOG_LEVEL=info
```

4. **Start MongoDB**
Ensure MongoDB is running on your system or update the connection string.

5. **Run the application**
```bash
# Development mode with auto-restart
npm run dev

# Production mode
npm start

# Scraping only (useful for cron jobs)
npm run scrape
```

## API Endpoints

### Health Check
- `GET /health` - Application health status

### Scraping
- `POST /api/scrape` - Start manual scraping
- `GET /api/scrape/status` - Get scraping status

### Listings
- `GET /api/listings/search` - Search listings with filters
- `GET /api/listings/make/:make` - Get listings by make
- `GET /api/listings/price/:minPrice/:maxPrice` - Get listings in price range
- `GET /api/listings/:id` - Get single listing by ID

### Market Analysis
- `GET /api/market-analysis/:make/:model/:year` - Get market analysis

### Metadata
- `GET /api/metadata/makes` - Get available makes
- `GET /api/metadata/models/:make` - Get models for a make

### Statistics
- `GET /api/stats` - Application and database statistics

### Proxy Management
- `GET /api/proxies/stats` - Proxy statistics
- `POST /api/proxies/reset` - Reset failed proxies

## Usage Examples

### Search Listings
```bash
# Basic search
curl "http://localhost:3000/api/listings/search?q=honda civic"

# Advanced search with filters
curl "http://localhost:3000/api/listings/search?make=honda&minPrice=10000&maxPrice=25000&minYear=2015"
```

### Manual Scraping
```bash
# Start scraping with parameters
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"make": "toyota", "maxPages": 3}'
```

### Market Analysis
```bash
curl "http://localhost:3000/api/market-analysis/honda/civic/2018"
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/used-car-aggregator` |
| `PORT` | Server port | `3000` |
| `SCRAPE_INTERVAL_MINUTES` | Scheduled scraping interval (0 = disabled) | `30` |
| `MAX_CONCURRENT_SCRAPERS` | Maximum concurrent scrapers | `3` |
| `REQUEST_TIMEOUT_MS` | Request timeout | `30000` |
| `RETRY_ATTEMPTS` | Number of retry attempts | `3` |
| `HTTP_PROXIES` | Comma-separated HTTP proxy list | - |
| `SOCKS_PROXIES` | Comma-separated SOCKS proxy list | - |
| `REQUESTS_PER_MINUTE` | Rate limiting | `30` |
| `LOG_LEVEL` | Logging level | `info` |
| `HEADLESS_BROWSER` | Use headless browser | `true` |
| `ROTATE_USER_AGENTS` | Rotate user agents | `true` |

### Proxy Configuration

The application supports both HTTP and SOCKS proxies:

```env
# HTTP Proxies
HTTP_PROXIES=http://user:pass@proxy1.com:8080,http://proxy2.com:8080

# SOCKS Proxies
SOCKS_PROXIES=socks5://user:pass@proxy1.com:1080,socks5://proxy2.com:1080
```

## Data Model

Each car listing includes:

### Basic Information
- `title` - Listing title
- `make`, `model`, `year` - Vehicle details
- `price` - Listing price
- `mileage` - Vehicle mileage
- `location` - Geographic location

### Technical Details
- `transmission` - Manual/Automatic
- `fuelType` - Gas/Hybrid/Electric
- `bodyType` - Sedan/SUV/Truck/etc.
- `engine` - Engine specifications
- `vin` - Vehicle identification number

### Content
- `description` - Listing description
- `features` - Array of features
- `images` - Array of image URLs

### Calculated Fields
- `priceCategory` - Budget/Economy/Premium/etc.
- `ageCategory` - New/Recent/Mature/etc.
- `searchScore` - Relevance score
- `qualityScore` - Data completeness score
- `marketAnalysis` - Price position analysis

## Development

### Adding New Scrapers

1. Create a new scraper class extending `BaseScraper`:
```javascript
const BaseScraper = require('./baseScraper');

class NewSiteScraper extends BaseScraper {
  constructor() {
    super('NewSite', {
      baseUrl: 'https://newsite.com',
      useHeadlessBrowser: true
    });
  }

  async scrape(searchParams = {}) {
    // Implement scraping logic
  }

  async scrapeListing(url) {
    // Implement detailed listing scraping
  }
}

module.exports = NewSiteScraper;
```

2. Add the scraper to `aggregator.js`:
```javascript
const NewSiteScraper = require('./scrapers/newSite');

// In constructor:
this.scrapers = {
  autotrader: new AutoTraderScraper(),
  kijiji: new KijijiScraper(),
  facebook: new FacebookMarketplaceScraper(),
  newsite: new NewSiteScraper()
};
```

### Testing

```bash
# Run tests (if implemented)
npm test

# Test specific scraper
node -e "
const Scraper = require('./src/scrapers/autotrader');
const scraper = new Scraper();
scraper.scrape({make: 'honda', maxPages: 1}).then(console.log);
"
```

## Monitoring

### Logs
- Application logs: `logs/aggregator.log`
- Error logs: `logs/error.log`

### Statistics
Check `/api/stats` for:
- Database statistics
- Scraper performance
- Proxy status
- System metrics

## Legal Considerations

- Ensure compliance with robots.txt files
- Respect rate limits and terms of service
- Use appropriate delays between requests
- Consider legal implications of web scraping in your jurisdiction

## Production Deployment

### Using PM2
```bash
npm install -g pm2
pm2 start src/index.js --name "car-aggregator"
pm2 startup
pm2 save
```

### Docker (Optional)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

### Scheduled Scraping
For production, consider using system cron instead of the built-in scheduler:
```bash
# Add to crontab: scrape every 30 minutes
*/30 * * * * cd /path/to/app && npm run scrape
```

## Troubleshooting

### Common Issues

1. **MongoDB Connection Failed**
   - Ensure MongoDB is running
   - Check connection string in `.env`

2. **Scraping Timeouts**
   - Increase `REQUEST_TIMEOUT_MS`
   - Check proxy configuration
   - Reduce `MAX_CONCURRENT_SCRAPERS`

3. **Proxy Issues**
   - Check proxy URLs and credentials
   - Use `/api/proxies/stats` to monitor proxy health
   - Reset failed proxies with `/api/proxies/reset`

4. **Rate Limiting**
   - Increase delays between requests
   - Use more proxies
   - Reduce scraping frequency

## License

MIT License - see LICENSE file for details

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with tests
4. Submit a pull request

## Disclaimer

This software is for educational purposes. Users are responsible for complying with website terms of service and applicable laws. The authors are not responsible for misuse of this software.