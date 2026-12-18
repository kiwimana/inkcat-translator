// Real signed update over the public HTTPS feed, in an isolated Firefox profile.
// The old signed version predates update_url. Override only this test profile's
// default update URL to exercise the same native downloader and signature checks.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startFirefox } from './lib/firefox.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(root, '.npm-cache/firefox-native-update-test');
const channel = JSON.parse(await fs.readFile(path.join(root, 'updates/channel.json'), 'utf8'));
const manifest = JSON.parse(await fs.readFile(path.join(root, 'dist-firefox-chatgpt/manifest.json'), 'utf8'));
await fs.mkdir(output, { recursive: true });
const oldPackage = process.argv[2];
assert.ok(oldPackage, 'Provide the local Mozilla-signed v1.17.2 XPI as the first argument');
const baseline = await fs.readFile(oldPackage);
assert.equal(crypto.createHash('sha256').update(baseline).digest('hex'), '19c09736e399aa549bba78b80841faee93446edc8cf478816f9a42bbdc127f6d', 'Unexpected v1.17.2 baseline XPI');
const feed = await (await fetch(channel.update_url, { cache: 'no-store' })).json();
assert.equal(feed.addons[channel.addon_id].updates[0].version, manifest.version, 'Publish the current signed release to the feed before running this test');
const prefs = {
  'extensions.update.url': channel.update_url,
  'extensions.update.background.url': channel.update_url,
  'extensions.update.enabled': false,
  'extensions.update.autoUpdateDefault': true,
};
let firefox;
const report = { passed: false, realAIRequests: 0, feed: channel.update_url };
const read = async () => JSON.parse(await firefox.executeAsync(`const done=arguments[arguments.length-1],api=window.wrappedJSObject.chrome;
  (async()=>{return {settings:(await api.runtime.sendMessage({type:'GET_SETTINGS'})).data,
    manifest:api.runtime.getManifest(),debug:(await api.runtime.sendMessage({type:'GET_TRANSLATION_DEBUG'})).data}})()
    .then(v=>done(JSON.stringify(v)),e=>done(JSON.stringify({error:String(e)})));`));
const assertSettings = data => {
  assert.equal(data.settings.activeProviderId, 'microsoft-web-translate');
  assert.equal(data.settings.targetLang, 'ja');
  assert.equal(data.settings.providers.find(p => p.id === 'chatgpt-desktop').model, 'native-update-test-model');
  assert.equal(data.settings.videoTranslation.fontSize, 32);
  assert.equal(data.settings.videoTranslation.preloadMode, 'stream');
  assert.equal(data.debug.tasks.length, 0);
};
try {
  firefox = await startFirefox(output, path.join(root, 'dist-firefox-chatgpt'), prefs, { installPackage: oldPackage });
  const profile = firefox.profile;
  report.browser = firefox.session.capabilities.browserVersion;
  report.stage = 'seed-settings';
  await firefox.command('WebDriver:Navigate', { url: firefox.base + 'options.html' });
  const seeded = await firefox.executeAsync(`const done=arguments[arguments.length-1];(async()=>{
    const api=window.wrappedJSObject.chrome;
    const settings=JSON.parse(JSON.stringify((await api.runtime.sendMessage({type:'GET_SETTINGS'})).data));
    settings.activeProviderId='microsoft-web-translate';settings.targetLang='ja';
    settings.providers.find(provider=>provider.id==='chatgpt-desktop').model='native-update-test-model';
    settings.videoTranslation={...settings.videoTranslation,enabled:false,fontSize:32,preloadMode:'stream',enabledSites:[],accountAutoSites:[]};
    await api.runtime.sendMessage(window.wrappedJSObject.JSON.parse(JSON.stringify({type:'SAVE_SETTINGS',settings})));
  })().then(()=>done(true),error=>done(String(error)));`);
  assert.equal(seeded, true);
  assertSettings(await read());
  report.stage = 'verify-baseline';
  // Firefox unloads the old extension's pages during the update.
  await firefox.command('WebDriver:Navigate', { url: 'about:blank' });
  await firefox.command('Marionette:SetContext', { value: 'chrome' });
  const before = JSON.parse(await firefox.executeAsync(`const done=arguments[arguments.length-1];(async()=>{
    const {AddonManager}=ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    const addon=await AddonManager.getAddonByID('${channel.addon_id}');
    addon.applyBackgroundUpdates=AddonManager.AUTOUPDATE_ENABLE;
    return {version:addon.version,signedState:addon.signedState,temporary:addon.temporarilyInstalled};
  })().then(value=>done(JSON.stringify(value)),error=>done(JSON.stringify({error:String(error)})));`));
  assert.equal(before.error, undefined);
  assert.equal(before.version, '1.17.2'); assert.equal(before.signedState, 2); assert.equal(before.temporary, false);
  report.stage = 'background-update';
  const updated = JSON.parse(await firefox.executeAsync(`const done=arguments[arguments.length-1];(async()=>{
    const {AddonManager,AddonManagerPrivate}=ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    Services.prefs.setBoolPref('extensions.update.enabled',true);
    await AddonManagerPrivate.backgroundUpdateCheck();
    for(let i=0;i<300;i++){const a=await AddonManager.getAddonByID('${channel.addon_id}');if(a.version==='${manifest.version}')
      return {version:a.version,signedState:a.signedState,temporary:a.temporarilyInstalled,active:a.isActive,updateURL:a.updateURL};
      await new Promise(r=>setTimeout(r,100));}throw Error('Firefox did not apply the signed background update');})()
      .then(v=>done(JSON.stringify(v)),e=>done(JSON.stringify({error:String(e)})));`, [], 60000));
  assert.equal(updated.error, undefined); assert.equal(updated.version, manifest.version);
  assert.equal(updated.signedState, 2); assert.equal(updated.temporary, false); assert.equal(updated.active, true);
  assert.equal(updated.updateURL, channel.update_url);
  report.nativeUpdate = updated;
  report.stage = 'verify-settings';
  await firefox.command('Marionette:SetContext', { value: 'content' });
  await firefox.command('WebDriver:Navigate', { url: firefox.base + 'options.html' });
  assertSettings(await read());
  await firefox.close(); firefox = undefined;
  report.stage = 'restart';
  firefox = await startFirefox(output, path.join(root, 'dist-firefox-chatgpt'), prefs, { profile, skipInstall: true });
  await firefox.command('WebDriver:Navigate', { url: firefox.base + 'options.html' });
  const after = await read(); assertSettings(after); assert.equal(after.manifest.version, manifest.version);
  assert.equal(after.manifest.browser_specific_settings.gecko.update_url, channel.update_url);
  report.settingsPreserved = true; report.restartPassed = true; report.passed = true;
  delete report.stage;
  console.log(JSON.stringify(report));
} catch (error) { report.error = String(error); throw error; }
finally { if (firefox) await firefox.close(); await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2)); }
