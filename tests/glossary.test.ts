import { expect, it } from "vitest";
import { glossaryProtection } from "../src/background/glossary";
import { glossaryForSite, parseGlossaryRows } from "../src/shared/glossary";
import { normalizeProtectedText } from "../src/shared/protected-text";

it("prefers rules for the actual website and protects longer whole terms without taking existing tokens", () => {
  const glossary = parseGlossaryRows("cat\t貓\ncat tree\t貓跳臺\nexample.com\tcat\t小貓");
  const protect = glossaryProtection(glossaryForSite(glossary, "https://news.example.com/a"))!;
  const marked = protect("cat tree, cat, catalog, ⟪WUPAGE0⟫")!;
  expect(marked.masked).toBe("⟪WUPAGE1⟫, ⟪WUPAGE2⟫, catalog, ⟪WUPAGE0⟫");
  expect(normalizeProtectedText(marked.masked, marked.masked)).toBe(marked.masked);
  expect(marked.restore(marked.masked)).toBe("貓跳臺, 小貓, catalog, ⟪WUPAGE0⟫");
  expect(glossaryForSite(glossary, "https://notexample.com")[0].target).toBe("貓");
});
