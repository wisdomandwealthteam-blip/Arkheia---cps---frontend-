import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import viteConfig from "../vite.config.js";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const html = await read("public/connect.html");
const canonical = "https://ericscott.ai/connect";
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function shareHarness(navigator = {}, secure = true) {
  const elements = { share: { hidden: true }, "share-status": {} };
  let click;
  elements.share.addEventListener = (name, handler) => {
    assert.equal(name, "click");
    click = handler;
  };
  vm.runInNewContext(script, {
    navigator, window: { isSecureContext: secure },
    document: { getElementById: (id) => elements[id] },
  });
  return { elements, click, status: () => elements["share-status"].textContent };
}

test("standalone card and three distinct inquiries work without JavaScript or an invented API", async () => {
  assert.match(html, /<h1>Eric Scott<\/h1>/);
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`));
  assert.match(html, /href="\/eric-scott\.vcf" download="Eric-Scott\.vcf"/);
  assert.match(html, /src="\/connect-qr\.svg"/);
  assert.doesNotMatch(html, /<script[^>]+src=|\bfetch\s*\(|<iframe|https?:\/\/[^"]*(?:qrserver|googleapis)/);
  const inquiries = html.match(/<div class="inquiries">([\s\S]*?)<\/div>/)[1];
  const links = [...inquiries.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href.replaceAll("&amp;", "&")));
  assert.equal(links.length, 3);
  assert.deepEqual(links.map((url) => url.searchParams.get("subject")), [
    "Design pilot inquiry", "Partnership inquiry", "Speaking inquiry",
  ]);
  for (const link of links) {
    assert.equal(link.protocol, "mailto:");
    assert.equal(link.pathname, "admin@aspectsmediagroup.com");
    assert.match(link.searchParams.get("body"), /^Hi Eric,\r\n/);
  }
  assert.match(html, /Nothing is sent until you send it there/);
  const vcard = await read("public/eric-scott.vcf");
  assert.ok(vcard.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n"));
  assert.ok(vcard.endsWith("\r\nEND:VCARD\r\n"));
  assert.match(vcard, /N:Scott;Eric;;;\r\nFN:Eric Scott\r\n/);
  assert.ok(vcard.includes(`URL:${canonical}\r\n`));
  assert.match(vcard, /EMAIL;TYPE=INTERNET,WORK:admin@aspectsmediagroup\.com\r\n/);
});

test("Netlify, Vite dev and preview serve the standalone clean route without capturing other paths", async () => {
  const redirects = (await read("public/_redirects")).trim().split("\n");
  assert.equal(redirects.some((line) => line.startsWith("/connect/ ")), false);
  assert.ok(redirects.includes("/connect /connect.html 200!"));
  assert.ok(redirects.indexOf("/connect /connect.html 200!") < redirects.indexOf("/* /404.html 404"));
  const plugin = viteConfig.plugins.find((item) => item.name === "connect-route");
  for (const hook of ["configureServer", "configurePreviewServer"]) {
    let middleware;
    plugin[hook]({ middlewares: { use: (fn) => { middleware = fn; } } });
    for (const [url, expected] of [
      ["/connect", "/connect.html"], ["/connect/", "/connect.html"],
      ["/connect?campaign=one", "/connect.html?campaign=one"],
      ["/connect/?campaign=two", "/connect.html?campaign=two"],
      ["/connect.html", "/connect.html"], ["/connection", "/connection"],
      ["/connect/missing", "/connect/missing"], ["/docs", "/docs"],
    ]) {
      const request = { url };
      let next = false;
      middleware(request, {}, () => { next = true; });
      assert.equal(request.url, expected);
      assert.equal(next, true);
    }
  }
});

test("Web Share always sends the canonical URL, never query parameters or preview origins", async () => {
  let shared;
  const harness = shareHarness({ share: async (value) => { shared = value; } });
  assert.equal(harness.elements.share.hidden, false);
  assert.equal(harness.elements.share.textContent, "Share Contact");
  await harness.click();
  assert.equal(shared.url, canonical);
  assert.equal(shared.title, "Connect with Eric Scott");
  assert.equal(harness.status(), "Contact link shared.");
});

test("unsupported Web Share copies the fixed URL or provides an honest manual fallback", async () => {
  let copied;
  const harness = shareHarness({ clipboard: { writeText: async (value) => { copied = value; } } });
  assert.equal(harness.elements.share.textContent, "Copy contact link");
  await harness.click();
  assert.equal(copied, canonical);
  assert.equal(harness.status(), "Contact link copied.");
  for (const fallback of [shareHarness(), shareHarness({ clipboard: { writeText: () => assert.fail() } }, false)]) {
    await fallback.click();
    assert.equal(fallback.status(), "Copy the permanent link shown below to share this contact.");
  }
});

test("canceled or failed sharing and denied clipboard access never report success", async () => {
  for (const [navigator, expected] of [
    [{ share: async () => { throw Object.assign(new Error(), { name: "AbortError" }); } }, "Sharing canceled."],
    [{ share: async () => { throw new Error("Denied"); } }, "Could not share or copy the link."],
    [{ clipboard: { writeText: async () => { throw new Error("Denied"); } } }, "Could not share or copy the link."],
  ]) {
    const harness = shareHarness(navigator);
    await harness.click();
    assert.ok(harness.status().startsWith(expected));
  }
});

test("fixed QR decodes to the canonical URL with valid version 2-L error correction and quiet zone", async () => {
  const svg = await read("public/connect-qr.svg");
  assert.match(svg, /viewBox="0 0 33 33"/);
  assert.match(svg, /<rect width="33" height="33" fill="#fff"\/>/);
  const matrix = Array.from({ length: 25 }, () => Array(25).fill(0));
  for (const [, x, y] of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"\/>/g)) {
    assert.ok(+x >= 4 && +x <= 28 && +y >= 4 && +y <= 28, "four-module quiet zone");
    matrix[+y - 4][+x - 4] = 1;
  }
  for (const [left, top] of [[0, 0], [18, 0], [0, 18]]) {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const distance = Math.max(Math.abs(x - 3), Math.abs(y - 3));
      assert.equal(matrix[top + y][left + x], distance === 2 ? 0 : 1, "finder pattern");
    }
  }
  for (let y = 16; y <= 20; y++) for (let x = 16; x <= 20; x++) {
    assert.equal(matrix[y][x], Math.max(Math.abs(x - 18), Math.abs(y - 18)) === 1 ? 0 : 1, "alignment pattern");
  }
  for (let i = 8; i <= 16; i++) {
    assert.equal(matrix[6][i], 1 - i % 2, "horizontal timing");
    assert.equal(matrix[i][6], 1 - i % 2, "vertical timing");
  }
  // Read both redundant BCH format fields: L error correction, mask 0.
  const format = [];
  for (let i = 0; i < 6; i++) format.push(matrix[i][8]);
  format.push(matrix[7][8], matrix[8][8], matrix[8][7]);
  for (let i = 9; i < 15; i++) format.push(matrix[8][14 - i]);
  assert.equal(format.reduce((value, bit, i) => value | bit << i, 0), 0x77c4);
  const redundant = [];
  for (let i = 0; i < 8; i++) redundant.push(matrix[8][24 - i]);
  for (let i = 8; i < 15; i++) redundant.push(matrix[10 + i][8]);
  assert.deepEqual(redundant, format);
  assert.equal(matrix[17][8], 1, "fixed dark module");

  const functional = (x, y) => x === 6 || y === 6 ||
    (x <= 8 && y <= 8) || (x >= 17 && y <= 8) || (x <= 8 && y >= 17) ||
    (x >= 16 && x <= 20 && y >= 16 && y <= 20);
  const bits = [];
  let upward = true;
  for (let column = 24; column > 0; column -= 2) {
    if (column === 6) column--;
    for (let row = 0; row < 25; row++) {
      const y = upward ? 24 - row : row;
      for (const x of [column, column - 1]) {
        if (!functional(x, y)) bits.push(matrix[y][x] ^ Number((x + y) % 2 === 0));
      }
    }
    upward = !upward;
  }
  assert.equal(bits.length, 359);
  const number = (start, length) => parseInt(bits.slice(start, start + length).join(""), 2);
  assert.equal(number(0, 4), 4, "byte mode");
  const length = number(4, 8);
  const decoded = Buffer.from(Array.from({ length }, (_, i) => number(12 + i * 8, 8))).toString("utf8");
  assert.equal(decoded, canonical);
  assert.deepEqual(bits.slice(352), Array(7).fill(0), "remainder bits");
  const codewords = Array.from({ length: 44 }, (_, i) => number(i * 8, 8));
  const exp = [1];
  for (let i = 1; i < 256; i++) exp[i] = (exp[i - 1] << 1) ^ (exp[i - 1] & 128 ? 0x11d : 0);
  const log = new Map(exp.slice(0, 255).map((value, i) => [value, i]));
  const multiply = (a, b) => a && b ? exp[(log.get(a) + log.get(b)) % 255] : 0;
  for (let i = 0; i < 10; i++) {
    assert.equal(codewords.reduce((value, byte) => multiply(value, exp[i]) ^ byte, 0), 0, `RS syndrome ${i}`);
  }
});
