export interface GlossaryTerm {
  site: string;
  source: string;
  target: string;
}

const MAX_TERMS = 100;
const invalidText = /[\r\n\t\0]|⟪WUPAGE(?:OPEN|CLOSE|BREAK)?\d+⟫/iu;

function readTerm(site: string, source: string, target: string): GlossaryTerm {
  site = site.trim().toLowerCase() || "*";
  source = source.trim();
  target = target.trim();
  if (site !== "*" && (site.length > 253 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/u.test(site))) {
    throw new Error("網站請填網域（例如 example.com），或以 * 代表所有網站。");
  }
  if (!source || !target || source.length > 160 || target.length > 160 || invalidText.test(source) || invalidText.test(target)) {
    throw new Error("原文與譯文各需填寫 1–160 個字，且不能包含換行或保留標記。");
  }
  return { site, source, target };
}

function termKey(term: GlossaryTerm): string {
  return JSON.stringify([term.site, term.source.toLowerCase().replace(/\s+/gu, " ")]);
}

export function normalizeGlossary(value: unknown): GlossaryTerm[] {
  if (!Array.isArray(value)) return [];
  const unique = new Map<string, GlossaryTerm>();
  for (const item of value.slice(0, MAX_TERMS)) {
    if (!item || typeof item.site !== "string" || typeof item.source !== "string" || typeof item.target !== "string") continue;
    try {
      const term = readTerm(item.site, item.source, item.target);
      const key = termKey(term);
      if (!unique.has(key)) unique.set(key, term);
    } catch { /* Ignore invalid records from older or manually edited settings. */ }
  }
  return [...unique.values()];
}

/** Accept pasted spreadsheet rows. A blank first column applies everywhere. */
export function parseGlossaryRows(text: string): GlossaryTerm[] {
  const unique = new Map<string, GlossaryTerm>();
  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    if (!line.trim()) continue;
    try {
      const fields = line.split("\t");
      if (fields.length !== 2 && fields.length !== 3) throw new Error("請用 Tab 分隔原文與譯文，可在第一欄加入網域。");
      const [site, source, target] = fields.length === 2 ? ["*", ...fields] : fields;
      const term = readTerm(site, source, target);
      const key = termKey(term);
      if (!unique.has(key)) unique.set(key, term);
      if (unique.size > MAX_TERMS) throw new Error(`最多可儲存 ${MAX_TERMS} 條詞彙。`);
    } catch (error) { throw new Error(`詞彙表第 ${index + 1} 列：${(error as Error).message}`); }
  }
  return [...unique.values()];
}

export function glossaryForSite(terms: readonly GlossaryTerm[] | undefined, address?: string): GlossaryTerm[] {
  if (!terms?.length) return [];
  let hostname = "";
  if (address) {
    try {
      const url = new URL(address);
      if (url.protocol === "http:" || url.protocol === "https:") hostname = url.hostname;
    } catch { /* Global rules still apply. */ }
  }
  const siteTerms = terms.filter(term => term.site !== "*" && (hostname === term.site || hostname.endsWith("." + term.site)))
    .sort((a, b) => b.site.length - a.site.length);
  const chosen = new Map<string, GlossaryTerm>();
  for (const term of [...siteTerms, ...terms.filter(term => term.site === "*")]) {
    const key = term.source.toLowerCase().replace(/\s+/gu, " ");
    if (!chosen.has(key)) chosen.set(key, term);
  }
  return [...chosen.values()];
}
