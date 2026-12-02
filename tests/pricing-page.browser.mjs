// Run after npm run build: node tests/pricing-page.browser.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4331';
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4331'], { stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 900, 834, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(`${origin}/pricing/`);
    await page.evaluate(() => document.fonts.ready);
    const bodySizes = await page.locator('.pricing__heading > p, .pricing__package-heading > p, .pricing__visit-card > p, .pricing__visit-card li, .pricing__package-card > p:not(.pricing__visits):not(.pricing__saving), .pricing__support article > p:not(.eyebrow), .founding-banner__content > p:not(.eyebrow), .pricing__note, .pricing__rapid-heading > p').evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).fontSize)));
    assert.ok(bodySizes.length > 10);
    assert.ok(bodySizes.every((size) => size >= 16), `body text must be at least 16px at ${width}px: ${bodySizes}`);
    const labelSizes = await page.locator('.pricing__label, .pricing__visits, .pricing__best span, .pricing__best strong, .pricing__saving, .recommended-badge, .founding-banner__status span').evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).fontSize)));
    assert.ok(labelSizes.every((size) => size >= 14), `secondary text must be at least 14px: ${labelSizes}`);
    const founding = page.locator('.founding-banner');
    assert.equal(await founding.getByRole('heading', { name: 'Founding Forge 10', exact: true }).count(), 1);
    assert.match(await founding.innerText(), /only 10 spots available/i);
    assert.equal(await founding.locator('.founding-banner__number').textContent(), '10');
    assert.equal(await page.getByRole('heading', { name: 'Physical Therapy Packages', exact: true }).count(), 1);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://rehabforge.com/pricing/');
    assert.match(await page.locator('meta[name="description"]').getAttribute('content'), /Rapid Reset/);
    assert.equal(await page.locator('script[src*="googletagmanager"]').count(), 0);
    const rapid = page.getByRole('region', { name: 'Rapid Reset Packages', exact: true });
    assert.equal(await rapid.count(), 1);
    assert.deepEqual(await rapid.locator('h3').allTextContents(), ['A La Carte (Single Session)', '4-Visit Rapid Reset Package', '8-Visit Rapid Reset Package']);
    assert.deepEqual(await rapid.locator('.pricing__rapid-price').allTextContents(), ['$115', '$420', '$760']);
    assert.match(await rapid.innerText(), /Fast tracked, high yield symptom management designed to keep you moving\./);
    assert.match(await rapid.innerText(), /\(Note: Does not include comprehensive movement screenings or corrective exercise programming\)\./);
    assert.equal(await page.locator('.pricing__packages .pricing__package-top > p').allTextContents().then((prices) => prices.join(', ')), '$700, $1,000, $1,300');
    const pt = await page.locator('.pricing__main > .section-shell > .pricing__packages').boundingBox();
    const rapidBounds = await rapid.boundingBox();
    assert.ok(rapidBounds.y >= pt.y + pt.height);
    const benefit = page.getByRole('complementary', { name: 'Redshed Crossfit Member Benefit' });
    assert.equal(await benefit.count(), 1);
    assert.equal(await benefit.locator('p').innerText(), 'Redshed Crossfit members receive 5% off Physical Therapy Packages. This discount does not apply to Rapid Reset packages or individual visits.');
    const benefitBounds = await benefit.boundingBox();
    const guidanceBounds = await page.locator('.pricing__support').boundingBox();
    assert.ok(benefitBounds.y >= rapidBounds.y + rapidBounds.height);
    assert.ok(guidanceBounds.y >= benefitBounds.y + benefitBounds.height);
    for (const [name, previous, next] of [
      [/knee mobilization/i, page.locator('.pricing__summary'), page.getByRole('heading', { name: 'Physical Therapy Packages', exact: true })],
      [/dry needling/i, rapid, benefit],
    ]) {
      const photo = page.getByRole('img', { name });
      assert.equal(await photo.count(), 1, `one accessible ${name} photo`);
      await photo.scrollIntoViewIfNeeded();
      const [bounds, before, after] = await Promise.all([photo.boundingBox(), previous.boundingBox(), next.boundingBox()]);
      assert.ok(bounds.y >= before.y + before.height && bounds.y + bounds.height <= after.y, `${name} photo is in the intended position at ${width}px`);
      await photo.evaluate(image => image.decode());
    }
    await page.addScriptTag({ content: readFileSync('node_modules/axe-core/axe.min.js', 'utf8') });
    const audit = await page.evaluate(async () => (await window.axe.run({ include: ['.pricing__rapid-reset', '.pricing__member-benefit'] })).violations);
    assert.deepEqual(audit.map(({ id }) => id), [], `Rapid Reset accessibility at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `page overflow at ${width}px`);
    await benefit.screenshot({ path: `/tmp/forge-member-benefit-${width}.png` });
    await page.screenshot({ path: `/tmp/forge-pricing-${width}.png`, fullPage: true });
    console.log(`Pricing page verified at ${width}px`);
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
