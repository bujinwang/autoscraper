#!/usr/bin/env node

const fs = require('fs').promises;

async function updateEnvFile() {
  try {
    // Read the working proxies
    const proxyContent = await fs.readFile('working_proxies.txt', 'utf8');
    const proxies = proxyContent.split('\n').filter(line => line.trim());
    
    // Read the current .env file
    let envContent = await fs.readFile('.env', 'utf8');
    
    // Replace the HTTP_PROXIES line
    const proxyString = proxies.join(',');
    envContent = envContent.replace(
      /HTTP_PROXIES=.*/,
      `HTTP_PROXIES=${proxyString}`
    );
    
    // Write back to .env file
    await fs.writeFile('.env', envContent);
    
    console.log('✅ Updated .env file with working proxies!');
    console.log(`📊 Added ${proxies.length} proxies to HTTP_PROXIES`);
    
  } catch (error) {
    console.error('❌ Error updating .env file:', error.message);
  }
}

updateEnvFile();
