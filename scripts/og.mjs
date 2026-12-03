// Share images: screenshots every card page into public/og.
//   npm run og
// Starts its own dev server (the card pages under /og exist in dev only),
// takes one 1200×630 JPEG per page, removes images for pages that are gone,
// and records what each image shows in src/data/og-manifest.json, which
// tests/unit/og-manifest.test.ts checks. Commit public/og and the manifest.
// Exits 1 if a card's title doesn't fit or a font didn't load, or if port
// 4323 is already in use.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { glob, mkdir, readdir, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { chromium } from "playwright-core";

const PORT = 4323;
const base = `http://localhost:${PORT}`;
const OUT = "public/og";
const MANIFEST = "src/data/og-manifest.json";
const [WIDTH, HEIGHT] = [1200, 630];
const MAX_TITLE_LINES = 3;

// The same rule as ogImagePath() in src/lib/og.ts, which this script can't import.
const imageFile = (path) => `${OUT}${path === "/" ? "/home" : path}.jpg`;

// astro dev moves to the next port when its own is taken, so a busy port
// would mean screenshotting whatever is already there.
const portFree = (host) =>
  new Promise((resolve) => {
    const probe = createServer()
      .once("error", (error) => resolve(error.code !== "EADDRINUSE"))
      .once("listening", () => probe.close(() => resolve(true)))
      .listen(PORT, host);
  });
if (!(await portFree("127.0.0.1")) || !(await portFree("::1"))) {
  console.error(`Port ${PORT} is in use. Stop whatever is running there and try again.`);
  process.exit(1);
}

const server = spawn("node_modules/.bin/astro", ["dev", "--port", String(PORT), "--ignore-lock"], {
  stdio: ["ignore", "ignore", "inherit"],
});
const stop = () => server.kill();
process.on("exit", stop);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("astro dev exited before it was ready");
    try {
      if ((await fetch(`${base}/og`)).status === 200) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("astro dev didn't start within 60s");
}

// What's wrong with the card on this page, if anything.
const inspect = ([width, height, maxLines]) => {
  const card = document.querySelector("[data-og-card]");
  const title = document.querySelector("[data-og-title]");
  if (!card || !title) return ["no [data-og-card] or [data-og-title]"];
  const problems = [];
  const box = card.getBoundingClientRect();
  if (box.width !== width || box.height !== height) problems.push(`card is ${box.width}×${box.height}`);
  const rect = title.getBoundingClientRect();
  if (rect.left < box.left || rect.right > box.right || rect.top < box.top || rect.bottom > box.bottom) {
    problems.push("the title runs off the card");
  }
  if (title.scrollWidth > title.clientWidth + 1) problems.push("a word in the title is too wide");
  const style = getComputedStyle(title);
  const lines = Math.round(rect.height / parseFloat(style.lineHeight));
  if (!Number.isFinite(lines)) problems.push(`can't count the title's lines (line-height: ${style.lineHeight})`);
  if (lines > maxLines) problems.push(`the title takes ${lines} lines`);
  for (const sibling of title.parentElement.children) {
    if (sibling === title) continue;
    const other = sibling.getBoundingClientRect();
    if (other.height && other.top < rect.bottom && other.bottom > rect.top && other.left < rect.right && other.right > rect.left) {
      problems.push(`the title overlaps <${sibling.tagName.toLowerCase()} class="${sibling.className}">`);
    }
  }
  const family = style.fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, "");
  const loaded = [...document.fonts].some((face) => face.status === "loaded" && face.family.replace(/^["']|["']$/g, "") === family);
  if (!loaded) problems.push(`the title font (${family}) didn't load`);
  const failed = [...document.fonts].filter((face) => face.status === "error").map((face) => face.family);
  if (failed.length) problems.push(`fonts failed to load: ${[...new Set(failed)].join(", ")}`);
  return problems;
};

async function run() {
  await waitForServer();
  const browser = await chromium.launch();
  try {
    return await shoot(browser);
  } finally {
    await browser.close();
  }
}

async function shoot(browser) {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/og`, { waitUntil: "networkidle" });
  const cards = await page
    .locator("a[data-og-path]")
    .evaluateAll((links) => links.map((a) => ({ path: a.dataset.ogPath, hash: a.dataset.ogHash, href: a.getAttribute("href") })));
  if (!cards.length) throw new Error(`${base}/og lists no cards`);

  const failures = [];
  const written = new Set();
  const manifest = {};
  for (const { path, hash, href } of cards) {
    await page.goto(base + href, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "astro-dev-toolbar { display: none !important; }" });
    await page.evaluate(() => document.fonts.ready);
    const problems = await page.evaluate(inspect, [WIDTH, HEIGHT, MAX_TITLE_LINES]);
    if (problems.length) {
      failures.push(...problems.map((problem) => `${path}: ${problem}`));
      continue;
    }
    const file = imageFile(path);
    await mkdir(dirname(file), { recursive: true });
    await page.locator("[data-og-card]").screenshot({ path: file, type: "jpeg", quality: 88, animations: "disabled" });
    written.add(file);
    manifest[path] = hash;
    console.log(`${file}  ${Math.round((await stat(file)).size / 1024)} kB`);
  }
  if (failures.length) {
    console.error(
      `\nThe cards above were rewritten, but nothing was removed and the manifest wasn't updated,` +
        ` so \`npm test\` will report them until this passes. Fix these cards:\n  ${failures.join("\n  ")}`,
    );
    return 1;
  }

  // Images for pages that no longer exist, then any folders left empty.
  for await (const file of glob(`${OUT}/**/*.jpg`)) {
    if (!written.has(file)) {
      await rm(file);
      console.log(`removed ${file}`);
    }
  }
  for (const entry of await readdir(OUT, { withFileTypes: true })) {
    if (entry.isDirectory() && !(await readdir(`${OUT}/${entry.name}`)).length) await rmdir(`${OUT}/${entry.name}`);
  }

  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1)));
  await writeFile(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`\n${written.size} share images in ${OUT}; commit them with ${MANIFEST}.`);
  return 0;
}

process.exitCode = await run().catch((error) => {
  console.error(error.message);
  return 1;
});
stop();
