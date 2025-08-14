#!/usr/bin/env node

const puppeteer = require('puppeteer');
const cheerio = require('cheerio');
const fs = require('fs');

async function testAutoTrader() {
  console.log('🔍 Testing AutoTrader page structure...');
  
  let browser;
  try {
    // Launch browser with same settings as scraper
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

    if (process.platform === 'darwin') {
      const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
      if (fs.existsSync(chromePath)) {
        launchOptions.executablePath = chromePath;
      }
    }

    browser = await puppeteer.launch(launchOptions);
    const page = await browser.newPage();
    
    // Set realistic user agent
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    // Build the same URL as the scraper
    const searchUrl = 'https://www.autotrader.ca/cars?loc=Canada&radius=100&page=1&sort=relevance';
    console.log(`📍 Fetching: ${searchUrl}`);
    
    // Navigate to AutoTrader
    await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    
    // Get page content
    const html = await page.content();
    
    // Save HTML for inspection
    fs.writeFileSync('autotrader-debug.html', html);
    console.log('💾 Saved HTML to autotrader-debug.html');
    
    // Parse with cheerio like the scraper does
    const $ = cheerio.load(html);
    
    // Test current selectors
    console.log('\n🔍 Testing current selectors:');
    console.log(`📦 .result-item: ${$('.result-item').length} elements`);
    console.log(`📦 .listing-item: ${$('.listing-item').length} elements`);
    console.log(`📦 .vehicle-card: ${$('.vehicle-card').length} elements`);
    
    // Look for potential new selectors
    console.log('\n🔍 Looking for potential listing containers:');
    const potentialSelectors = [
      '[data-testid*="listing"]',
      '[data-testid*="vehicle"]',
      '[data-testid*="result"]',
      '.listing',
      '.vehicle',
      '.result',
      '.card',
      '[class*="listing"]',
      '[class*="vehicle"]',
      '[class*="result"]',
      '[class*="card"]'
    ];
    
    potentialSelectors.forEach(selector => {
      const count = $(selector).length;
      if (count > 0) {
        console.log(`📦 ${selector}: ${count} elements`);
      }
    });
    
    // Check for any links that might be car listings
    const carLinks = $('a[href*="/cars/"]').length;
    console.log(`🔗 Links containing '/cars/': ${carLinks}`);
    
    // Look for price elements
    const priceSelectors = ['.price', '.price-amount', '[data-testid*="price"]', '[class*="price"]'];
    console.log('\n💰 Price elements:');
    priceSelectors.forEach(selector => {
      const count = $(selector).length;
      if (count > 0) {
        console.log(`💰 ${selector}: ${count} elements`);
        // Show first few price texts
        $(selector).slice(0, 3).each((i, el) => {
          const text = $(el).text().trim();
          if (text) console.log(`   - "${text}"`);
        });
      }
    });
    
    // Check page title and any error messages
    console.log(`\n📄 Page title: "${$('title').text()}"`);
    
    // Look for error messages or captcha
    const errorSelectors = ['.error', '.captcha', '[class*="error"]', '[class*="captcha"]', '[class*="blocked"]'];
    errorSelectors.forEach(selector => {
      const elements = $(selector);
      if (elements.length > 0) {
        console.log(`⚠️  ${selector}: ${elements.length} elements`);
        elements.each((i, el) => {
          console.log(`   - "${$(el).text().trim()}"`);
        });
      }
    });
    
    // Check if page loaded properly
    const bodyText = $('body').text();
    if (bodyText.includes('Access Denied') || bodyText.includes('Blocked') || bodyText.includes('Captcha')) {
      console.log('🚫 Page appears to be blocked or showing captcha');
    }
    
    console.log('\n✅ Analysis complete. Check autotrader-debug.html for full page source.');
    
  } catch (error) {
    console.error('❌ Error testing AutoTrader:', error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

testAutoTrader();