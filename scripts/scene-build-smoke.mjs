import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const mode = process.argv[2];
assert.ok(["baseline", "fixed"].includes(mode));
const origin = process.env.SMOKE_ORIGIN || "http://127.0.0.1:4173";
const artifacts = process.env.SMOKE_ARTIFACT_DIR || "/tmp/monolith-smoke";
await mkdir(artifacts, { recursive: true });
const require = createRequire(path.join(process.env.SMOKE_PLAYWRIGHT_DIR, "package.json"));
const { chromium } = require("playwright");
const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  const profiles = mode === "baseline"
    ? [{ label: "desktop", viewport: { width: 1024, height: 768 } }]
    : [
      { label: "desktop", viewport: { width: 1024, height: 768 } },
      { label: "phone-viewport", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    ];
  for (const profile of profiles) {
    const { label, ...options } = profile;
    const page = await browser.newPage(options);
    const unknown = [];
    const errors = [];
    const probes = [];
    page.on("console", message => {
      const value = message.text();
      if (value.includes("Unknown scene id")) unknown.push(value);
      if (value.includes("[ErrorBoundary]")) errors.push(value);
    });
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname.startsWith("/assets/scene-01/") && request.method() === "HEAD") {
        probes.push(url.pathname);
      }
    });
    // Stay inside the local preview. No public requests or decoder downloads.
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const response = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.ok(response?.ok(), "Production preview responded successfully");
    await page.locator("canvas").waitFor({ state: "visible", timeout: 45000 });
    for (let i = 0; i < 150; i++) {
      if (mode === "baseline" ? unknown.length > 0 : probes.some(p => p.includes("/models/hero-shawarma."))) break;
      if (errors.length > 0) break;
      await pause(200);
    }
    await pause(1200);
    await page.screenshot({ path: path.join(artifacts, mode + "-" + label + ".png"), fullPage: false });
    assert.deepEqual(errors, [], "No application page or WebGL boundary crash");
    if (mode === "baseline") {
      assert.ok(unknown.some(s => s.includes('scene-01')), "Reproduce missing scene-01 in the optimized pre-fix build");
      assert.equal(probes.length, 0, "Scene01 asset pipeline never mounted before fix");
      console.log("BASELINE reproduced:", unknown[0], "| no asset pipeline requests");
    } else {
      assert.deepEqual(unknown, [], "No unknown scene id in the optimized build");
      assert.ok(probes.some(p => p.includes("/models/hero-shawarma.")), "Scene01 actually mounted and probed the optional hero");
      assert.ok(await page.locator("canvas").isVisible(), "Fallback canvas remains mounted with absent production assets");
      console.log("FIXED", label, "scene-01 mounted; local optional asset probes =", probes.length, "| no scene/page crash");
    }
    await page.close();
  }
} finally {
  await browser.close();
}
