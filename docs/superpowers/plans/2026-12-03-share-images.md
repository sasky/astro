# Share Images Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every indexable page a 1200×630 share image, made from the site's own components in its section's theme, with the Open Graph and Twitter tags that point at it.

**Architecture:** A pure module (`src/lib/og.ts`) lists one card per page and hashes what each card shows. Dev-only card pages under `/og` render those cards with the real components. `npm run og` screenshots them into `public/og/` and records the hashes in a manifest; a unit test fails when an image is missing, stale or orphaned. `BaseLayout` maps the page path to its image.

**Tech Stack:** Astro 7.4, Playwright 1.65 (`playwright-core`, already installed), Vitest 5, Node 26.14 via mise.

**Spec:** `docs/superpowers/specs/2026-12-03-share-images-design.md`

## Global Constraints

- Run every command through mise: `mise exec -- npm …`.
- No new dependencies.
- Images are JPEG, quality 88, exactly 1200×630, at `public/og/<path>.jpg`. Home is `public/og/home.jpg`.
- Cards are built from existing components and theme tokens (`Eye`, `Texture`, `Fleuron`, `Manicule`, `Dymo`, `Prompt`, `themes/*.css`). Don't redraw them.
- Card pages must not reach `dist/`.
- No image tags on `noindex` pages (the 404); they keep `twitter:card` `summary`.
- Drafts get no card and need no image.
- The spike's three card pages are the visual reference: `/private/tmp/claude-501/-Users-cam-Sasky-sasky-nz/3df40342-28f8-4ff9-9031-7c29eedad3ef/scratchpad/og-spike-src/{on,life,code}.astro`. Cam approved those looks. If the files are gone, the spec's "The cards" section describes them.

## Review Focus

1. **A very long title** ("Concert youtube vids to temporarily restore one's faith in humanity", 68 characters) must stay inside its card. Pinned in Task 3: the script fails on overflow.
2. **A renamed or deleted post** must not leave its old image behind. Pinned in Task 3: the script deletes it and the manifest test flags orphans.
3. **A draft post** must not need an image or break the manifest test. Pinned in Task 1.
4. **A screenshot taken mid-blink or before fonts load** would give a card with no cursor or fallback fonts. Pinned in Task 3: reduced motion, `document.fonts.ready`, and a check that the display font loaded.
5. **Card pages or a second theme's CSS leaking into production.** Pinned in Task 4: `/og/home` is a 404 on the preview build, and the existing `expectOnlyThemeCss` tests still pass.

---

### Task 1: Card list, image paths and hashes

**Files:**
- Create: `src/lib/og.ts`
- Test: `tests/unit/og.test.ts`

**Interfaces:**
- Produces:

```ts
export const OG_VERSION = 1; // bump when a card design changes, to mark every image stale

export interface OgCard {
  /** The page's path: "/", "/code", "/code/hide-n-seek-game", "/tags/music". */
  path: string;
  theme: "hp" | "code" | "on";
  kind: "home" | "listing" | "post" | "tag";
  title: string;
  /** Dymo text on HP cards: "Life", "Tag". None on Home. */
  label?: string;
  /** Code cards: the shell prompt. */
  prompt?: { path: string; cmd: string };
  /** Code posts: their tags. */
  tags?: string[];
  /** Meditation posts: 1-based place in the series. */
  number?: number;
}

type OgPost = Post & { data: Post["data"] & { draft?: boolean } };

/** One card per indexable page, sorted by path. Drafts are skipped. */
export function ogCards(posts: OgPost[]): OgCard[];
/** "/" → "/og/home.jpg"; "/code/x" → "/og/code/x.jpg". */
export function ogImagePath(path: string): string;
/** The card page's URL: "/" → "/og/home"; "/code/x" → "/og/code/x". */
export function ogCardPath(path: string): string;
/** 16 hex characters of SHA-256 over OG_VERSION and the card. */
export function ogHash(card: OgCard): string;
```

- [ ] **Step 1: Write the failing tests** in `tests/unit/og.test.ts`, with posts built the way `tests/unit/posts.test.ts` builds them:

