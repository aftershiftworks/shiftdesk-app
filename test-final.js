// Final checks - Screenshots and console errors
const { chromium } = require('playwright');

async function finalChecks() {
  const browser = await chromium.launch({ headless: true });
  
  // Mobile screenshot (390px)
  console.log('Capturing mobile screenshot (390px)...');
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const mobilePage = await mobileContext.newPage();
  
  const errors = [];
  mobilePage.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  
  await mobilePage.goto('http://localhost:8765/');
  await mobilePage.waitForTimeout(4000);
  
  await mobilePage.screenshot({ 
    path: '/opt/cursor/artifacts/final-mobile-390px.png',
    fullPage: false 
  });
  console.log('✓ Mobile screenshot saved');
  
  // Desktop screenshot (1200px)
  console.log('\nCapturing desktop screenshot (1200px)...');
  const desktopContext = await browser.newContext({
    viewport: { width: 1200, height: 800 },
    deviceScaleFactor: 2
  });
  const desktopPage = await desktopContext.newPage();
  
  await desktopPage.goto('http://localhost:8765/');
  await desktopPage.waitForTimeout(4000);
  
  await desktopPage.screenshot({ 
    path: '/opt/cursor/artifacts/final-desktop-1200px.png',
    fullPage: false 
  });
  console.log('✓ Desktop screenshot saved');
  
  // Check for console errors
  console.log('\n=== Console Errors ===');
  if (errors.length === 0) {
    console.log('✓ No console errors');
  } else {
    console.log(`⚠️  ${errors.length} console errors found:`);
    errors.slice(0, 5).forEach(err => console.log('  -', err.substring(0, 100)));
  }
  
  await browser.close();
  console.log('\n✅ Final checks complete');
}

finalChecks().catch(console.error);
