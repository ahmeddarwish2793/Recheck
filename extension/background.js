// background.js
// The service worker: the extension's "hub". It runs in the background,
// separate from any web page. In step 1 it only does two small jobs.

// Job 1: when the user clicks the ReCheck icon in the toolbar,
// open the side panel (instead of doing nothing).
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error("[ReCheck] Could not set panel behavior:", error));

// Job 2: when the extension is installed for the first time,
// save a default value for the on/off switch.
// We start with ReCheck switched OFF, so it never runs without the user knowing.
chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get("enabled");
  if (stored.enabled === undefined) {
    await chrome.storage.local.set({ enabled: false });
    console.log("[ReCheck] Installed. Switch is OFF by default.");
  }
});