```ts
const posts = [
  make("silverstripe-app-platform", "code", "2024-04-01", ["silverstripe", "learning"], "Cheap and easy Silverstripe hosting"),
  make("best-new-zealand-music", "life", "2026-06-20", ["music"], "Best New Zealand Music"),
  make("on-being-classy", "on", "2026-09-11", [], "On Being Classy"),
  make("on-happiness", "on", "2026-09-22", ["philosophy"], "On Happiness"),
  { ...make("on-draft", "on", "2026-10-01", ["secret"], "Draft"), data: { ...draftData, draft: true } },
];

test("one card per indexable page, sorted by path, drafts skipped", () => {
  expect(ogCards(posts).map((card) => card.path)).toEqual([
    "/", "/code", "/code/silverstripe-app-platform", "/life", "/life/best-new-zealand-music",
    "/meditations", "/meditations/on-being-classy", "/meditations/on-happiness",
    "/tags/learning", "/tags/music", "/tags/philosophy", "/tags/silverstripe",
  ]);
});

test("cards carry what their theme shows", () => {
  const card = (path: string) => ogCards(posts).find((c) => c.path === path);
  expect(card("/")).toEqual({ path: "/", theme: "hp", kind: "home", title: "Hello, welcome to my little corner of the internet" });
  expect(card("/code")).toEqual({ path: "/code", theme: "code", kind: "listing", title: "Code", prompt: { path: "~", cmd: "cd code" } });
  expect(card("/code/silverstripe-app-platform")).toEqual({
    path: "/code/silverstripe-app-platform", theme: "code", kind: "post", title: "Cheap and easy Silverstripe hosting",
    prompt: { path: "~/code", cmd: "cat silverstripe-app-platform.md" }, tags: ["silverstripe", "learning"],
  });
  expect(card("/life")).toEqual({ path: "/life", theme: "hp", kind: "listing", title: "Life", label: "Life" });
  expect(card("/life/best-new-zealand-music")).toMatchObject({ theme: "hp", kind: "post", label: "Life" });
  expect(card("/meditations")).toEqual({ path: "/meditations", theme: "on", kind: "listing", title: "Pseudo Philosophy Meditations" });
  expect(card("/meditations/on-happiness")).toMatchObject({ theme: "on", kind: "post", title: "On Happiness", number: 2 });
  expect(card("/tags/music")).toEqual({ path: "/tags/music", theme: "hp", kind: "tag", title: "#music", label: "Tag" });
});

test("image and card paths", () => {
  expect(ogImagePath("/")).toBe("/og/home.jpg");
  expect(ogImagePath("/code/hide-n-seek-game")).toBe("/og/code/hide-n-seek-game.jpg");
  expect(ogCardPath("/")).toBe("/og/home");
  expect(ogCardPath("/tags/music")).toBe("/og/tags/music");
});

test("the hash changes with anything the card shows", () => {
  const [card] = ogCards(posts).filter((c) => c.path === "/meditations/on-happiness");
  expect(ogHash(card)).toMatch(/^[0-9a-f]{16}$/);
  expect(ogHash({ ...card })).toBe(ogHash(card));
  expect(ogHash({ ...card, title: "On Joy" })).not.toBe(ogHash(card));
  expect(ogHash({ ...card, number: 3 })).not.toBe(ogHash(card));
});
```

A draft's tag ("secret") must not get a tag card: build the tag list from the non-draft posts.

- [ ] **Step 2: Run** `mise exec -- npx vitest run tests/unit/og.test.ts`. Expected: FAIL, cannot resolve `src/lib/og`.
- [ ] **Step 3: Implement `src/lib/og.ts`.** Titles come from `hero` in `src/data/home.ts` (the three title parts joined) and `SECTIONS[section].title`; paths from `SECTIONS[section].path` and `postUrl`; tags from `buildTagIndex`; `number` from `seriesNumber` over the non-draft On posts. Hash with `createHash` from `node:crypto` over `JSON.stringify([OG_VERSION, card])`, with the card's keys in the interface's order.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `src/lib/og.ts tests/unit/og.test.ts` as "Share images: card list, paths and hashes".

---

### Task 2: Card components and the dev-only card pages

