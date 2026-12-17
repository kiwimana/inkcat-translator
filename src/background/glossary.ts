import type { GlossaryTerm } from "../shared/glossary";
import { protectedTextTokens } from "../shared/protected-text";

const marker = /⟪WUPAGE(?:OPEN|CLOSE|BREAK)?\d+⟫/gu;
const splitMarkers = /(⟪WUPAGE(?:OPEN|CLOSE|BREAK)?\d+⟫)/gu;
const word = "[\\p{L}\\p{M}\\p{N}_]";
const unsegmented = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const needsBoundary = (value: string) => /[\p{L}\p{M}\p{N}_]/u.test(value) && !unsegmented.test(value);

export function glossaryProtection(terms: readonly GlossaryTerm[]) {
  if (!terms.length) return undefined;
  const rules = terms.map(term => {
    const characters = [...term.source];
    const escaped = term.source.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replace(/\s+/gu, "\\s+");
    const before = needsBoundary(characters[0]) ? `(?:(?<!${word})|(?<=${unsegmented.source}))` : "";
    const after = needsBoundary(characters.at(-1)!) ? `(?:(?!${word})|(?=${unsegmented.source}))` : "";
    return { pattern: new RegExp(`${before}${escaped}${after}`, "giu"), target: term.target };
  });
  return (text: string) => {
    const occupied = new Set(protectedTextTokens(text));
    const replacements = new Map<string, string>();
    let id = 0;
    const masked = text.split(splitMarkers).map((part, index) => {
      if (index % 2) return part;
      const matches = rules.flatMap(({ pattern, target }) => Array.from(part.matchAll(pattern), match => ({
        start: match.index, end: match.index + match[0].length, target
      }))).sort((a, b) => a.start - b.start || b.end - a.end);
      let cursor = 0;
      const output: string[] = [];
      for (const match of matches) {
        if (match.start < cursor) continue;
        let token: string;
        do { token = `⟪WUPAGE${id++}⟫`; } while (occupied.has(token));
        replacements.set(token, match.target);
        output.push(part.slice(cursor, match.start), token);
        cursor = match.end;
      }
      return output.join("") + part.slice(cursor);
    }).join("");
    return replacements.size ? { masked, restore: (value: string) => value.replace(marker, token => replacements.get(token) ?? token) } : undefined;
  };
}
