const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, devices, expect } = require('@playwright/test');

const base = process.env.CHECKOUT_BASE_URL || 'https://maison-miroir.fr';
(async () => {
  fs.mkdirSync('.qa', { recursive: true });
  const countryGuards = [];
  const product = { id: 'modest-era', name: 'Fixture', category: 'sac', unitPrice: 29.9, quantity: 1 };
  for (const country of ['FR', 'France', 'FRA', 'BE']) {
    // Deliberately absent consent stops validation before stock reservation.
    const response = await fetch(base + '/api/paypal/create-order', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ order: { product, items: [product], customer: {
        firstName: 'Verification', lastName: 'Technique', email: 'verification@example.test', phone: '0600000000',
        street: '1 rue de Verification', city: 'Poissy', zip: '78300', country,
      }, shippingMethodId: 'mondial-relay-point-relais', acceptTerms: false, cgvVersion: 'validation-only' } }),
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error, country === 'BE' ? 'SHIPPING_COUNTRY_UNAVAILABLE' : 'CGV_ACCEPTANCE_REQUIRED');
    countryGuards.push({ country, stoppedAt: body.error });
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, ...(viewport.width === 390 ? { ...devices['iPhone 13'], viewport } : {}) });
      const page = await context.newPage();
      let blockedFinancialRequests = 0;
      // Defense in depth: no reservation, provider order, capture, or email.
      for (const url of ['**/api/paypal/create-order', '**/api/order'])
        await context.route(url, route => { blockedFinancialRequests++; return route.abort(); });
      await page.goto(base + '/product/modest-era', { waitUntil: 'domcontentloaded' });
      const addToCart = page.getByRole('button', { name: 'Ajouter au panier', exact: true });
      // Availability is loaded after hydration. Filling SSR inputs before this
      // point loses their value when React attaches the controlled input.
      await expect(addToCart).toBeEnabled({ timeout: 30000 });
      const reject = page.getByRole('button', { name: 'Tout refuser', exact: true });
      if (await reject.count()) await reject.click();
      await page.locator('input[type="number"]').first().fill('1');
      await addToCart.click();
      await page.locator('.mm-cart-modal[open]').waitFor();
      await page.getByRole('link', { name: 'VOIR LE PANIER', exact: true }).click();
      await page.waitForURL(base + '/panier');
      await page.goto(base + '/checkout', { waitUntil: 'domcontentloaded' });
      const country = page.getByRole('combobox', { name: /Pays de livraison/ });
      assert.equal(await country.inputValue(), 'FR');
      assert.deepEqual(await country.locator('option').evaluateAll(options => options.map(o => o.value)), ['FR']);
      for (const [label, value] of [
        ['Prénom *', 'Verification'], ['Nom *', 'Technique'], ['Email *', 'verification@example.test'],
        ['Téléphone *', '0600000000'], ['Adresse *', '1 rue de Verification'], ['Ville *', 'Poissy'], ['Code postal *', '78300'],
      ]) await page.getByLabel(label, { exact: true }).fill(value);
      const lookup = page.waitForResponse(response => response.url().includes('/api/shipping/mondial-relay/points'));
      await page.getByRole('button', { name: 'Rechercher un Point Relais', exact: true }).click();
      const response = await lookup;
      assert.equal(response.status(), 200);
      const { points } = await response.json();
      assert.ok(points.length && points.every(point => point.proof && point.location.startsWith('FR-')));
      await page.locator('input[name="mondial-relay-point"]').first().check();
      await page.locator('input[type="checkbox"][required]').check();
      await page.locator('.paypal-buttons iframe').first().waitFor({ state: 'visible', timeout: 60000 });
      // Funding buttons are inside PayPal-owned iframes.
      const funding = new Set();
      for (const frame of page.frames()) {
        for (const source of await frame.locator('[data-funding-source]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-funding-source'))).catch(() => [])) funding.add(source);
      }
      assert.ok(funding.has('paypal'), 'PayPal funding unavailable');
      assert.ok(funding.has('card'), 'Card funding unavailable');
      assert.equal(blockedFinancialRequests, 0);
      await page.screenshot({ path: `.qa/shipping-country-${viewport.width}.png`, fullPage: true });
      results.push({ width: viewport.width, country: 'FR', signedRelay: true, funding: [...funding], total: await page.locator('aside').innerText(), financialRequests: blockedFinancialRequests });
      await context.close();
    }
    console.log(JSON.stringify({ passed: true, countryGuards, results, limitation: 'Funding visibility and delivery selection only; no provider approval or capture attempted.' }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
