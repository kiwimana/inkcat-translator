import type { TranslateImageResponse } from "../shared/types";
import { renderImageTranslation } from "./image-rendering";
import { sendRuntimeRequest } from "./runtime";
import type { VideoView } from "./video-view";

/** A still frame lives only for this paused playback position. */
export class VideoFrameTranslation {
  private revision = 0;
  private pending = false;
  private statusTimer?: ReturnType<typeof setTimeout>;

  constructor(private video: HTMLVideoElement, private view: VideoView) {}

  clear(): void {
    if (!this.pending && !this.statusTimer && !this.view.host.hasAttribute("data-translated-frame")) return;
    this.revision++;
    clearTimeout(this.statusTimer);
    this.statusTimer = undefined;
    this.view.showTranslatedFrame();
    this.view.frameStatus("");
  }

  async translate(): Promise<void> {
    if (this.pending) return;
    this.clear();
    if (this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !this.video.videoWidth || !this.video.videoHeight) {
      this.tell("影片畫面尚未載入，請稍後重試。");
      return;
    }
    if (this.video.mediaKeys) {
      this.tell("這部影片的畫面受到播放保護，無法擷取。");
      return;
    }
    this.video.pause();
    const revision = this.revision;
    const url = location.href, source = this.video.currentSrc;
    const stillCurrent = () => revision === this.revision && url === location.href && source === this.video.currentSrc
      && this.video.isConnected && this.video.paused && !this.video.seeking && !this.view.host.hidden;
    this.pending = true;
    this.view.frameStatus("正在辨識並翻譯畫面文字…", true);
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1920 / Math.max(this.video.videoWidth, this.video.videoHeight));
      canvas.width = Math.max(1, Math.round(this.video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(this.video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("瀏覽器無法繪製影片畫面。");
      context.drawImage(this.video, 0, 0, canvas.width, canvas.height);
      let dataUrl: string;
      try {
        dataUrl = canvas.toDataURL("image/png");
        const fit = getComputedStyle(this.video);
        canvas.style.objectFit = fit.objectFit;
        canvas.style.objectPosition = fit.objectPosition;
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== "SecurityError") throw error;
        this.view.host.setAttribute("data-frame-capture", "");
        try {
          // Ensure the closed menu and our captions are absent from the fallback capture.
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          if (!stillCurrent()) return;
          dataUrl = await this.captureVisibleVideo();
          if (!stillCurrent()) return;
          const image = new Image();
          image.src = dataUrl;
          await image.decode();
          canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          canvas.style.objectFit = "fill";
          context.drawImage(image, 0, 0);
        } finally { this.view.host.removeAttribute("data-frame-capture"); }
      }
      if (!stillCurrent()) return;
      const { regions } = await sendRuntimeRequest<TranslateImageResponse>({
        type: "TRANSLATE_VIDEO_FRAME", dataUrl, width: canvas.width, height: canvas.height
      });
      if (!stillCurrent()) return;
      if (!regions.length) throw new Error("這一格沒有辨識到可翻譯的文字。可換一格清楚的畫面再試。");
      const rendered = document.createElement("canvas");
      rendered.width = canvas.width; rendered.height = canvas.height;
      rendered.style.objectFit = canvas.style.objectFit;
      rendered.style.objectPosition = canvas.style.objectPosition;
      renderImageTranslation(rendered, canvas, regions);
      this.view.showTranslatedFrame(rendered);
      this.tell("已翻譯畫面文字，按播放即可關閉。");
    } catch (error) {
      if (stillCurrent()) this.tell(error instanceof Error ? error.message : "無法翻譯影片畫面。");
    } finally {
      if (revision === this.revision && !stillCurrent()) this.clear();
      this.pending = false;
    }
  }

  private captureVisibleVideo(): Promise<string> {
    const rect = this.video.getBoundingClientRect();
    const viewport = window.visualViewport;
    const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight;
    const x = rect.left - (viewport?.offsetLeft ?? 0), y = rect.top - (viewport?.offsetTop ?? 0);
    if (x < -1 || y < -1 || x + rect.width > width + 1 || y + rect.height > height + 1) {
      throw new Error("請將完整播放器移到可見範圍再試一次。");
    }
    const left = Math.max(0, x), top = Math.max(0, y);
    return sendRuntimeRequest<string>({ type: "CAPTURE_VIDEO_FRAME", crop: {
      x: left / width, y: top / height, width: (Math.min(width, x + rect.width) - left) / width,
      height: (Math.min(height, y + rect.height) - top) / height
    } });
  }

  private tell(message: string): void {
    this.view.frameStatus(message);
    this.statusTimer = setTimeout(() => {
      this.statusTimer = undefined;
      this.view.frameStatus("");
    }, 6500);
  }
}
