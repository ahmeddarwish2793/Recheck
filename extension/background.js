// background.js
// The service worker: the extension's "hub". It runs in the background,
// separate from any web page. All calls to our backend go through here.

// Where the backend runs. Only this file knows the address.
const BACKEND_URL = "http://localhost:8080";

// ---------- Setup ----------

// When the user clicks the ReCheck icon in the toolbar, open the side panel.
chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error("[ReCheck] Could not set panel behavior:", error));

// On first install: switch ReCheck OFF by default,
// so it never runs without the user knowing.
chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get("enabled");
  if (stored.enabled === undefined) {
    await chrome.storage.local.set({ enabled: false });
    console.log("[ReCheck] Installed. Switch is OFF by default.");
  }
});

// ---------- Backend calls ----------

// Ask the backend if it is running.
// Returns { ok: true, data: {...} } or { ok: false, error: "..." }.
async function checkBackendHealth() {
  try {
    const response = await fetch(BACKEND_URL + "/api/health", {
      // Give up after 3 seconds instead of waiting forever
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) {
      return { ok: false, error: "Backend answered with HTTP " + response.status };
    }
    const data = await response.json(); // turn the JSON text into a JS object
    return { ok: true, data: data };
  } catch (error) {
    // fetch throws if the backend is not running or the timeout hit
    return { ok: false, error: "Backend not reachable (" + error.message + ")" };
  }
}

// ---------- Messages ----------

// Other parts of the extension (side panel, later the content script)
// send us messages like { type: "CHECK_BACKEND" }. We do the work and answer.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CHECK_BACKEND") {
    checkBackendHealth().then(sendResponse);
    // "return true" tells Chrome: the answer comes later (after fetch finishes),
    // keep the line open. Without it, the side panel would get no answer.
    return true;
  }
  // Unknown message type: no answer.
  return false;
});