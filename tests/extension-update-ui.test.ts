// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupExtensionUpdateUI } from "../src/shared/extension-update-ui";
import { FIREFOX_UPDATE_URL, type ExtensionUpdateStatus } from "../src/shared/extension-update";
import { sendRuntimeMessage } from "../src/shared/messaging";
vi.mock("../src/shared/chatgpt-build", () => ({ CHATGPT_BUILD: true }));
vi.mock("../src/shared/messaging", () => ({ sendRuntimeMessage: vi.fn() }));
let root: HTMLDivElement;
let state: ExtensionUpdateStatus;
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(() => {
  document.body.innerHTML = "<div id='updates'></div>";
  root = document.querySelector<HTMLDivElement>("#updates")!;
  state = { browser: "firefox", currentVersion: "1.18.0", autoCheck: true, autoInstall: false, available: false };
  vi.stubGlobal("chrome", { runtime: { getManifest: () => ({ version: "1.18.0", browser_specific_settings: { gecko: { update_url: FIREFOX_UPDATE_URL } } }) }, tabs: { create: vi.fn(async () => ({})) } });
  vi.mocked(sendRuntimeMessage).mockImplementation(async () => state as never);
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
it("exposes Firefox native update settings without invoking a bridge installer", async () => {
  setupExtensionUpdateUI(root); await flush();
  expect(root.querySelector<HTMLButtonElement>("[data-update-firefox]")!.hidden).toBe(false);
  expect(root.querySelector<HTMLElement>("[data-update-auto-label]")!.hidden).toBe(true);
  expect(root.querySelector<HTMLElement>("[data-update-help]")!.textContent).toContain("原生自動更新");
  expect(root.querySelector("[data-update-firefox] code")!.textContent).toBe("about:addons");
  expect(chrome.tabs.create).not.toHaveBeenCalled();
  expect(vi.mocked(sendRuntimeMessage).mock.calls.map(([request]) => request.type)).toEqual(["GET_EXTENSION_UPDATE"]);
});
it("keeps native updates separate when GitHub version notifications are disabled", async () => {
  setupExtensionUpdateUI(root); await flush();
  const checkbox = root.querySelector<HTMLInputElement>("[data-update-check]")!;
  expect(checkbox.parentElement!.textContent).toContain("不影響 Firefox");
  checkbox.checked = false; checkbox.dispatchEvent(new Event("change")); await flush();
  expect(sendRuntimeMessage).toHaveBeenCalledWith({ type: "CONFIGURE_EXTENSION_UPDATE", autoCheck: false, autoInstall: false });
  expect(root.querySelector<HTMLButtonElement>("[data-update-firefox]")!.hidden).toBe(false);
});
it("leaves Chrome's native-bridge installer controls available", async () => {
  chrome.runtime.getManifest = () => ({ manifest_version: 3, name: "Fixture", version: "1.18.0" });
  state = { ...state, browser: "chrome" };
  setupExtensionUpdateUI(root); await flush();
  expect(root.querySelector<HTMLButtonElement>("[data-update-firefox]")!.hidden).toBe(true);
  expect(root.querySelector<HTMLElement>("[data-update-auto-label]")!.hidden).toBe(false);
  expect(root.querySelector<HTMLButtonElement>("[data-update-install]")!.hidden).toBe(false);
});
it("explains the bootstrap install for Firefox builds without an update source", async () => {
  chrome.runtime.getManifest = () => ({ manifest_version: 3, name: "Fixture", version: "1.17.2", browser_specific_settings: { gecko: {} } } as chrome.runtime.ManifestV3);
  setupExtensionUpdateUI(root); await flush();
  expect(root.querySelector<HTMLButtonElement>("[data-update-firefox]")!.hidden).toBe(true);
  expect(root.querySelector<HTMLElement>("[data-update-help]")!.textContent).toContain("正式簽署版");
});
