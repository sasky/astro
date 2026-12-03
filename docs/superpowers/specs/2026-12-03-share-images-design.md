# Share images — design

**Status:** for Cam's approval.

## Intent

Links to sasky.nz unfurl as text only: no page has an `og:image`. Every post and page should show a proper image card when shared (Slack, LinkedIn, Mastodon, iMessage), and the card should look like the page it links to.

## Goals

- A 1200×630 share image for every indexable URL: Home, the three listings, every post and every tag page.
- Each image is made from the site's own pieces, in its section's theme (Cam's requirement):
  - **Meditations:** the eye and its sunburst on kraft paper, inside the handbill frame.
  - **Life, Home and tags:** the orange plus marks on graph paper, with the blue wash.
  - **Code:** the terminal prompt and the block cursor.
- `og:image`, its size and alt text, `twitter:image`, and `twitter:card` set to `summary_large_image`.
- A new or retitled post can't ship without a current image.

## Non-goals

- No image for the 404 (it's `noindex`); it keeps `twitter:card` `summary`.
- No per-post custom artwork. The unused `image` frontmatter field stays unused.
- No change to how any page itself looks.

## Anti-goals

- Lookalike artwork: redrawing the eye, textures or cursor in a second format that drifts from the site.
- Card pages shipping to production as public URLs.
- An image that silently goes stale after a title changes.

## Approaches

1. **Screenshot real card pages (chosen).** Card pages use the real components, theme CSS and fonts. A script screenshots them and the images are committed. Exact reuse of the site's pieces; the cost is running one command when a post is added or retitled.
2. **Draw at build time with Satori.** Automatic on Netlify with nothing committed, but it can't use the site's components, CSS variables or woff2 fonts, so every element would be redrawn as a lookalike.
3. **Screenshot during the Netlify build.** Automatic and exact, but needs a browser installed on every deploy. Ruled out as slow and fragile.

Cam picked 1 after seeing a spike of one card per theme.

## The cards

All cards are 1200×630 and use the theme's `Texture`. Titles scale down with length and wrap to at most three lines.

- **Meditation post:** handbill frame with corner fleurons; "!Meditation the Nth!" between manicules; the `Eye`; the title in Holtwood with the `on-inline` shadow; "Pseudo Philosophy Meditations · sasky.nz".
- **Meditations listing:** the same card, without the "Meditation the Nth" line, titled "Pseudo Philosophy Meditations".
- **Life post:** plus marks across the card, the blue wash from the right, a navy "LIFE" Dymo, the title in Fraunces 900, the sasky.nz wordmark with its mark.
- **Life listing:** the same card, titled "Life".
- **Tag page:** the Life-style card, a "TAG" Dymo, titled `#music`.
- **Home:** the Life-style card with Cam's portrait on the wash side and the hero heading "Hello, welcome to my little corner of the internet".
- **Code post:** the terminal texture; the prompt `cam@sasky:~/code$ cat <slug>.md`; `# Title` in JetBrains Mono 800 ending in a large green block cursor; the wordmark; the post's tags in amber.
- **Code listing:** the same card with the prompt `cam@sasky:~$ cd code` and the title `# Code`.

Descriptions aren't on the cards, so struck-out words don't come into it.

## How it works

- **Card pages:** one route, `/og/<path>`, with a card component per theme. They exist in `astro dev` only, so they never reach `dist/`.
- **`npm run og`:** starts the dev server, screenshots every card with Playwright (already a dev dependency) and writes `public/og/<path>.jpg`. Home is `home.jpg`; `/code/hide-n-seek-game` is `code/hide-n-seek-game.jpg`.
- **Format:** JPEG at about 88 quality. The spike's PNGs were 600–800 kB each because of the paper grain.
- **Meta tags:** `BaseLayout` works out the image from the page's path and emits the absolute URL.
- **Alt text:** "<title>, on sasky.nz".
- **Staleness:** the script also writes `public/og/manifest.json`, mapping each path to a hash of what its card shows (title, section, tags, series number, and a version number for the card designs). A unit test recomputes the hashes and fails, naming the pages, when an image is missing or out of date, and tells you to run `npm run og`.

## Tests

- Unit: the path-to-image mapping, the manifest check, and the card inputs.
- E2E: `og:image` and `twitter:image` on each page type, that the image URL returns a 1200×630 JPEG, and none on the 404.
- The existing meta test changes `summary` to `summary_large_image`.

## Left to the builder

- Exact card spacing and the title size steps.
- Whether the cards share one base component.
- How the dev-only route is gated.

## Calls I made (not Cam's decisions)

- JPEG, not PNG.
- The manifest-and-hash check for staleness.
- Dev-only card pages.
- Alt text wording.
- The "TAG" Dymo on tag cards, and the listing-card titles.