**Files:**
- Create: `src/components/og/OnCard.astro`, `src/components/og/HpCard.astro`, `src/components/og/CodeCard.astro`
- Create: `src/pages/og/[...card].astro`
- Test: `tests/unit/og-cards.test.ts`

**Interfaces:**
- Consumes: `OgCard`, `ogCards`, `ogCardPath`, `ogHash` from Task 1; `getPosts()` from `src/lib/get-posts.ts`.
- Produces:
  - Each card component takes `{ card: OgCard }` and renders one `<div class="og-card" data-og-card>` that is exactly 1200×630, containing the title in an element with `data-og-title`.
  - `/og` (dev only): an index listing every card as `<a data-og-path={card.path} data-og-hash={ogHash(card)} href={ogCardPath(card.path)}>`.
  - `/og/<card path>` (dev only): that card alone on the page, in `BaseLayout` with the card's theme, `noindex`, the theme's `<Font>` tags, and `<body>` margin 0.

- [ ] **Step 1: Write the failing tests** in `tests/unit/og-cards.test.ts`, rendering with `AstroContainer` as `tests/unit/on-components.test.ts` does:

```ts
test("On post card: the eye, the series number and the title", async () => {
  const html = await render(OnCard, { path: "/meditations/on-happiness", theme: "on", kind: "post", title: "On Happiness", number: 2 });
  expect(html).toMatch(/class="[^"]*\beye\b/);
  expect(html).toContain("!Meditation the Second!");
  expect(html).toMatch(/data-og-title[^>]*>\s*On Happiness/);
  expect(html).toContain("Pseudo Philosophy Meditations");
});

test("On listing card has no series line", async () => {
  const html = await render(OnCard, { path: "/meditations", theme: "on", kind: "listing", title: "Pseudo Philosophy Meditations" });
  expect(html).not.toContain("!Meditation the");
});

test("HP card: plus marks, the Dymo label and the title", async () => {
  const html = await render(HpCard, { path: "/life", theme: "hp", kind: "listing", title: "Life", label: "Life" });
  expect(html).toContain("<pattern");
  expect(html).toMatch(/class="[^"]*\bdymo\b[^"]*"[^>]*>\s*Life/);
  expect(html).toMatch(/data-og-title[^>]*>\s*Life/);
});

test("Home card: the portrait, no Dymo", async () => {
  const html = await render(HpCard, { path: "/", theme: "hp", kind: "home", title: "Hello, welcome to my little corner of the internet" });
  expect(html).toMatch(/<img[^>]+portrait/);
  expect(html).not.toMatch(/class="[^"]*\bdymo\b/);
});

test("Code card: the prompt, # title, a cursor and the tags", async () => {
  const html = await render(CodeCard, {
    path: "/code/x", theme: "code", kind: "post", title: "Cheap hosting",
    prompt: { path: "~/code", cmd: "cat x.md" }, tags: ["silverstripe", "learning"],
  });
  expect(html).toContain("cat x.md");
  expect(html).toMatch(/data-og-title[^>]*>[\s\S]*#[\s\S]*Cheap hosting/);
  expect(html).toMatch(/class="[^"]*\bog-cursor\b/);
  expect(html).toContain("[silverstripe] [learning]");
});
```

- [ ] **Step 2: Run** `mise exec -- npx vitest run tests/unit/og-cards.test.ts`. Expected: FAIL, components missing.
- [ ] **Step 3: Build the three components** from the spike files. Changes from the spike:
  - Take `card` as a prop instead of reading a post.
  - Title size steps by `card.title.length`, small enough that the 68-character Life title and the 34-character Meditations listing title fit in three lines; `text-wrap: balance`.
  - `OnCard`: the "!Meditation the {ordinalWord(number)}!" line only when `number` is set.
  - `HpCard`: Home adds the portrait cutout (`src/assets/hero/portrait-cutout.webp`, via `<Image>`) bottom-right over the wash and sets "little corner" in the hero's orange highlight; other kinds show the Dymo with `card.label`.
  - `CodeCard`: `Prompt` with `card.prompt`; the cursor has class `og-cursor` and `animation: none`.
