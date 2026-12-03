import { expect, test } from "vitest";
import {
  excerpt,
  firstSentence,
  programmeLine,
  readingTime,
  struckParts,
  struckText,
  withoutStruck,
} from "../../src/lib/text";

const words = (n: number) => Array(n).fill("word").join(" ");

test("readingTime rounds up at 220 wpm, min 1", () => {
  expect(readingTime(words(220))).toBe(1);
  expect(readingTime(words(221))).toBe(2);
  expect(readingTime("")).toBe(1);
});

test("readingTime ignores imports, JSX and code fences", () => {
  const body = `import x from "y";\n\n<YouTube id="abc" />\n\n\`\`\`bash\n${words(500)}\n\`\`\`\n\n${words(10)}`;
  expect(readingTime(body)).toBe(1);
});

test("excerpt returns the first prose paragraph, plain text", () => {
  const body =
    'import { Picture } from "astro:assets";\n\n## Heading\n\n<Picture src={x} />\n\nFirst *real* paragraph with a [link](https://x.y).\nSecond line.\n\nSecond paragraph.';
  expect(excerpt(body)).toBe("First real paragraph with a link. Second line.");
});

test("firstSentence", () => {
  expect(firstSentence("One. Two.")).toBe("One.");
  expect(firstSentence("What? Yes.")).toBe("What?");
  expect(firstSentence("No stop")).toBe("No stop");
});

test("firstSentence ends at a full stop inside closing quotes", () => {
  expect(
    firstSentence('Pharrell, to my ears, does not sound particularly happy singing his song "Happy." It has me musing.'),
  ).toBe('Pharrell, to my ears, does not sound particularly happy singing his song "Happy."');
});

test("excerpt skips quotes, lists and MDX comments, and strips backticks", () => {
  const body = "> A quote.\n\n- an item\n- another\n\n1. first\n\n{/* a note */}\n\nUse `npm` now.";
  expect(excerpt(body)).toBe("Use npm now.");
});

test("programmeLine keeps a short description whole (G6)", () => {
  expect(programmeLine("Top Ten Tips for Staying Classy")).toEqual({
    text: "Top Ten Tips for Staying Classy",
    long: false,
  });
});

test("programmeLine cuts a long description to its first sentence (G6)", () => {
  const nzMusic =
    "Radio New Zealand has put the call out for the country folk to vote on the all-time best New Zealand songs. Being a proud middle-aged white man, I took it upon myself to vote.";
  expect(programmeLine(nzMusic)).toEqual({
    text: "Radio New Zealand has put the call out for the country folk to vote on the all-time best New Zealand songs.",
    long: true,
  });
});

const xmas = "Mr. Grant's Top ~~Ten~~ Nine Tips for Remaining Classy at the Office Xmas Party";

test("firstSentence doesn't stop at a title like Mr.", () => {
  expect(firstSentence("Mr. Grant's tips. More.")).toBe("Mr. Grant's tips.");
  expect(firstSentence("Moment vs. past. More.")).toBe("Moment vs. past.");
});

test("struck words: split for the page, kept in its length, dropped from plain text", () => {
  expect(struckParts("Top ~~Ten~~ Nine")).toEqual([
    { text: "Top ", struck: false },
    { text: "Ten", struck: true },
    { text: " Nine", struck: false },
  ]);
  expect(struckParts("Plain")).toEqual([{ text: "Plain", struck: false }]);
  expect(struckText("Top ~~Ten~~ Nine")).toBe("Top Ten Nine");
  expect(withoutStruck("Top ~~Ten~~ Nine")).toBe("Top Nine");
  expect(withoutStruck("Plain")).toBe("Plain");
});

test("programmeLine keeps the markers and measures what shows", () => {
  expect(programmeLine(xmas)).toEqual({ text: xmas, long: true });
  expect(programmeLine("Top ~~Ten~~ Nine")).toEqual({ text: "Top ~~Ten~~ Nine", long: false });
});
