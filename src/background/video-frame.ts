import type { RuntimeRequest } from "../shared/types";

type VideoCrop = Extract<RuntimeRequest, { type: "CAPTURE_VIDEO_FRAME" }>["crop"];

/** Keep the full tab capture in the background, and return only the video crop. */
export async function captureVideoFrame(crop: VideoCrop, sender: chrome.runtime.MessageSender): Promise<string> {
  const tab = sender.tab;
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || tab?.id === undefined
    || !sender.url || !/^https?:\/\//u.test(sender.url) || sender.url !== tab.url) {
    throw new Error("請在目前分頁的主播放器擷取畫面。");
  }
  if (!crop || ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)
    || crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0
    || crop.x + crop.width > 1.000001 || crop.y + crop.height > 1.000001) {
    throw new Error("請將完整播放器移到可見範圍再試一次。");
  }
  let changed = false;
  const tabChanged = ({ windowId }: chrome.tabs.OnActivatedInfo) => { if (windowId === tab.windowId) changed = true; };
  const verifyTab = async () => {
    const [active] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (changed || active?.id !== tab.id || active.url !== sender.url) throw new Error("請留在影片分頁再擷取畫面。");
  };
  let dataUrl: string;
  chrome.tabs.onActivated.addListener(tabChanged);
  try {
    await verifyTab();
    try { dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }); }
    catch {
      throw new Error("瀏覽器目前無法擷取此影片。請先點一次工具列上的墨貓翻譯圖示，再回到播放器重試。");
    }
    await verifyTab();
  } finally { chrome.tabs.onActivated.removeListener(tabChanged); }

  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  try {
    const x = Math.floor(bitmap.width * crop.x), y = Math.floor(bitmap.height * crop.y);
    const width = Math.min(bitmap.width - x, Math.ceil(bitmap.width * crop.width));
    const height = Math.min(bitmap.height - y, Math.ceil(bitmap.height * crop.height));
    const scale = Math.min(1, 1920 / Math.max(width, height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    const context = canvas.getContext("2d");
    if (!context || width < 1 || height < 1) throw new Error("瀏覽器無法裁切影片畫面。");
    context.drawImage(bitmap, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
    let binary = "";
    for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    return `data:image/png;base64,${btoa(binary)}`;
  } finally { bitmap.close(); }
}
