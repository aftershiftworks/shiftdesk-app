// Phase 0 verification - Debug version
const { chromium } = require('playwright');
const path = require('path');

async function testPhase0() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  // Collect console logs and errors
  const logs = [];
  page.on('console', msg => {
    logs.push(`[${msg.type()}] ${msg.text()}`);
    console.log(`[${msg.type()}] ${msg.text()}`);
  });
  
  page.on('pageerror', error => {
    logs.push(`[pageerror] ${error}`);
    console.error(`[pageerror] ${error}`);
  });
  
  page.on('requestfailed', request => {
    logs.push(`[failed] ${request.url()} - ${request.failure().errorText}`);
    console.error(`[failed] ${request.url()} - ${request.failure().errorText}`);
  });
  
  console.log('Loading app...');
  const appPath = 'file://' + path.resolve(__dirname, 'parlays/index.html');
  await page.goto(appPath);
  
  // Wait for initial render
  await page.waitForTimeout(5000);
  
  // Check what's in the app div
  const appContent = await page.locator('#app').innerHTML();
  console.log('\n=== App Content ===');
  console.log(appContent.substring(0, 500));
  
  // Check for cards or empty state
  const cardCount = await page.locator('.card').count();
  const emptyCount = await page.locator('.empty').count();
  const loadingCount = await page.locator('.loading').count();
  const errorCount = await page.locator('.error').count();
  
  console.log('\n=== Element Counts ===');
  console.log(`Cards: ${cardCount}`);
  console.log(`Empty states: ${emptyCount}`);
  console.log(`Loading spinners: ${loadingCount}`);
  console.log(`Errors: ${errorCount}`);
  
  if (errorCount > 0) {
    const errorText = await page.locator('.error').textContent();
    console.log(`\nError message: ${errorText}`);
  }
  
  // Take screenshot regardless
  await page.screenshot({ 
    path: '/opt/cursor/artifacts/phase0-debug.png',
    fullPage: true
  });
  console.log('\n✓ Screenshot saved to /opt/cursor/artifacts/phase0-debug.png');
  
  await browser.close();
}

testPhase0().catch(console.error);
