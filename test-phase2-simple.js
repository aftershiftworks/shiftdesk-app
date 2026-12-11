// Phase 2 quick test - Verify tabs and best plays
const { chromium } = require('playwright');

async function testPhase2() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  console.log('Step 1: Loading app with demo best plays...');
  await page.goto('http://localhost:8765/?demo=bestplays');
  await page.waitForTimeout(3000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase2-01-best-plays-demo.png', fullPage: true });
  console.log('✓ Best plays demo screenshot');
  
  console.log('\nStep 2: Checking tabs...');
  await page.goto('http://localhost:8765/');
  await page.waitForTimeout(3000);
  
  const liveTab = await page.locator('.tab:has-text("Live")').count();
  const historyTab = await page.locator('.tab:has-text("History")').count();
  console.log(`Live tab: ${liveTab}, History tab: ${historyTab}`);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase2-02-tabs.png' });
  console.log('✓ Tabs screenshot');
  
  if (historyTab > 0) {
    console.log('\nStep 3: Switching to History tab...');
    await page.click('.tab:has-text("History")');
    await page.waitForTimeout(1000);
    
    await page.screenshot({ path: '/opt/cursor/artifacts/phase2-03-history-view.png', fullPage: true });
    console.log('✓ History view screenshot');
  }
  
  console.log('\nStep 4: Checking settings...');
  await page.click('.tab:has-text("Live")');
  await page.waitForTimeout(500);
  
  const settingsBtn = await page.locator('button:has-text("⚙")').count();
  console.log(`Settings button: ${settingsBtn}`);
  
  if (settingsBtn > 0) {
    await page.click('button:has-text("⚙")');
    await page.waitForTimeout(1000);
    
    await page.screenshot({ path: '/opt/cursor/artifacts/phase2-04-settings.png' });
    console.log('✓ Settings screenshot');
  }
  
  await browser.close();
  console.log('\n✅ Phase 2 simple test complete');
}

testPhase2().catch(console.error);
