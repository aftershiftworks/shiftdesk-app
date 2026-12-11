// Phase 0 verification - HTTP version
const { chromium } = require('playwright');

async function testPhase0() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  // Collect console logs
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
    console.log(`[${msg.type()}] ${msg.text()}`);
  });
  
  page.on('pageerror', error => {
    errors.push(error.toString());
    console.error(`[pageerror] ${error}`);
  });
  
  console.log('Loading app from HTTP server...');
  await page.goto('http://localhost:8765/');
  
  // Wait for app to load - either cards, empty state, or error
  try {
    await page.waitForFunction(() => {
      const loading = document.querySelector('.loading');
      const hasCards = document.querySelector('.card');
      const isEmpty = document.querySelector('.empty');
      const hasError = document.querySelector('.error');
      
      // Loading is done if we have cards, empty state, error, or loading is gone
      return hasCards || isEmpty || hasError || !loading || loading.parentElement.id !== 'app';
    }, { timeout: 30000 });
  } catch (e) {
    console.error('Timeout waiting for app to load');
  }
  
  await page.waitForTimeout(1000); // Extra time for any async updates
  
  console.log('\n=== Verification Results ===');
  
  // Check what state we're in
  const cardCount = await page.locator('.card').count();
  const emptyCount = await page.locator('.empty').count();
  const errorCount = await page.locator('.error').count();
  const loadingCount = await page.locator('.loading').count();
  
  console.log(`Cards: ${cardCount}`);
  console.log(`Empty states: ${emptyCount}`);
  console.log(`Errors: ${errorCount}`);
  console.log(`Loading: ${loadingCount}`);
  
  if (errorCount > 0) {
    const errorText = await page.locator('.error').textContent();
    console.error(`\n⚠️  Error displayed: ${errorText}`);
  }
  
  if (emptyCount > 0) {
    const emptyText = await page.locator('.empty').textContent();
    console.log(`\nℹ️  Empty state: ${emptyText}`);
  }
  
  if (cardCount > 0) {
    console.log(`\n✓ Found ${cardCount} cards`);
    
    // Check picks
    const pickCount = await page.locator('.pick').count();
    console.log(`✓ Found ${pickCount} picks`);
    
    // Check if headshots are present
    const headshotCount = await page.locator('.player-avatar img').count();
    console.log(`  - ${headshotCount} player headshots`);
    
    // Check hit probabilities
    const hitProbs = await page.locator('.hit-probability span:first-child').allTextContents();
    console.log(`  - Hit probabilities: ${hitProbs.slice(0, 5).join(', ')}${hitProbs.length > 5 ? '...' : ''}`);
    
    const uniqueProbs = new Set(hitProbs);
    if (uniqueProbs.size === 1 && hitProbs[0] === '50%') {
      console.warn('  ⚠️  All hit probabilities are 50%');
    } else {
      console.log(`  ✓ Hit probabilities vary (${uniqueProbs.size} unique values)`);
    }
    
    // Check for real values vs placeholders
    const currentValues = await page.locator('.current-value').allTextContents();
    const hasRealValues = currentValues.some(v => v !== '—' && v !== '0.0');
    if (hasRealValues) {
      console.log(`  ✓ Live values present: ${currentValues.filter(v => v !== '—').slice(0, 3).join(', ')}...`);
    } else {
      console.log(`  ℹ️  No live values yet (games may not have started)`);
    }
  }
  
  // Take screenshot
  await page.screenshot({ 
    path: '/opt/cursor/artifacts/phase0-live-tracking.png',
    fullPage: false
  });
  console.log('\n✓ Screenshot saved to /opt/cursor/artifacts/phase0-live-tracking.png');
  
  if (errors.length > 0) {
    console.error('\n⚠️  Console errors:');
    errors.forEach(err => console.error(`  - ${err}`));
  } else {
    console.log('✓ No console errors');
  }
  
  await browser.close();
  console.log('\n✅ Phase 0 verification complete');
}

testPhase0().catch(console.error);
