import { uiIconMarkup } from "../shared/ui-icons";
import { YOUTUBE_PLAYER_SELECTOR } from "../video/platforms";
import { videoBusyRing, videoBusyStyles } from "./video-busy";

/** Lives in YouTube's own control bar, including theater mode and fullscreen. */
export class YouTubeAiControl {
  readonly button = document.createElement("button");
  readonly frameButton?: HTMLButtonElement;
  private readonly style = document.createElement("style");
  private readonly observer: MutationObserver;
  private readonly captionObserver: MutationObserver;
  private captionButton?: HTMLElement;
  private disposed = false;
  private controls?: HTMLElement;
  private settingsButton?: Element;
  private nativeAttached?: boolean;
  private shorts = false;
  // A DOM event also reaches an older copy of the module after reinjection.
  private readonly superseded = () => this.dispose();

  constructor(private player: HTMLElement, private attached: (value: boolean) => void, openSettings: (toggle?: boolean) => void,
    translateFrame?: () => void, private nativeCaptionChanged?: (enabled: boolean) => void) {
    player.dispatchEvent(new Event("wupage-ai-cc-takeover"));
    player.addEventListener("wupage-ai-cc-takeover", this.superseded);
    this.ownNodes('.wupage-ai-cc-button,.wupage-video-ocr-button,style[data-wupage-video-style="youtube-control"]').forEach(node => node.remove());
    this.button.type = "button";
    this.button.className = "ytp-button wupage-ai-cc-button";
    this.button.setAttribute("data-wupage-video-control", "");
    this.button.setAttribute("data-wupage-ai-managed", "");
    this.button.setAttribute("aria-haspopup", "dialog");
    this.button.setAttribute("aria-expanded", "false");
    this.button.innerHTML = `<span class="wupage-ai-cc-symbol" aria-hidden="true">${uiIconMarkup("microchip")}${videoBusyRing}</span><span aria-hidden="true">AI</span>`;
    this.button.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); openSettings(true); });
    this.button.addEventListener("contextmenu", event => {
      event.preventDefault(); event.stopPropagation(); openSettings();
    });
    this.button.addEventListener("keydown", event => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault(); event.stopPropagation(); openSettings(); return;
      }
      if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    });
    if (translateFrame) {
      const frame = document.createElement("button");
      frame.type = "button";
      frame.className = "ytp-button wupage-video-ocr-button frame-ocr-button";
      frame.setAttribute("data-wupage-video-control", "");
      frame.setAttribute("aria-label", "翻譯畫面文字（OCR）");
      frame.title = "翻譯畫面文字（OCR）";
      frame.innerHTML = `<span class="wupage-ai-cc-symbol" aria-hidden="true">${uiIconMarkup("display")}${videoBusyRing}</span>`;
      frame.addEventListener("click", event => {
        event.preventDefault(); event.stopPropagation();
        if (event.isTrusted) translateFrame();
      });
      frame.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      });
      this.frameButton = frame;
    }
    this.style.setAttribute("data-wupage-video-style", "youtube-control");
    this.style.textContent = `
      .ytp-right-controls :is(.wupage-ai-cc-button,.wupage-video-ocr-button) {
        display: inline-flex !important; align-items: center !important; justify-content: center !important;
        gap: 3px !important; width: 44px !important; min-width: 44px !important; height: 100% !important;
        box-sizing: border-box !important; padding: 0 4px !important; border: 0 !important;
        position: relative !important; vertical-align: top !important; cursor: pointer !important;
        color: #fff !important; background: transparent !important; opacity: 1 !important;
        font: 600 11px/1 system-ui,sans-serif !important; text-shadow: 0 1px 2px #000;
      }
      .ytp-right-controls .wupage-video-ocr-button { width:34px !important; min-width:34px !important; }
      .wupage-ai-cc-symbol > svg { position: static !important; width: 17px !important; height: 17px !important; box-sizing: border-box !important; padding: 0 !important; border: 0 !important; margin: 0 !important; transform: none !important; flex: 0 0 17px !important; fill: currentColor !important; }
      :is(.wupage-ai-cc-button,.wupage-video-ocr-button) > span { position: static !important; display: inline-block !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; transform: none !important; color: inherit !important; font: inherit !important; white-space: nowrap !important; pointer-events: none; }
      .ytp-right-controls .wupage-ai-cc-button[aria-pressed="true"] { color: #d3bfff !important; }
      .ytp-right-controls .wupage-ai-cc-button[data-wupage-ai-retired] { display: none !important; pointer-events: none !important; }
      .wupage-ai-cc-button[aria-pressed="true"]::after {
        content: ""; position: absolute; bottom: 8%; left: 18%; right: 18%; height: 2px; border-radius: 2px; background: currentColor;
      }
      :is(.wupage-ai-cc-button,.wupage-video-ocr-button) > .wupage-ai-cc-symbol { display:grid !important; place-items:center !important; width:17px !important; height:17px !important; flex:0 0 17px !important; }
      .wupage-ai-cc-symbol > svg,.wupage-ai-cc-symbol > .wupage-video-busy-ring { grid-area:1 / 1; }
      :is(.wupage-ai-cc-button,.wupage-video-ocr-button)[aria-busy="true"] .wupage-ai-cc-symbol > svg { visibility: hidden !important; }
      :is(.wupage-ai-cc-button,.wupage-video-ocr-button):focus-visible { outline: 2px solid #d3bfff !important; outline-offset: -3px; }
      ${videoBusyStyles}
    `;
    player.append(this.style);
    this.captionObserver = new MutationObserver(([change]) => {
      const value = this.captionButton?.getAttribute("aria-pressed");
      if ((change?.oldValue === "true" || change?.oldValue === "false") && value !== change.oldValue
        && (value === "true" || value === "false")) this.nativeCaptionChanged?.(value === "true");
    });
    this.observer = new MutationObserver(records => {
      if (this.disposed) return;
      if (this.nativeCaptionChanged && !this.captionButton?.isConnected && (this.captionButton
        || records.some(record => [...record.addedNodes].some(node => node instanceof Element
          && (node.matches(".ytp-subtitles-button") || node.querySelector(".ytp-subtitles-button")))))) this.watchNativeCaptions();
      if (this.shorts) return;
      if (!this.controls && !records.some(record => [...record.addedNodes].some(node => node instanceof Element
        && (node.matches(".ytp-right-controls") || node.querySelector(".ytp-right-controls"))))) return;
      if (!this.controls?.isConnected || !this.player.contains(this.controls) || this.button.parentElement !== (this.settingsButton?.parentElement ?? this.controls)
        || this.frameButton && this.button.nextElementSibling !== this.frameButton
        || this.style.parentElement !== this.player || records.some(record => this.controls!.contains(record.target)
          && [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element
            && (node.matches('.wupage-ai-cc-button,.wupage-video-ocr-button,.ytp-settings-button') || !!node.querySelector('.wupage-ai-cc-button,.wupage-video-ocr-button,.ytp-settings-button'))))) this.mount();
    });
    this.observer.observe(player, { childList: true, subtree: true });
    this.watchNativeCaptions();
    this.update(false, false, "");
    this.mount();
  }

  // During channel navigation two live player trees can overlap. Taking the
  // other player's bar or removing its buttons makes both observers reinsert
  // their own buttons indefinitely, starving rendering and input.
  private ownNodes<T extends Element = HTMLElement>(selector: string, root = this.player): T[] {
    return [...root.querySelectorAll<T>(selector)].filter(node => {
      const owner = node.closest(YOUTUBE_PLAYER_SELECTOR);
      return !owner || owner === this.player || !this.player.contains(owner);
    });
  }

  private watchNativeCaptions(): void {
    if (!this.nativeCaptionChanged) return;
    this.captionObserver.disconnect();
    this.captionButton = this.ownNodes(".ytp-subtitles-button")[0];
    if (this.captionButton) this.captionObserver.observe(this.captionButton,
      { attributes: true, attributeFilter: ["aria-pressed"], attributeOldValue: true });
  }

  private mount(): void {
    if (this.disposed) return;
    const controls = this.shorts ? null : this.ownNodes(".ytp-right-controls")[0];
    if (!controls) {
      this.button.remove(); this.frameButton?.remove();
      this.controls = undefined; this.settingsButton = undefined;
      this.setAttached(false);
      return;
    }
    const replaced = controls !== this.controls;
    this.controls = controls;
    // YouTube can clone an existing bar, including our button and its old state.
    this.ownNodes<HTMLButtonElement>(".wupage-ai-cc-button").forEach(button => {
      if (button === this.button) return;
      if (replaced || button.hasAttribute("data-wupage-ai-managed")) button.remove();
      else {
        // A pre-1.9 content script may still own this node after reload. Removing
        // it repeatedly would make both MutationObservers reinsert forever.
        button.setAttribute("data-wupage-ai-retired", "");
        button.setAttribute("aria-hidden", "true"); button.disabled = true;
      }
    });
    this.ownNodes(".wupage-video-ocr-button").forEach(button => {
      if (button !== this.frameButton) button.remove();
    });
    const before = this.ownNodes(".ytp-settings-button", controls)[0] ?? null;
    this.settingsButton = before ?? undefined;
    const parent = before?.parentElement ?? controls;
    if (this.button.parentElement !== parent || (before && !(this.button.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING))) {
      parent.insertBefore(this.button, before);
    }
    if (this.frameButton && this.button.nextElementSibling !== this.frameButton) this.button.after(this.frameButton);
    if (!this.style.isConnected) this.player.append(this.style);
    this.setAttached(true);
  }

  private setAttached(value: boolean): void {
    if (this.nativeAttached === value) return;
    this.nativeAttached = value; this.attached(value);
  }

  setShorts(value: boolean): void {
    if (this.shorts === value) return;
    this.shorts = value; this.mount();
  }

  update(enabled: boolean, loading: boolean, target: string, human = false): void {
    const label = target || "設定的語言";
    const title = (human && enabled ? `人工雙語字幕（目標：${label}，未使用 AI）` : loading ? `AI 正在翻譯 CC 字幕（目標：${label}）` : enabled ? `AI CC 字幕翻譯中（目標：${label}）` : `AI 字幕（目標：${label}）`) + "；左鍵或右鍵開啟字幕設定";
    if (this.button.title !== title) { this.button.title = title; this.button.setAttribute("aria-label", title); }
    if (this.button.getAttribute("aria-pressed") !== String(enabled)) this.button.setAttribute("aria-pressed", String(enabled));
    if (this.button.getAttribute("aria-busy") !== String(loading)) this.button.setAttribute("aria-busy", String(loading));
  }

  setSettingsOpen(open: boolean): void { this.button.setAttribute("aria-expanded", String(open)); }

  setFrameBusy(busy: boolean): void { this.frameButton?.setAttribute("aria-busy", String(busy)); }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.observer.disconnect(); this.captionObserver.disconnect(); this.player.removeEventListener("wupage-ai-cc-takeover", this.superseded);
    this.button.remove(); this.frameButton?.remove(); this.style.remove(); this.setAttached(false);
  }
}
