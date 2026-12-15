// The website's search engine bits (site/index.html, site/sitemap.xml): the structured data parses,
// says the same as the page, and points at files that exist.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const page = readFileSync("site/index.html", "utf8");
const sitemap = readFileSync("site/sitemap.xml", "utf8");
const SITE = "https://abozaralizadeh.github.io/Felinquent/";

const text = (h: string) =>
  h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const meta = (attr: string, name: string) => page.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];
const graph = (): Record<string, any>[] => {
  const blocks = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  expect(blocks).toHaveLength(1);
  return JSON.parse(blocks[0]?.[1] ?? "{}")["@graph"];
};
const node = (type: string) => graph().find((n) => n["@type"] === type)!;

describe("the website for search engines", () => {
  it("has a title and description of a length search results show in full", () => {
    const title = text(page.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title).toMatch(/desktop pet/i);
    const description = meta("name", "description")!;
    expect(description.length).toBeGreaterThanOrEqual(110);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("uses one address everywhere: canonical, og:url, the structured data and the sitemap", () => {
    expect(page).toContain(`<link rel="canonical" href="${SITE}">`);
    expect(meta("property", "og:url")).toBe(SITE);
    expect(node("SoftwareApplication").url).toBe(SITE);
    expect(sitemap).toContain(`<loc>${SITE}</loc>`);
  });

  it("has one h1", () => {
    expect(page.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it("has a share image of 1200 x 630 that exists", () => {
    const url = meta("property", "og:image")!;
    expect(meta("name", "twitter:image")).toBe(url);
    const png = readFileSync(`site/${url.slice(SITE.length)}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("points the structured data and the sitemap only at files the site has", () => {
    const local = [...JSON.stringify(graph()).matchAll(/https:\/\/abozaralizadeh\.github\.io\/Felinquent\/(assets\/[^"#]+)/g), ...sitemap.matchAll(/Felinquent\/(assets\/[^<]+)/g)];
    expect(local.length).toBeGreaterThan(3);
    for (const [, file] of local) expect(existsSync(`site/${file}`), file).toBe(true);
  });

  it("describes the demo video the way the page does", () => {
    const label = text(page.match(/<video id="demo-video"[^>]*aria-label="([^"]*)"/)?.[1] ?? "");
    expect(node("VideoObject").description).toBe(label);
    expect(sitemap).toContain(`<video:description>${label}</video:description>`);
  });

  it("has the same questions and answers as the FAQ on the page", () => {
    const faq = page.slice(page.indexOf('<div class="faq'), page.indexOf("</section>", page.indexOf('<div class="faq')));
    const shown = [...faq.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)].map((m) => {
      const d = m[1] ?? "";
      return {
        q: text(d.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? ""),
        a: [...d.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((p) => text(p[1] ?? "")).join(" "),
      };
    });
    expect(shown.length).toBeGreaterThan(3);
    const data = node("FAQPage").mainEntity.map((q: any) => ({ q: q.name, a: q.acceptedAnswer.text }));
    expect(data).toEqual(shown);
  });
});
