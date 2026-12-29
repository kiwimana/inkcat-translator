import type { SubtitleCue } from "./subtitles";
import { MAX_SUBTITLE_BATCH_CHARACTERS, MAX_SUBTITLE_BATCH_ITEMS } from "../shared/video";

export type SubtitleExportMode = "original" | "translation" | "bilingual";
export type SubtitleExportFormat = "srt" | "vtt";
export interface TranslatedSubtitleCue extends SubtitleCue { translation: string }

export async function completeSubtitleExport(
  cues: readonly SubtitleCue[],
  cached: ReadonlyMap<string, string>,
  translate: (texts: string[], signal: AbortSignal) => Promise<string[]>,
  signal: AbortSignal,
  progress: (done: number, total: number) => void
): Promise<TranslatedSubtitleCue[]> {
  if (!cues.length) throw new Error("沒有可讀取的完整字幕軌。可先載入 SRT／VTT，或下載已完成部分。");
  if (cues.length > 20_000 || cues.some(cue => cue.text.length > 4000)
    || cues.reduce((size, cue) => size + cue.text.length, 0) > 2 * 1024 * 1024) {
    throw new Error("字幕過大，請拆分後再下載。");
  }
  const texts = [...new Set(cues.map(cue => cue.text))];
  const translations = new Map<string, string>();
  for (const text of texts) {
    const previous = cached.get(text);
    if (previous?.trim()) translations.set(text, previous);
  }
  const pending = texts.filter(text => !translations.has(text));
  progress(translations.size, texts.length);
  for (let i = 0; i < pending.length;) {
    signal.throwIfAborted();
    const batch: string[] = [];
    let size = 0;
    while (i < pending.length && batch.length < MAX_SUBTITLE_BATCH_ITEMS && size + pending[i].length <= MAX_SUBTITLE_BATCH_CHARACTERS) {
      size += pending[i].length;
      batch.push(pending[i++]);
    }
    const translated = await translate(batch, signal);
    signal.throwIfAborted();
    if (translated.length !== batch.length || translated.some(value => !value?.trim())) {
      throw new Error("翻譯服務未回傳完整字幕，請重試或下載已完成部分。");
    }
    batch.forEach((text, index) => translations.set(text, translated[index]));
    progress(translations.size, texts.length);
  }
  signal.throwIfAborted();
  return cues.map(cue => ({ ...cue, translation: translations.get(cue.text)! }));
}

export function subtitleExportCue(cue: TranslatedSubtitleCue, mode: SubtitleExportMode, translationFirst = false): SubtitleCue {
  const text = mode === "original" ? cue.text : mode === "translation" ? cue.translation
    : (translationFirst ? [cue.translation, cue.text] : [cue.text, cue.translation]).filter(Boolean).join("\n");
  return { start: cue.start, end: cue.end, text };
}

/** Per-video memory only. Nothing is written until the user downloads a file. */
export class SubtitleArchive {
  private records = new Map<string, TranslatedSubtitleCue>();
  private size = 0;
  private liveKey?: string;
  private serial = 0;
  private context = "";
  setContext(value: string): void { if (this.context !== value) { this.clear(); this.context = value; } }
  clear(): void { this.records.clear(); this.size = 0; this.liveKey = undefined; }
  add(cues: TranslatedSubtitleCue[]): void {
    for (const cue of cues) this.store(`cue:${cue.start}:${cue.end}:${cue.text}`, cue);
  }
  live(source: string, translation: string, time: number): void {
    if (!source || !translation || !Number.isFinite(time) || time < 0) return;
    const previous = this.liveKey ? this.records.get(this.liveKey) : undefined;
    if (previous && (previous.text === source || source.startsWith(previous.text)) && time >= previous.start && time <= previous.end + 1.5) {
      this.store(this.liveKey!, { ...previous, text: source, translation, end: Math.max(previous.end, time + .2) });
    } else {
      this.liveKey = `live:${++this.serial}`;
      this.store(this.liveKey, { start: time, end: time + .5, text: source, translation });
    }
  }
  private store(key: string, cue: TranslatedSubtitleCue): void {
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end <= cue.start || !cue.translation) return;
    const count = cue.text.length + cue.translation.length;
    if (count > 2 * 1024 * 1024) return;
    const previous = this.records.get(key);
    if (previous) this.size -= previous.text.length + previous.translation.length;
    this.records.delete(key); this.records.set(key, { ...cue }); this.size += count;
    while (this.records.size > 20_000 || this.size > 2 * 1024 * 1024) {
      const first = this.records.keys().next().value!;
      const entry = this.records.get(first)!; this.size -= entry.text.length + entry.translation.length; this.records.delete(first);
    }
  }
  cues(mode: SubtitleExportMode, translationFirst = false): SubtitleCue[] {
    return [...this.records.values()].sort((a, b) => a.start - b.start).map(cue => subtitleExportCue(cue, mode, translationFirst));
  }
  timelineTranslations(): Map<string, string> {
    return new Map([...this.records].filter(([key]) => key.startsWith("cue:")).map(([, cue]) => [cue.text, cue.translation]));
  }
  liveTranslations(): Map<string, string> {
    return new Map([...this.records].filter(([key]) => key.startsWith("live:")).map(([, cue]) => [cue.text, cue.translation]));
  }
}

export function serializeSubtitles(cues: SubtitleCue[], format: SubtitleExportFormat): string {
  const stamp = (seconds: number) => {
    const ms = Math.round(seconds * 1000), hours = Math.floor(ms / 3600000), minutes = Math.floor(ms / 60000) % 60, rest = Math.floor(ms / 1000) % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}${format === "srt" ? "," : "."}${String(ms % 1000).padStart(3, "0")}`;
  };
  const blocks: string[] = []; let size = 0;
  for (const cue of [...cues].sort((a, b) => a.start - b.start)) {
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end <= cue.start || cue.end > Number.MAX_SAFE_INTEGER / 1000 || !cue.text.trim()) continue;
    const text = cue.text.replace(/\r/gu, "").replace(/\n\s*\n/gu, "\n").replaceAll("-->", "→").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    size += text.length;
    if (blocks.length >= 20_000 || size > 4 * 1024 * 1024) throw new Error("字幕檔案過大，請改為分段下載。");
    const start = Math.round(cue.start * 1000) / 1000, end = Math.max(Math.round(cue.end * 1000), Math.round(cue.start * 1000) + 1) / 1000;
    blocks.push(`${blocks.length + 1}\n${stamp(start)} --> ${stamp(end)}\n${text}`);
  }
  if (!blocks.length) throw new Error("尚無可下載的字幕。請先開啟 CC；譯文及雙語下載只包含已完成的部分。");
  return (format === "vtt" ? "WEBVTT\n\n" : "") + blocks.join("\n\n") + "\n";
}