- [ ] **Step 4: Build `src/pages/og/[...card].astro`.** `getStaticPaths` returns `[]` when `import.meta.env.PROD`; otherwise the index (`card: undefined`) plus one path per card, from `ogCards(await getPosts())`. Import all three `themes/*.css` here (their tokens are scoped by `data-theme`).
- [ ] **Step 5: Run** the unit tests (PASS), then `mise exec -- npm run check` (0 errors) and `mise exec -- npm run build && ls dist/og 2>/dev/null`. Expected: no `dist/og` directory.
- [ ] **Step 6: Look at every card.** With `mise exec -- npm run dev -- --ignore-lock` running, open `/og` and each card at 1200×630. Fix spacing until no title touches the frame or the wordmark.
- [ ] **Step 7: Commit** as "Share images: card components and dev-only card pages".

---

### Task 3: `npm run og`, the images and the manifest check

**Files:**
- Create: `scripts/og.mjs`
- Create: `src/data/og-manifest.json`, `public/og/**/*.jpg` (generated)
- Modify: `package.json` (script `"og": "node scripts/og.mjs"`)
- Test: `tests/unit/og-manifest.test.ts`

**Interfaces:**
- Consumes: the `/og` index and card pages from Task 2; `ogCards`, `ogHash`, `ogImagePath` from Task 1.
- Produces: `src/data/og-manifest.json`, an object mapping each page path to its hash, keys sorted; one JPEG per key at `public` + `ogImagePath(path)`.

- [ ] **Step 1: Write the failing test** in `tests/unit/og-manifest.test.ts`:

```ts
test("every page has a current share image (run `npm run og` if this fails)", async () => {
  const cards = ogCards(await getPosts());
  const problems = [
    ...cards.filter((card) => manifest[card.path] === undefined).map((card) => `missing: ${card.path}`),
    ...cards.filter((card) => manifest[card.path] !== undefined && manifest[card.path] !== ogHash(card)).map((card) => `stale: ${card.path}`),
    ...cards.filter((card) => !existsSync(`public${ogImagePath(card.path)}`)).map((card) => `no file: ${ogImagePath(card.path)}`),
    ...Object.keys(manifest).filter((path) => !cards.some((card) => card.path === path)).map((path) => `orphan: ${path}`),
  ];
  expect(problems, "Run `npm run og` and commit public/og and src/data/og-manifest.json").toEqual([]);
});

test("no image without a manifest entry", async () => {
  const files = await Array.fromAsync(glob("public/og/**/*.jpg"));
  const known = Object.keys(manifest).map((path) => `public${ogImagePath(path)}`);
  expect(files.filter((file) => !known.includes(file))).toEqual([]);
});
```

Start `src/data/og-manifest.json` as `{}` so the test fails on content, not on the import.

