import { chromium } from 'playwright';
import { parseEnv } from 'node:util';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const env = parseEnv(await fs.readFile(new URL('../../server/.env', import.meta.url), 'utf8'));
const base = 'http://localhost:4000';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const noOverflow = async (label) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, label);
try {
  assert.equal((await context.request.post(`${base}/api/auth/login`, { data: { username: env.USER_NAME, password: env.PASSWORD } })).status(), 200);
  const { tables } = await (await context.request.get(`${base}/api/catalog?all=1`)).json();
  const bronze = tables.find((t) => t.id === 'DWH_LH.orion.bronze_orion_operatorslist');
  const silver = tables.find((t) => t.id === 'DWH_WH.orion.silver_orion_operatorslist');
  const historical = tables.find((t) => t.id === 'DWH_WH.api.vw_orion_operatorslist');
  assert.equal(bronze.dataLayer.stage, 'Bronze');
  assert.equal(silver.dataLayer.stage, 'Silver');
  assert.equal(historical.dataLayer.stage, null);
  assert.ok(tables.every((t) => t.dataLayer && t.dataLayer.detail));

  await page.goto(`${base}/data?scope=all&all=1&q=orion%20operatorslist`);
  await page.locator('.source-card').filter({ hasText: 'Bronze · Raw' }).first().waitFor();
  assert.ok(await page.locator('.source-card').filter({ hasText: 'Silver · Cleaned' }).count());
  assert.ok(await page.locator('.source-card').filter({ hasText: 'Layer unconfirmed' }).count());
  const historicalCard = page.locator('.source-card').filter({ has: page.getByRole('link', { name: historical.label, exact: true }) });
  await historicalCard.getByText('Source identity & layer evidence', { exact: true }).click();
  await historicalCard.getByText(/No explicit Bronze, Silver or Gold naming was found/).waitFor();
  await noOverflow('Catalog desktop');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '../artifacts/data-layers-catalog.png', fullPage: true });
  for (const layer of ['Bronze', 'Silver', 'Unknown', 'Gold']) {
    await page.getByRole('combobox', { name: 'Data layer' }).selectOption(layer);
    const expected = layer === 'Unknown' ? 'Layer unconfirmed' : `${layer} ·`;
    for (const badge of await page.locator('.source-card .layer').allTextContents()) assert.ok(badge.startsWith(expected));
  }
  await page.getByRole('combobox', { name: 'Data layer' }).selectOption('Bronze');
  await page.getByRole('button', { name: 'Technical details', exact: true }).click();
  await page.getByRole('columnheader', { name: 'Data layer', exact: true }).waitFor();
  assert.ok((await page.locator('table.list tbody .layer').allTextContents()).every((text) => text === 'Bronze · Raw'));

  await page.goto(`${base}/health?layer=Silver`);
  await page.getByRole('columnheader', { name: 'Data layer', exact: true }).waitFor();
  await page.locator('table.list tbody .layer').first().waitFor();
  assert.ok((await page.locator('table.list tbody .layer').allTextContents()).every((text) => text === 'Silver · Cleaned'));
  await page.getByRole('textbox', { name: 'Search source health' }).fill('orion operator');
  await page.locator('table.list tbody tr').filter({ hasText: 'Orion Operator list' }).waitFor();
  await noOverflow('Health desktop');
  await page.screenshot({ path: '../artifacts/data-layers-health.png', fullPage: true });

  await page.goto(`${base}/data/${encodeURIComponent(bronze.id)}?tab=preview`);
  await page.locator('.source-layer-evidence').getByText(/Inferred from source name/).waitFor();
  assert.ok(await page.locator('.source-layer-evidence').getByText(bronze.id, { exact: true }).count());
  await page.locator('.table-wrap table').waitFor({ timeout: 120000 });

  const { reports } = await (await context.request.get(`${base}/api/reports`)).json();
  const roster = reports.find((r) => r.title === 'Operator Roster');
  assert.equal(roster.freshness.sources.find((s) => s.id === bronze.id).dataLayer.stage, 'Bronze');
  const report = await (await context.request.get(`${base}/api/reports/${roster.id}`)).json();
  const spec = report.tiles.find((t) => !t.error).spec;
  const response = await context.request.post(`${base}/api/query`, { data: { spec }, timeout: 120000 });
  assert.equal(response.status(), 200);
  const result = await response.json();
  assert.equal(result.sources.find((s) => s.id === bronze.id).dataLayer.stage, 'Bronze');

  await page.goto(`${base}/reports/${roster.id}`);
  await page.getByRole('heading', { name: roster.title, exact: true }).waitFor();
  await page.locator('.tile .source-layers .layer').first().waitFor({ timeout: 120000 });
  assert.ok((await page.locator('.tile .source-layers .layer').allTextContents()).every((text) => text === 'Bronze · Raw'));

  // Simulate a joined result to check presentation independently of warehouse row values.
  await page.route('**/api/query', async (route) => {
    await route.fulfill({ json: { columns: [{ key: 'm0', label: 'Records', role: 'measure', kind: 'number' }], rows: [{ m0: 1 }], truncated: false, sources: [bronze, silver] } });
  });
  const mixed = { table: bronze.id, joins: [{ table: silver.id, on: [{ left: 't0.id', right: 'operator_id' }] }], measures: [{ agg: 'count' }] };
  await page.goto(`${base}/explore?q=${Buffer.from(JSON.stringify(mixed)).toString('base64url')}&chart=table`);
  await page.locator('.source-layers .layer.bronze').first().waitFor();
  await page.locator('.source-layers .layer.silver').first().waitFor();
  await noOverflow('Mixed-source Analytics desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow('Mixed-source Analytics mobile');
  await page.unroute('**/api/query');

  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/data?scope=all&all=1&q=orion%20operatorslist', '/health?layer=Bronze', '/reports', '/explore']) {
    await page.goto(`${base}${path}`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.waitForTimeout(350);
    await noOverflow(`Mobile ${path}`);
  }
  await page.goto(`${base}/data?scope=all&all=1&q=orion%20operatorslist`);
  await page.locator('.source-card').first().waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '../artifacts/data-layers-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, checks: ['source metadata and unknown views', 'visible catalog badges and evidence', 'all layer filters', 'health layer column', 'table detail provenance', 'live report query provenance', 'mixed-source UI', 'desktop and mobile layout', 'no browser errors'] }));
} finally { await browser.close(); }
