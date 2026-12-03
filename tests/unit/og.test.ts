import { expect, test } from "vitest";
import type { Section } from "../../src/data/sections";
import { ogCardPath, ogCards, ogHash, ogImagePath } from "../../src/lib/og";

const make = (id: string, section: Section, date: string, tags: string[], title: string, draft = false) => ({
  id,
  data: { title, pubDate: new Date(date), section, tags, draft },
});

const posts = [
  make("silverstripe-app-platform", "code", "2024-04-01", ["silverstripe", "learning"], "Cheap and easy Silverstripe hosting"),
  make("best-new-zealand-music", "life", "2026-06-20", ["music"], "Best New Zealand Music"),
  make("on-being-classy", "on", "2026-09-11", [], "On Being Classy"),
  make("on-happiness", "on", "2026-09-22", ["philosophy"], "On Happiness"),
  make("on-draft", "on", "2026-09-01", ["secret"], "Draft", true),
];

test("one card per indexable page, sorted by path, drafts skipped", () => {
  expect(ogCards(posts).map((card) => card.path)).toEqual([
    "/",
    "/code",
    "/code/silverstripe-app-platform",
    "/life",
    "/life/best-new-zealand-music",
    "/meditations",
    "/meditations/on-being-classy",
    "/meditations/on-happiness",
    "/tags/learning",
    "/tags/music",
    "/tags/philosophy",
    "/tags/silverstripe",
  ]);
});

test("cards carry what their theme shows", () => {
  const card = (path: string) => ogCards(posts).find((c) => c.path === path);
  expect(card("/")).toEqual({
    path: "/",
    theme: "hp",
    kind: "home",
    title: "Hello, welcome to my little corner of the internet",
  });
  expect(card("/code")).toEqual({
    path: "/code",
    theme: "code",
    kind: "listing",
    title: "Code",
    prompt: { path: "~", cmd: "cd code" },
  });
  expect(card("/code/silverstripe-app-platform")).toEqual({
    path: "/code/silverstripe-app-platform",
    theme: "code",
    kind: "post",
    title: "Cheap and easy Silverstripe hosting",
    prompt: { path: "~/code", cmd: "cat silverstripe-app-platform.md" },
    tags: ["silverstripe", "learning"],
  });
  expect(card("/life")).toEqual({ path: "/life", theme: "hp", kind: "listing", title: "Life", label: "Life" });
  expect(card("/life/best-new-zealand-music")).toMatchObject({ theme: "hp", kind: "post", label: "Life" });
  expect(card("/meditations")).toEqual({
    path: "/meditations",
    theme: "on",
    kind: "listing",
    title: "Pseudo Philosophy Meditations",
  });
  // The draft is older than both, but doesn't count towards the series number.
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
  const card = ogCards(posts).find((c) => c.path === "/meditations/on-happiness")!;
  expect(ogHash(card)).toMatch(/^[0-9a-f]{16}$/);
  expect(ogHash({ ...card })).toBe(ogHash(card));
  expect(ogHash({ ...card, title: "On Joy" })).not.toBe(ogHash(card));
  expect(ogHash({ ...card, number: 3 })).not.toBe(ogHash(card));
});