- [ ] **Step 2: Run** `mise exec -- npx vitest run tests/unit/og-manifest.test.ts`. Expected: FAIL listing every page as missing.
- [ ] **Step 3: Write `scripts/og.mjs`**, in the style of `scripts/lighthouse.mjs`:
  - Spawn `npx astro dev --port 4323 --ignore-lock`; wait until `http://localhost:4323/og` answers 200 (fail after 60 s); always kill it on exit.
  - Launch `chromium` from `playwright-core`; one page with viewport 1200×630, `deviceScaleFactor: 1`, `reducedMotion: "reduce"`.
  - Read every `a[data-og-path]` from `/og` for its path, hash and href.
  - For each card: `goto(href, { waitUntil: "networkidle" })`; hide `astro-dev-toolbar`; await `document.fonts.ready`.
  - **Checks, collected and reported together, exit 1 if any fail:** `[data-og-card]` is 1200×630; `[data-og-title]`'s box lies inside it and its `scrollWidth`/`scrollHeight` don't exceed its client size; `document.fonts.check` passes for the title's computed font.
  - Screenshot `[data-og-card]` as JPEG quality 88 to `public` + the image path (same mapping as `ogImagePath`; the script can't import TypeScript, so repeat the one-line rule with a comment pointing at `src/lib/og.ts`).
  - Delete any `public/og/**/*.jpg` not written this run, then empty directories.
  - Write `src/data/og-manifest.json` with sorted keys and a trailing newline. Print one line per image with its size in kB.
- [ ] **Step 4: Run** `mise exec -- npm run og`. Expected: one line per page (19 today), exit 0, each file under about 250 kB.
- [ ] **Step 5: Run** the manifest test. Expected: PASS. Then prove it bites: change a post title locally, rerun (FAIL naming that post as stale), revert.
- [ ] **Step 6: Look at every generated JPEG** and confirm the eye, the plus marks and the cursor are all present and nothing is clipped.
- [ ] **Step 7: Commit** the script, `package.json`, the manifest, the test and `public/og` as "Share images: generate the images and check they're current".

---

### Task 4: The meta tags

**Files:**
- Modify: `src/layouts/BaseLayout.astro`
- Modify: `tests/unit/base-layout.test.ts`, `tests/e2e/meta.spec.ts`

**Interfaces:**
- Consumes: `ogImagePath` from Task 1; `pagePath` from `src/lib/paths.ts`.

- [ ] **Step 1: Write the failing unit tests** in `tests/unit/base-layout.test.ts`:

```ts
test("indexable pages point at their share image", async () => {
  const html = await render({});
  expect(html).toContain('<meta property="og:image" content="https://sasky.nz/og/code/hide-n-seek-game.jpg">');
  expect(html).toContain('<meta property="og:image:width" content="1200">');
  expect(html).toContain('<meta property="og:image:height" content="630">');
  expect(html).toContain('<meta property="og:image:alt" content="T">');
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  expect(html).toContain('<meta name="twitter:image" content="https://sasky.nz/og/code/hide-n-seek-game.jpg">');
});

test("noindex pages have no share image", async () => {
  const html = await render({ noindex: true });
  expect(html).not.toContain("og:image");
  expect(html).not.toContain("twitter:image");
  expect(html).toContain('<meta name="twitter:card" content="summary">');
});
```

The alt text is the page's `title` prop, which already ends in "— sasky.nz" (a simplification of the spec's "<title>, on sasky.nz", since `BaseLayout` only has the full title).

- [ ] **Step 2: Update `tests/e2e/meta.spec.ts`:** in the per-page loop expect `twitter:card` `summary_large_image`, and `og:image` and `twitter:image` equal to `${SITE}/og/home.jpg` for `/` and `${SITE}/og${path}.jpg` otherwise. Add `/meditations/on-office-xmas-party-etiquette` to `pages`. Add:

```ts
test("share images are 1200×630 JPEGs", async ({ page, request }) => {
  for (const file of ["/og/home.jpg", "/og/code.jpg", "/og/life/best-new-zealand-music.jpg", "/og/meditations/on-being-classy.jpg", "/og/tags/music.jpg"]) {
    const response = await request.get(file);
    expect(response.status(), file).toBe(200);
    expect(response.headers()["content-type"], file).toBe("image/jpeg");
    await page.setContent(`<img src="${file}">`); // resolved against baseURL via page.goto("/") first
    …naturalWidth 1200, naturalHeight 630
  }
});

test("card pages aren't deployed", async ({ request }) => {
  expect((await request.get("/og/home")).status()).toBe(404);
  expect((await request.get("/og")).status()).toBe(404);
});
```

and in the 404 test: no `og:image`, `twitter:card` is `summary`.

- [ ] **Step 3: Run** `mise exec -- npm test`. Expected: the two new unit tests FAIL.
- [ ] **Step 4: Change `BaseLayout.astro`** to emit the tags above when `!noindex`, with the image URL made absolute against `Astro.site` the way `url` is.
- [ ] **Step 5: Run everything:** `mise exec -- npm test`, `npm run check`, `npm run build`, `npm run check:links`, `npm run test:e2e`. Expected: all pass, including the existing `expectOnlyThemeCss` tests.
- [ ] **Step 6: Commit** as "Share images: og:image and twitter:image tags".

---

### Task 5: Docs

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** In "Adding a post", add: run `npm run og` and commit `public/og/` and `src/data/og-manifest.json`; `npm test` fails if a share image is missing or out of date. In "How it's built", add a "Share images" bullet (card pages under `/og` in dev, `src/components/og/`, bump `OG_VERSION` in `src/lib/og.ts` after changing a card's design). Add `npm run og` to the Scripts table.
- [ ] **Step 2: Commit** as "Share images: README".
