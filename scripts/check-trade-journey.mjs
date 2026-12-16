// This run creates independent people and real offers in a disposable local database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const { chromium } = await import(process.env.IF_PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.IF_JOURNEY_URL || 'http://127.0.0.1:4817');
if (!['127.0.0.1', 'localhost'].includes(base.hostname)) throw Error('Use a disposable local database.');
const artifacts = path.resolve('scratch', 'journey-e2e', randomUUID());
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const notes = [];
const roomName = 'Stationery exchange ' + randomUUID().slice(0, 8);

async function participant(width, reducedMotion = 'reduce') {
  const context = await browser.newContext({ viewport: { width, height: 880 }, reducedMotion });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => errors.push(error.message));
  return page;
}
const go = (page, route) => page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
async function api(page, endpoint) {
  return page.evaluate(async endpoint => {
    const response = await fetch('/api/' + endpoint);
    if (!response.ok) throw Error(endpoint + ' read failed ' + response.status);
    return response.json();
  }, endpoint);
}
async function visibleFit(page) {
  const target = link(page, 'Review Fit').first();
  await target.waitFor();
  return target;
}
async function publish(page, give, quantity, receive, minimum, review = true) {
  await page.getByLabel('I can give, item or currency 1', { exact: true }).fill(give);
  await page.getByLabel('I can give, quantity 1', { exact: true }).fill(String(quantity));
  await page.getByLabel('I want in return, item or currency 1', { exact: true }).fill(receive);
  await page.getByLabel('I want in return, quantity 1', { exact: true }).fill(String(minimum));
  if (review) {
    await button(page, 'Review offer').click();
    await button(page, 'Publish offer').click();
    await page.waitForURL(url => url.hash.includes('posted='));
  }
}
async function capture(page, name) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' page overflows');
  await page.screenshot({ path: path.join(artifacts, name + '.png'), fullPage: true });
}
try {
  const buyer = await participant(1366, 'no-preference');
  const seller = await participant(390);
  const observer = await participant(320);
  let acceptSession;
  const gate = new Promise(resolve => { acceptSession = resolve; });
  await buyer.route('**/api/session', async route => { await gate; await route.continue(); });
  await go(buyer, '/');
  const entrance = buyer.getByRole('dialog', { name: 'I’m In If opening' });
  await entrance.waitFor();
  assert.equal(await buyer.getByText('Skip opening', { exact: true }).count(), 0);
  await capture(buyer, 'first-visit');
  acceptSession();
  await entrance.waitFor({ state: 'hidden' });
  await buyer.unroute('**/api/session');
  await buyer.locator('main h1').waitFor();
  await buyer.getByRole('button', { name: /replay opening/i }).first().click();
  await entrance.waitFor();
  await buyer.keyboard.press('Escape');
  await entrance.waitFor({ state: 'hidden' });
  await buyer.reload({ waitUntil: 'domcontentloaded' });
  await buyer.locator('main h1').waitFor();
  assert.equal(await entrance.count(), 0);
  assert.match((await buyer.request.get(new URL('/assets/if-mark.svg', base).href)).headers()['content-type'], /image\/svg/);
  await button(buyer, 'Add Sam’s offer').click();
  await buyer.locator('.fit-flare:not([hidden])').first().waitFor();
  await button(buyer, 'Reset example').click();
  await capture(buyer, 'home-desktop');
  await go(seller, '/');
  await seller.locator('main h1').waitFor();
  await capture(seller, 'home-mobile');
  notes.push('Cold opening before session, replay, Escape, refresh, reduced motion, favicon.');
  await go(buyer, '/#new-if');
  await publish(buyer, 'notebooks', 3, 'pen', 1, false);
  await button(buyer, 'Choose a room').click();
  await link(buyer, 'Create a room').first().click();
  await buyer.getByLabel('Room name', { exact: true }).fill(roomName);
  await button(buyer, 'Create room and review offer').click();
  await button(buyer, 'Publish offer').click();
  await buyer.waitForURL(url => url.hash.includes('posted='));
  const room = new URL(buyer.url()).hash.split('/')[1].split('?')[0];
  await capture(buyer, 'offer-published');
  await go(buyer, '/#me');
  await buyer.getByRole('heading', { name: 'My trades', exact: true }).waitFor();
  await go(seller, '/#rooms');
  await seller.getByRole('searchbox').fill(roomName);
  await seller.getByRole('link').filter({ has: seller.getByRole('heading', { name: roomName, exact: true }) }).click();
  await link(seller, 'Make an offer').first().click();
  await publish(seller, 'pen', 1, 'notebooks', 3);
  const delivered = await visibleFit(buyer);
  const fitUrl = await delivered.getAttribute('href');
  const fitId = decodeURIComponent(fitUrl.split('/').at(-1));
  await delivered.click();
  await button(buyer, 'Approve exact transfers').click();
  await go(seller, '/#me');
  await (await visibleFit(seller)).click();
  await button(seller, 'Approve exact transfers').click();
  const confirm = 'Confirm my exchange is complete';
  await button(buyer, confirm).waitFor();
  await capture(buyer, 'agreement-desktop');
  await capture(seller, 'agreement-mobile');
  await button(buyer, confirm).click();
  const endpoint = 'fiber?agreement=' + encodeURIComponent(fitId);
  await buyer.waitForFunction(async endpoint => (await (await fetch('/api/' + endpoint)).json()).agreement?.handovers === 1, endpoint);
  assert.equal((await api(buyer, endpoint)).agreement.completed, false);
  await button(seller, confirm).click();
  await buyer.waitForFunction(async endpoint => (await (await fetch('/api/' + endpoint)).json()).agreement?.completed, endpoint);
  assert.equal((await api(buyer, endpoint)).agreement.legs.length, 0);
  await buyer.reload({ waitUntil: 'domcontentloaded' });
  await buyer.getByText(/Exchange complete/i).first().waitFor();
  await capture(buyer, 'complete-desktop');
  await go(buyer, '/#me');
  await buyer.locator('main h1').waitFor();
  assert.equal((await api(buyer, 'trade-inbox')).total, 0);
  await buyer.getByRole('link', { name: /History/i }).first().click();
  await buyer.getByRole('link', { name: /View agreement|View receipt|Open agreement|Open trade/i }).first().waitFor();
  await capture(buyer, 'history-desktop');
  await go(observer, '/#me');
  await observer.locator('main h1').waitFor();
  assert.equal((await api(observer, 'trade-inbox')).total, 0);
  const outsider = await observer.evaluate(async endpoint => (await fetch('/api/' + endpoint)).status, endpoint);
  assert.equal(outsider, 403);
  await capture(observer, 'my-trades-320');
  notes.push('Independent sessions, creation with preserved draft, room discovery, live Fit delivery, separate approvals, two handovers, zero fee, refresh, history, outsider privacy.');
  console.log(JSON.stringify({ notes, room, artifacts, errors }));
  assert.deepEqual(errors, []);
} catch (error) {
  for (const [index, context] of browser.contexts().entries()) {
    const page = context.pages()[0];
    if (!page) continue;
    console.error('Browser', index, new URL(page.url()).hash, (await page.locator('body').innerText().catch(() => '')).slice(-2800));
    await page.screenshot({ path: path.join(artifacts, 'stopped-' + index + '.png') }).catch(() => {});
  }
  console.error({ artifacts, notes, errors });
  throw error;
} finally { await browser.close(); }
