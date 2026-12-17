import { setupAppearance } from "../shared/appearance-runtime";
import { sendRuntimeMessage } from "../shared/messaging";
import type { ExtensionSettings } from "../shared/types";
import type { VocabularyEntry } from "../shared/vocabulary";
import "./styles.css";

const search = document.querySelector<HTMLInputElement>("#search")!;
const sort = document.querySelector<HTMLSelectElement>("#sort")!;
const date = document.querySelector<HTMLSelectElement>("#date")!;
const entries = document.querySelector<HTMLUListElement>("#entries")!;
const status = document.querySelector<HTMLElement>("#status")!;
const format = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium" });
let saved: VocabularyEntry[] = [];

function render(): void {
  const query = search.value.trim().normalize("NFKC").toLowerCase();
  const cutoff = date.value === "all" ? 0 : Date.now() - Number(date.value) * 86_400_000;
  const visible = saved.filter(entry => entry.savedAt >= cutoff && [
    entry.term, entry.translation, ...entry.meanings.map(item => item.definition)
  ].some(value => value?.normalize("NFKC").toLowerCase().includes(query)));
  if (sort.value === "term") visible.sort((a, b) => a.term.localeCompare(b.term, ["zh-TW", "en"]));
  status.textContent = visible.length ? `顯示 ${visible.length} 筆收藏`
    : saved.length ? "找不到符合條件的收藏。" : "還沒有收藏。可從划詞翻譯卡片加入單字本。";
  entries.replaceChildren(...visible.map(entry => {
    const item = document.createElement("li");
    const title = document.createElement("h2");
    const body = document.createElement("p");
    const time = document.createElement("time");
    const remove = document.createElement("button");
    title.textContent = entry.term;
    body.textContent = entry.translation || entry.meanings.map(meaning => [meaning.partOfSpeech, meaning.definition].filter(Boolean).join(" ")).join("\n");
    time.textContent = format.format(entry.savedAt);
    time.dateTime = new Date(entry.savedAt).toISOString();
    remove.type = "button";
    remove.textContent = "刪除收藏";
    remove.setAttribute("aria-label", `刪除收藏「${entry.term}」`);
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        await sendRuntimeMessage({ type: "VOCABULARY_DELETE", id: entry.id });
        saved = saved.filter(value => value.id !== entry.id);
        render();
      } catch {
        status.textContent = "無法刪除收藏，請重試。";
        remove.disabled = false;
      }
    });
    item.append(title, body, time, remove);
    return item;
  }));
}

search.addEventListener("input", render);
sort.addEventListener("change", render);
date.addEventListener("change", render);
void (async () => {
  const settings = await sendRuntimeMessage<ExtensionSettings>({ type: "GET_SETTINGS" });
  setupAppearance(settings.appearance);
  saved = await sendRuntimeMessage<VocabularyEntry[]>({ type: "VOCABULARY_LIST" });
  render();
})().catch(() => { status.textContent = "無法讀取單字本，請關閉後再開啟。"; });
