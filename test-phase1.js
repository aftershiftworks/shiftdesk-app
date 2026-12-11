// Phase 1 verification - Edit mode testing with zz_test owner
const { chromium } = require('playwright');

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testPhase1() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  
  // Use timestamped test owner to ensure clean state
  const owner = `zz_test_${Date.now()}`;
  console.log(`Testing with owner: ${owner}`);
  await page.goto(`http://localhost:8765/?owner=${owner}`);
  
  // Clear localStorage for this owner
  await page.evaluate((owner) => {
    localStorage.removeItem(`parlays_pin_${owner}`);
  }, owner);
  
  // Wait for page to load
  await sleep(3000);
  
  console.log('Step 1: Opening edit mode and creating PIN...');
  await page.click('button:has-text("Edit")');
  await sleep(1000);
  
  // Enter PIN: 1234
  await page.click('button:has-text("1")');
  await page.click('button:has-text("2")');
  await page.click('button:has-text("3")');
  await page.click('button:has-text("4")');
  await sleep(500);
  
  // Confirm PIN
  await page.click('button:has-text("1")');
  await page.click('button:has-text("2")');
  await page.click('button:has-text("3")');
  await page.click('button:has-text("4")');
  await page.click('button:has-text("✓")');
  await sleep(1000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-01-pin-created.png' });
  console.log('✓ PIN created');
  
  console.log('\nStep 2: Adding a card with 2 picks (NBA + Tennis)...');
  await page.click('.btn-add-card-floating');
  await sleep(500);
  
  // Fill card details
  await page.fill('#cardLabel', 'Test Card');
  await page.fill('#cardStake', '10');
  await page.fill('#cardMultiplier', '5');
  await sleep(300);
  
  // First pick - NBA
  await page.fill('.pick-player[data-index="0"]', 'LeBron James');
  await page.fill('.pick-line[data-index="0"]', '25.5');
  await sleep(300);
  
  // Add second pick
  await page.click('.btn-add-pick');
  await sleep(300);
  
  // Second pick - Tennis
  await page.selectOption('.pick-sport[data-index="1"]', 'Tennis');
  await sleep(200);
  await page.fill('.pick-player[data-index="1"]', 'Novak Djokovic');
  await page.selectOption('.pick-stat[data-index="1"]', 'Custom');
  await page.fill('.pick-line[data-index="1"]', '2.5');
  await sleep(300);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-02-card-form-filled.png' });
  console.log('✓ Card form filled');
  
  // Save card
  await page.click('button:has-text("Save Card")');
  await sleep(2000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-03-card-added.png' });
  console.log('✓ Card added');
  
  console.log('\nStep 3: Editing the card (changing line)...');
  await page.click('.btn-icon[title="Edit"]');
  await sleep(500);
  
  // Change LeBron's line
  await page.fill('.pick-line[data-index="0"]', '27.5');
  await sleep(300);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-04-line-edited.png' });
  console.log('✓ Line edited');
  
  await page.click('button:has-text("Save Card")');
  await sleep(2000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-05-card-updated.png' });
  console.log('✓ Card updated');
  
  console.log('\nStep 4: Removing a pick...');
  await page.click('.btn-icon[title="Edit"]');
  await sleep(500);
  
  // Remove second pick (Tennis)
  await page.click('.btn-remove-pick[onclick="removePickRow(1)"]');
  await sleep(300);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-06-pick-removed.png' });
  console.log('✓ Pick removed');
  
  await page.click('button:has-text("Save Card")');
  await sleep(2000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-07-card-with-one-pick.png' });
  console.log('✓ Card saved with one pick');
  
  console.log('\nStep 5: Deleting the card...');
  
  // Set up dialog handler before clicking
  page.once('dialog', async dialog => {
    console.log('Confirming deletion...');
    await dialog.accept();
  });
  
  await page.click('.btn-icon[title="Delete"]');
  await sleep(2000);
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-08-card-deleted.png' });
  console.log('✓ Card deleted');
  
  console.log('\nStep 6: Verifying no zz_test cards remain...');
  await sleep(1000);
  
  // Check if empty state is shown
  const emptyState = await page.locator('.empty').count();
  if (emptyState > 0) {
    console.log('✓ No cards remain (empty state shown)');
  } else {
    const cardCount = await page.locator('.card').count();
    console.error(`⚠️  ${cardCount} card(s) still exist!`);
  }
  
  await page.screenshot({ path: '/opt/cursor/artifacts/phase1-09-final-state.png' });
  
  await browser.close();
  console.log('\n✅ Phase 1 test complete');
}

testPhase1().catch(console.error);
