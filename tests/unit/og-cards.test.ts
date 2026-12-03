// The share-image cards (src/components/og): each theme's card shows the
// site's own pieces. `npm run og` screenshots them.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import { beforeAll, expect, test } from "vitest";
import CodeCard from "../../src/components/og/CodeCard.astro";
import HpCard from "../../src/components/og/HpCard.astro";
import OnCard from "../../src/components/og/OnCard.astro";
import type { OgCard } from "../../src/lib/og";

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

const render = (component: AstroComponentFactory, card: Omit<OgCard, "site">) =>
  container.renderToString(component, { props: { card: { site: "sasky.nz", ...card } } });

test("On post card: the eye, the series number and the title", async () => {
  const html = await render(OnCard, {
    path: "/meditations/on-happiness",
    theme: "on",
    kind: "post",
    title: "On Happiness",
    number: 2,
    series: "Pseudo Philosophy Meditations",
  });
  expect(html).toMatch(/data-og-card/);
  expect(html).toMatch(/class="[^"]*\beye\b/);
  expect(html).toContain("!Meditation the Second!");
  expect(html).toMatch(/data-og-title[^>]*>\s*On Happiness/);
  expect(html).toContain("Pseudo Philosophy Meditations");
});

test("On listing card has no series line", async () => {
  const html = await render(OnCard, {
    path: "/meditations",
    theme: "on",
    kind: "listing",
    title: "Pseudo Philosophy Meditations",
  });
  expect(html).not.toContain("!Meditation the");
  expect(html).toContain("sasky.nz");
  expect(html).toMatch(/class="[^"]*\beye\b/);
});

test("HP card: plus marks, the Dymo label and the title", async () => {
  const html = await render(HpCard, { path: "/life", theme: "hp", kind: "listing", title: "Life", label: "Life" });
  expect(html).toMatch(/data-og-card/);
  expect(html).toContain("<pattern");
  expect(html).toMatch(/class="[^"]*\bdymo\b[^"]*"[^>]*>\s*Life/);
  expect(html).toMatch(/data-og-title[^>]*>\s*Life/);
  expect(html).not.toContain("<img");
});

test("Home card: the portrait, no Dymo", async () => {
  const html = await render(HpCard, {
    path: "/",
    theme: "hp",
    kind: "home",
    title: "Hello, welcome to my little corner of the internet",
    highlight: "little corner",
  });
  expect(html).toMatch(/<img[^>]+portrait/);
  expect(html).not.toMatch(/class="[^"]*\bdymo\b/);
  expect(html).toMatch(/<em[^>]*>little corner<\/em>/);
});

test("Code card: the prompt, # title, a cursor and the tags", async () => {
  const html = await render(CodeCard, {
    path: "/code/x",
    theme: "code",
    kind: "post",
    title: "Cheap hosting",
    prompt: { path: "~/code", cmd: "cat x.md" },
    tags: ["silverstripe", "learning"],
  });
  expect(html).toMatch(/data-og-card/);
  expect(html).toContain("cat x.md");
  expect(html).toMatch(/data-og-title[^>]*>[\s\S]*#[\s\S]*Cheap hosting/);
  expect(html).toMatch(/class="[^"]*\bog-cursor\b/);
  expect(html).toContain("[silverstripe] [learning]");
});
