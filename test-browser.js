#!/usr/bin/env node

const puppeteer = require('puppeteer');
const logger = require('./src/utils/logger');

async function testBrowser() {
  console.log('🧪 Testing browser initialization...');
  
  try {
    console.log('1. Launching Puppeteer browser...');
    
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

    // Use system Chrome on macOS if available
    if (process.platform === 'darwin') {
      const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
      const fs = require('fs');
      if (fs.existsSync(chromePath)) {
        launchOptions.executablePath = chromePath;
        console.log(`Using system Chrome: ${chromePath}`);
      }
    }
    
    const browser = await puppeteer.launch(launchOptions);
    
    console.log('✅ Browser launched successfully');
    
    console.log('2. Creating new page...');
    const page = await browser.newPage();
    console.log('✅ Page created successfully');
    
    console.log('3. Setting user agent...');
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    console.log('✅ User agent set successfully');
    
    console.log('4. Navigating to test page...');
    await page.goto('https://httpbin.org/ip', {
      waitUntil: 'networkidle2',
      timeout: 30000
    });
    console.log('✅ Navigation successful');
    
    console.log('5. Getting page content...');
    const content = await page.content();
    console.log('✅ Content retrieved successfully');
    console.log('Content length:', content.length);
    
    console.log('6. Closing browser...');
    await browser.close();
    console.log('✅ Browser closed successfully');
    
    console.log('\n🎉 All browser tests passed!');
    
  } catch (error) {
    console.error('❌ Browser test failed:', error.message);
    console.error('Full error:', error);
    
    // Check if it's a Chrome/Chromium issue
    if (error.message.includes('Chrome') || error.message.includes('chromium')) {
      console.log('\n💡 Possible solutions:');
      console.log('1. Install Chrome/Chromium: brew install --cask google-chrome');
      console.log('2. Or install Chromium: brew install chromium');
      console.log('3. Or use system Chrome by setting PUPPETEER_EXECUTABLE_PATH');
    }
  }
}

testBrowser();
