// Checks for the real-time 3D pergola (LamellaDemo + inquiry preview) and its SVG fallback.
// Usage: DIST=<build dir> [SHOTS=<dir>] node tests/pergola3d.spec.cjs
// WebGL runs in software (SwiftShader) here; a second browser context has WebGL switched off.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = '/Outplay_website/';
const DIST = path.resolve(process.env.DIST || path.join(__dirname, '..', 'dist'));
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
};
let passed = 0;
const failures = [];
function check(cond, msg) {
  if (cond) passed++;
  else failures.push(msg);
  console.log(`${cond ? '  ok ' : '  FAIL'} ${msg}`);
}
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(BASE)) { res.writeHead(404); return res.end(); }
  let f = path.join(DIST, p.slice(BASE.length));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// counts WebGL draw calls, so "render on demand" can be checked
const COUNT_DRAWS = () => {
  window.__draws = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = C.prototype[fn];
      if (!orig) continue;
      C.prototype[fn] = function (...a) {
        window.__draws++;
        return orig.apply(this, a);
      };
    }
  }
};
const NO_WEBGL = () => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    return /webgl/i.test(type) ? null : orig.call(this, type, ...a);
  };
};

server.listen(0, async () => {
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const newPage = async (opts = {}, init = []) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    for (const fn of init) await ctx.addInitScript(fn);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${page.url()} pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text()) && errors.push(`${page.url()} console: ${m.text()}`));
    const chunks = [];
    page.on('request', (r) => /\/engine\.[\w-]+\.js$/.test(r.url()) && chunks.push(r.url()));
    return { ctx, page, chunks };
  };
  const shot = (loc) => loc.screenshot();
  const same = (a, b) => Buffer.compare(a, b) === 0;
  const draws = (page) => page.evaluate(() => window.__draws);
  const save = async (loc, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await loc.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  };

  try {
    console.log('\n1. Home: lamella demo in 3D');
    let { ctx, page, chunks } = await newPage({}, [COUNT_DRAWS]);
    await page.goto(`${origin}${BASE}`, { waitUntil: 'networkidle' });
    const demo = page.locator('#home-lamella');
    check(chunks.length === 0, 'the 3D chunk is not loaded before the demo comes near');
    const stageH0 = await demo.locator('.lam-stage').evaluate((el) => el.getBoundingClientRect().height);
    await demo.scrollIntoViewIfNeeded();
    await page.waitForSelector('#home-lamella.is-3d', { timeout: 30000 });
    check(chunks.length === 1, `3D chunk loaded once, by dynamic import (${chunks.length})`);
    const stageH1 = await demo.locator('.lam-stage').evaluate((el) => el.getBoundingClientRect().height);
    check(Math.abs(stageH0 - stageH1) < 1, `no layout shift when the 3D view arrives (${stageH0} → ${stageH1})`);
    const canvas = demo.locator('[data-lam-canvas]');
    check(await canvas.isVisible(), '3D canvas visible');
    check((await demo.locator('[data-lam-svg]').getAttribute('aria-hidden')) === 'true', 'SVG fallback hidden from AT once 3D is on');
    check((await canvas.evaluate((el) => getComputedStyle(el).touchAction)) === 'pan-y', 'canvas leaves vertical scrolling to the page (pan-y)');
    check(await demo.locator('[data-lam-rotate="-1"]').isVisible() && await demo.locator('[data-lam-rotate="1"]').isVisible(), 'rotate buttons shown');
    check(((await demo.locator('[data-lam-rotate="1"]').getAttribute('aria-label')) || '').length > 4, 'rotate buttons are labelled');
    const box = await canvas.boundingBox();
    check(box.width > 800 && box.height > 450, `scene is large on desktop (${Math.round(box.width)}×${Math.round(box.height)})`);
    await page.waitForTimeout(1500);
    const idle0 = await draws(page);
    await page.waitForTimeout(1200);
    check((await draws(page)) === idle0, 'no render loop while idle');
    const a60 = await shot(canvas);
    await save(canvas, 'home-60');
    await demo.locator('[data-mode-btn="rain"]').click();
    check((await demo.locator('[data-mode-btn="rain"]').getAttribute('aria-checked')) === 'true', 'rain mode selected');
    check((await demo.locator('[data-deg]').textContent()).trim() === '0°', 'readout 0° in the rain');
    await page.waitForTimeout(2200);
    const r0 = await draws(page);
    await page.waitForTimeout(600);
    check((await draws(page)) > r0, 'rain animates (frames keep coming)');
    const rain = await shot(canvas);
    await save(canvas, 'home-rain');
    check(!same(a60, rain), 'rain changes the picture');
    await demo.locator('[data-range]').fill('120');
    check((await demo.locator('[data-deg]').textContent()).trim() === '120°', 'slider drives the readout (120°)');
    check((await demo.locator('[data-mode-btn="open"]').getAttribute('aria-checked')) === 'true', 'slider at 120° selects "fully open"');
    await page.waitForTimeout(400);
    const a120 = await shot(canvas);
    await save(canvas, 'home-120');
    check(!same(a120, rain) && !same(a120, a60), 'slider turns the lamellas at once');
    await demo.locator('[data-range]').fill('0');
    await page.waitForTimeout(400);
    const a0 = await shot(canvas);
    check(!same(a0, a120), 'stripes of light change between 0° and 120°');
    await demo.locator('[data-lam-rotate="1"]').click();
    await page.waitForTimeout(1500);
    check(!same(await shot(canvas), a0), 'rotate button turns the view');
    // drag horizontally
    const cb = await canvas.boundingBox();
    const before = await shot(canvas);
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.width / 2 - 200, cb.y + cb.height / 2, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
    check(!same(await shot(canvas), before), 'dragging turns the view');
    await ctx.close();

    console.log('\n2. Product pages: Balance has no "open sky", Infinity retracts');
    ({ ctx, page, chunks } = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }));
    await page.goto(`${origin}${BASE}products/bioclimatic-pergolas/balance/`, { waitUntil: 'networkidle' });
    check(!(await page.locator('#balance-lamella [data-mode-btn="sky"]').isVisible()), 'Balance: "open sky" hidden');
    await page.goto(`${origin}${BASE}en/products/bioclimatic-pergolas/infinity/`, { waitUntil: 'networkidle' });
    const inf = page.locator('#infinity-lamella');
    await inf.scrollIntoViewIfNeeded();
    await page.waitForSelector('#infinity-lamella.is-3d', { timeout: 30000 });
    check((await inf.locator('[data-mode-btn="sky"]').getAttribute('aria-checked')) === 'true', 'Infinity starts on "open sky"');
    const stage = await inf.locator('.lam-stage').boundingBox();
    const controlsEnd = await inf.locator('.lam-modes').boundingBox();
    check(stage.width <= 390 && stage.height > 250, `phone: scene fits the width (${Math.round(stage.width)}×${Math.round(stage.height)})`);
    check(controlsEnd.y + controlsEnd.height - stage.y < 844 * 1.05, `phone: scene + controls within about one screen (${Math.round(controlsEnd.y + controlsEnd.height - stage.y)}px)`);
    check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone: no horizontal scroll');
    const sky = await shot(inf.locator('canvas'));
    await save(inf.locator('canvas'), 'infinity-sky-390');
    await inf.locator('[data-mode-btn="air"]').click();
    await page.waitForTimeout(2600);
    check(!same(sky, await shot(inf.locator('canvas'))), 'leaving "open sky" spreads the lamellas again');
    await ctx.close();

    console.log('\n3. Reduced motion: no animation, no rain loop');
    ({ ctx, page } = await newPage({ reducedMotion: 'reduce' }, [COUNT_DRAWS]));
    await page.goto(`${origin}${BASE}`, { waitUntil: 'networkidle' });
    await page.locator('#home-lamella').scrollIntoViewIfNeeded();
    await page.waitForSelector('#home-lamella.is-3d', { timeout: 30000 });
    await page.locator('#home-lamella [data-mode-btn="rain"]').click();
    await page.waitForTimeout(500);
    const rm0 = await draws(page);
    await page.waitForTimeout(800);
    check((await draws(page)) === rm0, 'reduced motion: the state changes at once and nothing keeps animating');
    await ctx.close();

    console.log('\n4. Inquiry preview (pergolas)');
    ({ ctx, page, chunks } = await newPage());
    await page.goto(`${origin}${BASE}contact/?product=balance#inquiry`, { waitUntil: 'networkidle' });
    const F = '#inquiry-form';
    const boardH0 = await page.locator(`${F} [data-iq-board]`).evaluate((el) => el.getBoundingClientRect().height);
    await page.locator(`${F} [data-iq-board]`).scrollIntoViewIfNeeded();
    await page.waitForSelector(`${F}[data-iq3d-ready]`, { timeout: 30000 });
    const boardH1 = await page.locator(`${F} [data-iq-board]`).evaluate((el) => el.getBoundingClientRect().height);
    check(Math.abs(boardH0 - boardH1) < 1, `no layout shift when the 3D preview arrives (${boardH0} → ${boardH1})`);
    const c3 = page.locator(`${F} [data-iq-canvas]`);
    check(await c3.isVisible(), '3D preview is the default for a pergola');
    check(await page.locator(`${F} [data-iq-viewswitch]`).isVisible(), '3D / Drawing switch shown');
    check((await page.locator(`${F} [data-iq-view="3d"]`).getAttribute('aria-pressed')) === 'true', '"3D" pressed');
    check(!(await page.locator(`${F} [data-iq-svg]`).isVisible()), 'plan drawing hidden behind the switch');
    await page.click(`${F} [data-iq-view="plan"]`);
    check(await page.locator(`${F} [data-iq-svg]`).isVisible() && !(await c3.isVisible()), '"Drawing" brings back the plan');
    check((await page.locator(`${F} [data-iq-view="plan"]`).getAttribute('aria-pressed')) === 'true', '"Drawing" pressed');
    check((await page.locator(`${F} [data-iq-svg] text`).count()) >= 4, 'plan keeps its dimension labels');
    await page.click(`${F} [data-iq-view="3d"]`);
    check(await c3.isVisible(), 'back to 3D');
    await page.waitForTimeout(800);
    const w4 = await shot(c3);
    await page.fill('#inquiry-form-pergola-width', '7');
    await page.locator('#inquiry-form-pergola-width').blur();
    await page.waitForTimeout(800);
    const w7 = await shot(c3);
    check(!same(w4, w7), 'model follows the width');
    await page.fill('#inquiry-form-pergola-width', '50');
    check(await page.locator(`${F} [data-iq-preview]`).evaluate((el) => el.classList.contains('is-stale')), 'invalid size dims the model too');
    await page.waitForTimeout(400);
    check(Number(await c3.evaluate((el) => getComputedStyle(el).opacity)) < 0.5, 'stale model is dimmed');
    await page.fill('#inquiry-form-pergola-width', '5');
    await page.locator('#inquiry-form-pergola-width').blur();
    await page.click(`${F} [data-iq-next]`);
    await page.waitForTimeout(500);
    const side = page.locator(`${F} [data-iq-s2-side]`);
    check(await side.isVisible() && (await side.locator('[data-iq-canvas]').count()) === 1, 'step 2: the preview moves next to the options');
    const sb = await side.boundingBox();
    const ob = await page.locator(`${F} [data-family-block="pergola"]`).boundingBox();
    check(sb.x > ob.x + ob.width - 1, 'desktop: preview sits beside the options');
    check((await side.evaluate((el) => getComputedStyle(el).position)) === 'sticky', 'desktop: preview is sticky in step 2');
    await page.waitForTimeout(600);
    const lam = await shot(side.locator('canvas'));
    await save(side.locator('canvas'), 'inquiry-lamellas');
    await page.locator(`${F} label.chip:has(input[name="opt.pergola.roofType"][value="glass"])`).click();
    await page.waitForTimeout(800);
    const glass = await shot(side.locator('canvas'));
    await save(side.locator('canvas'), 'inquiry-glass');
    check(!same(lam, glass), 'roof type changes the model');
    await page.locator(`${F} label.chip:has(input[name="opt.pergola.mounting"][value="freestanding"])`).click();
    await page.waitForTimeout(800);
    const free = await shot(side.locator('canvas'));
    check(!same(glass, free), 'mounting changes the model');
    await page.locator(`${F} label.chip:has(input[name="opt.pergola.extras"][value="zip"])`).click();
    await page.waitForTimeout(800);
    const zip = await shot(side.locator('canvas'));
    check(!same(free, zip), 'extras change the model');
    check((await page.locator(`${F} [data-iq-swatch]`).count()) === 6, 'six RAL swatches above the colour field');
    await page.click(`${F} [data-iq-swatch][data-code="9016"]`);
    check((await page.inputValue('#inquiry-form-pergola-colour')) === 'RAL 9016 бяло', 'swatch fills the colour field');
    check((await page.locator(`${F} [data-iq-swatch][data-code="9016"]`).getAttribute('aria-pressed')) === 'true', 'chosen swatch is pressed');
    await page.waitForTimeout(800);
    const white = await shot(side.locator('canvas'));
    await save(side.locator('canvas'), 'inquiry-white');
    check(!same(zip, white), 'colour recolours the model');
    await page.fill('#inquiry-form-pergola-colour', 'RAL 7016, матов');
    check((await page.locator(`${F} [data-iq-swatch][data-code="7016"]`).getAttribute('aria-pressed')) === 'true' &&
      (await page.locator(`${F} [data-iq-swatch][data-code="9016"]`).getAttribute('aria-pressed')) === 'false', 'typed RAL code marks its swatch');
    await page.fill('#inquiry-form-pergola-colour', 'RAL 3004');
    check((await page.locator(`${F} [data-iq-swatch][aria-pressed="true"]`).count()) === 0, 'any other RAL code can be typed');
    await page.click(`${F} [data-iq-back]`);
    await page.waitForTimeout(300);
    check((await page.locator(`${F} section[data-step="1"] [data-iq-canvas]`).count()) === 1, 'back in step 1 the preview returns');
    await page.selectOption('#inquiry-form-product', 'vertical-zip');
    check(!(await page.locator(`${F} [data-iq-viewswitch]`).isVisible()) && !(await c3.isVisible()), 'other families: no 3D, no switch');
    check(await page.locator(`${F} [data-iq-svg]`).isVisible(), 'other families keep the drawing');
    await page.selectOption('#inquiry-form-product', 'curved');
    check(await c3.isVisible(), 'pergola again: 3D again');
    await ctx.close();

    ({ ctx, page } = await newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }));
    await page.goto(`${origin}${BASE}contact/?product=infinity#inquiry`, { waitUntil: 'networkidle' });
    await page.locator(`${F} [data-iq-board]`).scrollIntoViewIfNeeded();
    await page.waitForSelector(`${F}[data-iq3d-ready]`, { timeout: 30000 });
    const pb = await page.locator(`${F} [data-iq-canvas]`).boundingBox();
    check(pb.width <= 390 && pb.height > 200, `phone: 3D preview fits (${Math.round(pb.width)}×${Math.round(pb.height)})`);
    check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone: no horizontal scroll on the form');
    await save(page.locator(`${F} [data-iq-preview]`), 'inquiry-390');
    // step 2 on a phone: the view stays pinned while options are chosen and leaves with them
    await page.locator(`${F} [data-iq-next]`).click();
    await page.waitForTimeout(700);
    const pinned = async (sel, at) => {
      await page.locator(`${F} ${sel}`).first().evaluate((el, k) => {
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - innerHeight * k);
      }, at);
      await page.waitForTimeout(600);
      return page.locator(`${F} [data-iq-s2-side]`).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      });
    };
    const atColour = await pinned('[data-iq-swatches]', 0.6);
    check(atColour.top >= -1 && atColour.bottom < 844 * 0.45, `phone: model stays in view at the colour field (${Math.round(atColour.top)}–${Math.round(atColour.bottom)})`);
    const atMessage = await pinned('textarea', 0.4);
    check(atMessage.bottom <= 1, `phone: model is gone at the message field (${Math.round(atMessage.bottom)})`);
    await ctx.close();

    console.log('\n5. Without WebGL the drawings stay');
    ({ ctx, page, chunks } = await newPage({}, [NO_WEBGL]));
    await page.goto(`${origin}${BASE}`, { waitUntil: 'networkidle' });
    await page.locator('#home-lamella').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    check(!(await page.locator('#home-lamella').evaluate((el) => el.classList.contains('is-3d'))), 'no WebGL: demo stays 2D');
    check(await page.locator('#home-lamella [data-lam-svg]').isVisible(), 'no WebGL: SVG cross-section visible');
    check((await page.locator('#home-lamella [data-lam-svg]').getAttribute('aria-hidden')) === null, 'no WebGL: SVG keeps its label for AT');
    check(!(await page.locator('#home-lamella [data-lam-orbit]').isVisible()), 'no WebGL: no rotate buttons');
    await page.locator('#home-lamella [data-mode-btn="air"]').click();
    check((await page.locator('#home-lamella [data-deg]').textContent()).trim() === '90°', 'no WebGL: controls still work');
    await page.goto(`${origin}${BASE}contact/?product=balance#inquiry`, { waitUntil: 'networkidle' });
    check(await page.locator('#inquiry-form [data-iq-svg]').isVisible(), 'no WebGL: inquiry shows the plan drawing');
    check(!(await page.locator('#inquiry-form [data-iq-viewswitch]').isVisible()), 'no WebGL: no 3D switch');
    check(chunks.length === 0, 'no WebGL: the 3D chunk is never downloaded');
    await ctx.close();

    console.log('\n6. Chunk fails to load: the drawings stay');
    ({ ctx, page } = await newPage());
    await ctx.route(/\/engine\.[\w-]+\.js$/, (r) => r.abort());
    const before5 = errors.length;
    await page.goto(`${origin}${BASE}contact/?product=balance#inquiry`, { waitUntil: 'networkidle' });
    await page.locator('#inquiry-form [data-iq-board]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(2000);
    check(await page.locator('#inquiry-form [data-iq-svg]').isVisible(), 'chunk blocked: plan drawing shown');
    check(!(await page.locator('#inquiry-form [data-iq-viewswitch]').isVisible()), 'chunk blocked: no switch');
    errors.splice(before5); // the blocked request itself is expected
    await ctx.close();
  } catch (e) {
    failures.push(`exception: ${e.stack || e}`);
    console.error(e);
  }
  check(errors.length === 0, `no page errors${errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  server.close();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  failures.forEach((f) => console.log(' - ' + f));
  process.exit(failures.length ? 1 : 0);
});
