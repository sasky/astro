// Every indexable page has a share image in public/og that matches what its
// card shows now. If this fails, run `npm run og` and commit the result.
import { existsSync } from "node:fs";
import { glob } from "node:fs/promises";
import { expect, test } from "vitest";
import recorded from "../../src/data/og-manifest.json";
import { getPosts } from "../../src/lib/get-posts";
import { ogCards, ogHash, ogImagePath } from "../../src/lib/og";

const manifest: Record<string, string> = recorded;
const FIX = "Run `npm run og` and commit public/og and src/data/og-manifest.json";

test("every page has a current share image (run `npm run og` if this fails)", async () => {
  const cards = ogCards(await getPosts());
  const problems = cards.flatMap((card) => {
    const hash = manifest[card.path];
    if (hash === undefined) return [`missing: ${card.path}`];
    if (hash !== ogHash(card)) return [`stale: ${card.path}`];
    if (!existsSync(`public${ogImagePath(card.path)}`)) return [`no file: ${ogImagePath(card.path)}`];
    return [];
  });
  const orphans = Object.keys(manifest)
    .filter((path) => !cards.some((card) => card.path === path))
    .map((path) => `orphan: ${path}`);
  expect([...problems, ...orphans], FIX).toEqual([]);
});

test("no image without a manifest entry", async () => {
  const files = await Array.fromAsync(glob("public/og/**/*.jpg"));
  const known = Object.keys(manifest).map((path) => `public${ogImagePath(path)}`);
  expect(files.filter((file) => !known.includes(file)), FIX).toEqual([]);
});
