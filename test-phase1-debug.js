// Phase 1 debug - Check each step
const { chromium } = require('playwright');

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testDebug() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  // Log all console messages
  page.on('console', msg => console.log(`[BROWSER] ${msg.type()}: ${msg.text()}`));
  page.on('pageerror', error => console.error(`[ERROR] ${error}`));
  
  console.log('Loading page...');
  // Use a unique owner each time to avoid PIN conflicts
  const owner = 'zz_test_' + Date.now();
  await page.goto(`http://localhost:8765/?owner=${owner}`);
  await page.evaluate((owner) => {
    localStorage.removeItem(`parlays_pin_${owner}`);
  }, owner);
  await sleep(3000);
  console.log('Using owner:', owner);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/debug-01-initial.png', fullPage: true });
  console.log('✓ Initial screenshot');
  
  // Check what buttons are visible
  const editBtn = await page.locator('button:has-text("Edit")').count();
  const lockBtn = await page.locator('button:has-text("Lock")').count();
  const floatingBtn = await page.locator('.btn-add-card-floating').count();
  
  console.log(`Edit button: ${editBtn}, Lock button: ${lockBtn}, Floating button: ${floatingBtn}`);
  
  if (editBtn === 0) {
    console.log('⚠️  No Edit button found - checking page content');
    const content = await page.locator('body').textContent();
    console.log('Page text:', content.substring(0, 500));
  }
  
  if (editBtn > 0) {
    console.log('\nClicking Edit button...');
    await page.click('button:has-text("Edit")');
    await sleep(2000);
    
    await page.screenshot({ path: '/opt/cursor/artifacts/debug-02-pin-pad.png', fullPage: true });
    console.log('✓ PIN pad screenshot');
    
    // Check PIN pad visibility
    const pinPad = await page.locator('.pin-pad').count();
    console.log(`PIN pad visible: ${pinPad}`);
    
    if (pinPad > 0) {
      console.log('\nEntering PIN...');
      await page.click('button:has-text("1")');
      await page.click('button:has-text("2")');
      await page.click('button:has-text("3")');
      await page.click('button:has-text("4")');
      await sleep(1000);
      
      await page.screenshot({ path: '/opt/cursor/artifacts/debug-03-pin-entered.png', fullPage: true });
      console.log('✓ PIN entered screenshot');
      
      // Check confirm display
      const confirmVisible = await page.locator('#pinConfirm').isVisible();
      console.log(`Confirm display visible: ${confirmVisible}`);
      
      if (confirmVisible) {
        console.log('\nConfirming PIN...');
        await page.click('button:has-text("1")');
        await page.click('button:has-text("2")');
        await page.click('button:has-text("3")');
        await page.click('button:has-text("4")');
        await sleep(500);
        
        await page.screenshot({ path: '/opt/cursor/artifacts/debug-04-pin-confirmed.png', fullPage: true });
        console.log('✓ PIN confirmed screenshot');
        
        console.log('\nSubmitting PIN...');
        await page.click('button:has-text("✓")');
        await sleep(3000);
        
        await page.screenshot({ path: '/opt/cursor/artifacts/debug-05-after-submit.png', fullPage: true });
        console.log('✓ After submit screenshot');
        
        // Check what's visible now
        const editBtn2 = await page.locator('button:has-text("Edit")').count();
        const lockBtn2 = await page.locator('button:has-text("Lock")').count();
        const floatingBtn2 = await page.locator('.btn-add-card-floating').count();
        const errorMsg = await page.locator('.pin-error').textContent().catch(() => '');
        
        console.log(`\nAfter PIN submit:`);
        console.log(`Edit button: ${editBtn2}, Lock button: ${lockBtn2}, Floating button: ${floatingBtn2}`);
        console.log(`Error message: "${errorMsg}"`);
        
        // Check localStorage
        const storedPin = await page.evaluate(() => localStorage.getItem('parlays_pin_zz_test'));
        console.log(`Stored PIN: ${storedPin ? '✓ exists' : '✗ missing'}`);
        
        // Check state
        const stateInfo = await page.evaluate(() => ({
          isEditMode: window.state?.isEditMode,
          pinUnlocked: window.state?.pinUnlocked,
          showPinPad: window.state?.showPinPad
        }));
        console.log(`State:`, stateInfo);
      }
    }
  }
  
  await browser.close();
  console.log('\n✅ Debug test complete');
}

testDebug().catch(console.error);
