// Phase 0 verification - Test live tracking with real data
const { chromium } = require('playwright');
const path = require('path');

async function testPhase0() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  console.log('Loading app...');
  const appPath = 'file://' + path.resolve(__dirname, 'parlays/index.html');
  await page.goto(appPath);
  
  // Wait for app to load (wait for loading spinner to disappear)
  await page.waitForFunction(() => {
    const loading = document.querySelector('.loading');
    return !loading || loading.style.display === 'none' || loading.parentElement.id !== 'app';
  }, { timeout: 30000 });
  
  console.log('App loaded, checking content...');
  
  // Check if cards are rendered
  const cardCount = await page.locator('.card').count();
  console.log(`Found ${cardCount} cards`);
  
  if (cardCount === 0) {
    console.log('No cards found - checking for empty state');
    const emptyState = await page.locator('.empty').count();
    if (emptyState > 0) {
      const emptyText = await page.locator('.empty').textContent();
      console.log(`Empty state: ${emptyText}`);
    }
  } else {
    // Check picks
    const pickCount = await page.locator('.pick').count();
    console.log(`Found ${pickCount} picks`);
    
    // Check if headshots are loaded
    const headshotCount = await page.locator('.player-avatar img').count();
    console.log(`Found ${headshotCount} player headshots`);
    
    // Check if hit probabilities vary
    const hitProbs = await page.locator('.hit-probability span:first-child').allTextContents();
    console.log(`Hit probabilities: ${hitProbs.join(', ')}`);
    
    const uniqueProbs = new Set(hitProbs);
    if (uniqueProbs.size === 1 && hitProbs[0] === '50%') {
      console.warn('⚠️  All hit probabilities are 50% - pregame values may not be varying');
    } else {
      console.log('✓ Hit probabilities vary (not flat 50%)');
    }
    
    // Check for live values
    const currentValues = await page.locator('.current-value').allTextContents();
    console.log(`Current values: ${currentValues.join(', ')}`);
    
    // Check for game strips
    const gameStrips = await page.locator('.game-strip').count();
    console.log(`Found ${gameStrips} game strips`);
  }
  
  // Take screenshot
  await page.screenshot({ 
    path: '/opt/cursor/artifacts/phase0-live-tracking.png',
    fullPage: false
  });
  console.log('✓ Screenshot saved to /opt/cursor/artifacts/phase0-live-tracking.png');
  
  // Check console for errors
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  
  // Wait a bit to catch any delayed errors
  await page.waitForTimeout(2000);
  
  if (errors.length > 0) {
    console.error('Console errors found:');
    errors.forEach(err => console.error('  -', err));
  } else {
    console.log('✓ No console errors');
  }
  
  await browser.close();
  console.log('\nPhase 0 verification complete.');
}

testPhase0().catch(console.error);
