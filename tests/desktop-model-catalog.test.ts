import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDesktopModelCatalog } from "../src/background/desktop-model-catalog";
import { desktopModelChoices } from "../src/shared/desktop-account";
import type { ChatGPTDesktopConfig } from "../src/shared/types";

const entries = (slug: string) => JSON.stringify({ models: [
  { slug, visibility: "list", input_modalities: ["text", "image"] },
  { slug: "hidden-example", visibility: "hide" },
  { slug: "image-only", visibility: "list", input_modalities: ["image"] },
  { slug: "argument;injection", visibility: "list" },
] });
let stored: Record<string, unknown>;
const request = vi.fn<typeof fetch>();
const response = (body: string) => new Response(body);

beforeEach(() => {
  stored = {};
  request.mockReset();
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("chrome", { storage: { local: {
    get: async (key: string) => ({ [key]: stored[key] }),
    set: async (values: Record<string, unknown>) => Object.assign(stored, values),
  } } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("deduplicates concurrent checks, keeps the catalogue for a day and refreshes on demand", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  request.mockResolvedValueOnce(response(entries("official-first")))
    .mockResolvedValueOnce(response(entries("official-new")))
    .mockResolvedValueOnce(response(entries("official-next-day")));
  const [first, second] = await Promise.all([getDesktopModelCatalog("codex"), getDesktopModelCatalog("codex")]);
  expect(first.models).toEqual(["official-first"]);
  expect(second).toEqual(first);
  expect(await getDesktopModelCatalog("codex")).toEqual(first);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1]).toMatchObject({ credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
  expect((await getDesktopModelCatalog("codex", true)).models).toEqual(["official-new"]);
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
  expect((await getDesktopModelCatalog("codex")).models).toEqual(["official-next-day"]);
});

it("reads supported Gemini IDs without executing the upstream source", async () => {
  request.mockResolvedValueOnce(response(`
    export const FLASH_MODEL = 'gemini-7-flash';
    export let DEFAULT_FLASH_MODEL = FLASH_MODEL;
    export const PREVIEW_GEMINI_MODEL =
      'gemini-7-pro-preview';
    export const INTERNAL_MODEL = 'gemini-7-pro-preview-customtools';
    export const EXAMPLE_NOT_IN_PICKER = 'gemini-99-example';
    export const GEMINI_MODEL_ALIAS_FLASH = 'flash';
    export const GEMINI_MODEL_ALIAS_AUTO = 'auto';
    export const VALID_GEMINI_MODELS = new Set([
      DEFAULT_FLASH_MODEL,
      PREVIEW_GEMINI_MODEL,
      INTERNAL_MODEL,
    ]);
    throw Error('This source must never run');
  `));
  expect((await getDesktopModelCatalog("gemini")).models).toEqual(["flash", "auto", "gemini-7-flash", "gemini-7-pro-preview"]);
});

it("uses Claude Code aliases and the published latest models, without reading unrelated Markdown examples", async () => {
  request.mockResolvedValueOnce(response([
    "# Model configuration", "### Model aliases", "| Alias | Use |", "| **`sonnet`** | Standard |",
    "| **`new-alias`** | A newly published choice |", "| **`opusplan`** | Planning |", "### Other", "| `ignore` | Other |",
  ].join("\n"))).mockResolvedValueOnce(response([
    "| Claude API ID | `claude-sonnet-7` | `claude-new-7` |", "| Alternate provider | `claude-an-example` |",
  ].join("\n")));
  expect((await getDesktopModelCatalog("claude")).models).toEqual(["sonnet", "new-alias", "claude-sonnet-7", "claude-new-7"]);
});

it("keeps the last good catalogue during a failed refresh and retains the configured and custom models", async () => {
  request.mockResolvedValueOnce(response(entries("new-official-model"))).mockResolvedValueOnce(response("unexpected format"));
  const first = await getDesktopModelCatalog("codex");
  const failed = await getDesktopModelCatalog("codex", true);
  expect(failed).toEqual({ ...first, stale: true });
  expect(await getDesktopModelCatalog("codex")).toEqual(failed);
  expect(request).toHaveBeenCalledTimes(2);
  const config: ChatGPTDesktopConfig = {
    id: "account", label: "Test", type: "chatgpt-desktop", model: "old-saved-model", customModels: ["my-model"],
  };
  expect(desktopModelChoices(config, failed.models)).toEqual(["", "new-official-model", "my-model", "old-saved-model"]);
  expect(desktopModelChoices(config, [])).toContain("old-saved-model");
});
