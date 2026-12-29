import type { DesktopEngine, DesktopModelCatalog } from "../shared/desktop-account";

const codexSource = "https://raw.githubusercontent.com/openai/codex/main/codex-rs/models-manager/models.json";
const geminiSource = "https://raw.githubusercontent.com/google-gemini/gemini-cli/main/packages/core/src/config/models.ts";
const claudeCodeSource = "https://code.claude.com/docs/en/model-config.md";
const claudeModelsSource = "https://platform.claude.com/docs/en/models/overview.md";
const modelId = /^[A-Za-z0-9][A-Za-z0-9._:/+\[\]-]{0,127}$/u;
const catalogLifetime = 24 * 60 * 60 * 1000;
const retryDelay = 5 * 60 * 1000;
const maxSourceBytes = 2 * 1024 * 1024;

interface CachedCatalog extends DesktopModelCatalog { checkedAt: number }
const inFlight = new Map<DesktopEngine, Promise<DesktopModelCatalog>>();

function modelIds(values: readonly unknown[]): string[] {
  return [...new Set(values.filter((value): value is string => typeof value === "string" && modelId.test(value)))].slice(0, 100);
}

async function readCatalog(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000) });
  if (!response.ok || !response.body) throw new Error("官方模型清單暫時無法取得。");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, result = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return result + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxSourceBytes) {
        await reader.cancel();
        throw new Error("官方模型清單超過大小限制。");
      }
      result += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

function parseCodex(text: string): string[] {
  const { models } = JSON.parse(text) as { models?: unknown };
  if (!Array.isArray(models)) return [];
  return modelIds(models.flatMap(model => model?.visibility === "list"
    && (!Array.isArray(model.input_modalities) || model.input_modalities.includes("text")) ? [model.slug] : []));
}

function parseGemini(text: string): string[] {
  // Accept only simple exported string constants and constant references used by
  // the official CLI's validation set. The downloaded source is never executed.
  const values = new Map<string, string>();
  const declarations = /^[\t ]*export (?:const|let) ([A-Z][A-Z_0-9]*)\s*=\s*(?:['"]([a-zA-Z0-9.-]+)['"]|([A-Z][A-Z_0-9]*))\s*;/gmu;
  for (const [, name, literal, reference] of text.matchAll(declarations)) {
    const value = literal ?? values.get(reference);
    if (value) values.set(name, value);
  }
  const members = /\bVALID_GEMINI_MODELS\s*=\s*new Set\s*\(\[([\s\S]*?)\]\)/u.exec(text)?.[1];
  if (!members) return [];
  const official = members.split(",").map(name => values.get(name.trim()));
  const concrete = official.filter(id => id && /^gemini-\d[\w.-]*$/u.test(id) && !id.endsWith("-customtools"));
  if (!concrete.length) return [];
  const aliases = [...values].flatMap(([name, value]) => name.startsWith("GEMINI_MODEL_ALIAS_") ? [value] : []);
  return modelIds([...aliases, ...concrete]);
}

function parseClaude(code: string, models: string): string[] {
  const aliasTable = /(?:^|\n)### Model aliases\s*\r?\n([\s\S]*?)(?=\r?\n#{2,3} |$)/u.exec(code)?.[1];
  const aliases = [...(aliasTable ?? "").matchAll(/^\|\s*(?:\*\*)?`([a-z][a-z0-9\[\]-]*)`(?:\*\*)?\s*\|/gmu)]
    .map(match => match[1]).filter(id => !["default", "best", "opusplan"].includes(id));
  const row = /^\|\s*Claude API ID\s*\|[^\r\n]+/mu.exec(models)?.[0];
  const latest = [...(row ?? "").matchAll(/`(claude-[a-z0-9-]+)`/gu)].map(match => match[1]);
  return aliases.length && latest.length ? modelIds([...aliases, ...latest]) : [];
}

async function fetchModels(engine: DesktopEngine): Promise<string[]> {
  if (engine === "codex") return parseCodex(await readCatalog(codexSource));
  if (engine === "gemini") return parseGemini(await readCatalog(geminiSource));
  const [code, models] = await Promise.all([readCatalog(claudeCodeSource), readCatalog(claudeModelsSource)]);
  return parseClaude(code, models);
}

async function refreshCatalog(engine: DesktopEngine, force: boolean): Promise<DesktopModelCatalog> {
  const key = `wupage.desktopModelCatalog.v1.${engine}`;
  const stored = await chrome.storage.local.get(key).catch(() => ({} as Record<string, unknown>));
  const value = stored[key] as Partial<CachedCatalog> | undefined;
  const now = Date.now();
  const fresh = (at: number | undefined, lifetime: number) => at !== undefined && at <= now && now - at < lifetime;
  const cached: DesktopModelCatalog = {
    models: modelIds(Array.isArray(value?.models) ? value.models : []),
    updatedAt: typeof value?.updatedAt === "number" ? value.updatedAt : undefined,
    stale: value?.stale !== false,
  };
  if (!force && (cached.models.length > 0 && !cached.stale && fresh(cached.updatedAt, catalogLifetime) || fresh(value?.checkedAt, retryDelay))) return cached;
  let result: DesktopModelCatalog;
  try {
    const models = await fetchModels(engine);
    if (!models.length) throw new Error("官方模型清單格式已變更。");
    result = { models, updatedAt: Date.now(), stale: false };
  } catch {
    result = { ...cached, stale: true };
  }
  await chrome.storage.local.set({ [key]: { ...result, checkedAt: Date.now() } }).catch(() => {});
  return result;
}

export function getDesktopModelCatalog(engine: DesktopEngine, force = false): Promise<DesktopModelCatalog> {
  const pending = inFlight.get(engine);
  if (pending) return pending;
  const job = refreshCatalog(engine, force).finally(() => inFlight.delete(engine));
  inFlight.set(engine, job);
  return job;
}
