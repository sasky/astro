// Share images (og:image): one card per indexable page. The card pages in
// src/pages/og render these, `npm run og` screenshots them into public/og,
// and tests/unit/og-manifest.test.ts checks every image is current.
import { createHash } from "node:crypto";
import { hero } from "../data/home";
import { SECTION_ORDER, SECTIONS } from "../data/sections";
import { buildTagIndex, postUrl, seriesNumber, type Post } from "./posts";

/** Bump after changing a card's design, to mark every image out of date. */
export const OG_VERSION = 1;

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

const THEMES = { code: "code", life: "hp", on: "on" } as const;

function listingCard(section: (typeof SECTION_ORDER)[number]): OgCard {
  const { path, title, label } = SECTIONS[section];
  const card: OgCard = { path: `/${path}`, theme: THEMES[section], kind: "listing", title };
  if (section === "life") card.label = label;
  if (section === "code") card.prompt = { path: "~", cmd: `cd ${path}` };
  return card;
}

function postCard(post: OgPost, published: OgPost[]): OgCard {
  const { section, title, tags } = post.data;
  const card: OgCard = { path: postUrl(post), theme: THEMES[section], kind: "post", title };
  if (section === "life") card.label = SECTIONS.life.label;
  if (section === "code") {
    card.prompt = { path: `~/${SECTIONS.code.path}`, cmd: `cat ${post.id}.md` };
    card.tags = tags;
  }
  if (section === "on") {
    card.number = seriesNumber(
      published.filter((other) => other.data.section === "on"),
      post.id,
    );
  }
  return card;
}

/** One card per indexable page, sorted by path. Drafts are skipped. */
export function ogCards(posts: OgPost[]): OgCard[] {
  const published = posts.filter((post) => !post.data.draft);
  const cards: OgCard[] = [
    { path: "/", theme: "hp", kind: "home", title: hero.titleBefore + hero.titleHighlight + hero.titleAfter },
    ...SECTION_ORDER.map(listingCard),
    ...published.map((post) => postCard(post, published)),
    ...buildTagIndex(published).map(
      ({ tag }): OgCard => ({ path: `/tags/${tag}`, theme: "hp", kind: "tag", title: `#${tag}`, label: "Tag" }),
    ),
  ];
  return cards.sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** The card page's URL: "/" → "/og/home"; "/code/x" → "/og/code/x". */
export function ogCardPath(path: string): string {
  return `/og${path === "/" ? "/home" : path}`;
}

/** "/" → "/og/home.jpg"; "/code/x" → "/og/code/x.jpg". */
export function ogImagePath(path: string): string {
  return `${ogCardPath(path)}.jpg`;
}

/** 16 hex characters of SHA-256 over OG_VERSION and everything the card shows. */
export function ogHash(card: OgCard): string {
  const { path, theme, kind, title, label, prompt, tags, number } = card;
  const shown = [OG_VERSION, path, theme, kind, title, label, prompt?.path, prompt?.cmd, tags, number];
  return createHash("sha256").update(JSON.stringify(shown)).digest("hex").slice(0, 16);
}
