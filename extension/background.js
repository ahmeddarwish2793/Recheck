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

// Send a prompt to the backend and get the lasting instructions back.
// Returns the backend's JSON: { instructions: [...], source: "..." }.
// Throws an Error if something goes wrong (caught in extractAndStore).
async function fetchInstructions(promptText) {
  const response = await fetch(BACKEND_URL + "/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: promptText }), // JS object -> JSON text
    // The LLM can take several seconds. The backend itself gives up on the
    // LLM after 30 s and uses its rules, so 40 s here is always enough.
    signal: AbortSignal.timeout(40000)
  });
  if (!response.ok) {
    throw new Error("Backend answered with HTTP " + response.status);
  }
  return response.json();
}

// Extract the instructions of one prompt and save the result in storage,
// where the side panel picks it up (same idea as lastPrompt in step 3).
//
// "extraction" in storage always has one of three states:
//   { status: "loading", promptTime }
//   { status: "done",    promptTime, instructions: [...], source }
//   { status: "error",   promptTime, error: "..." }
async function extractAndStore(promptText, promptTime) {
  await chrome.storage.local.set({
    extraction: { status: "loading", promptTime: promptTime }
  });

  let result;
  try {
    const data = await fetchInstructions(promptText);
    result = {
      status: "done",
      promptTime: promptTime,
      instructions: data.instructions,
      source: data.source
    };
  } catch (error) {
    console.warn("[ReCheck] Extraction failed:", error);
    result = { status: "error", promptTime: promptTime, error: error.message };
  }

  // If the user sent ANOTHER prompt while we were waiting, a newer
  // extraction is already running. Then this old result is outdated: drop it.
  const stored = await chrome.storage.local.get("extraction");
  if (stored.extraction && stored.extraction.promptTime !== promptTime) {
    console.log("[ReCheck] Dropping outdated extraction result.");
    return;
  }
  await chrome.storage.local.set({ extraction: result });
}

// ---------- Messages ----------

// Other parts of the extension send us messages. We do the work and answer.
//   { type: "CHECK_BACKEND" }                  from the side panel
//   { type: "EXTRACT", prompt, promptTime }    from the content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CHECK_BACKEND") {
    checkBackendHealth().then(sendResponse);
    // "return true" tells Chrome: the answer comes later (after fetch finishes),
    // keep the line open. Without it, the side panel would get no answer.
    return true;
  }

  if (message.type === "EXTRACT") {
    // The result goes to storage, not back to the content script.
    // We still answer when done, which also keeps the service worker
    // awake while it waits for the backend.
    extractAndStore(message.prompt, message.promptTime).then(() => sendResponse({ ok: true }));
    return true;
  }

  // Unknown message type: no answer.
  return false;
});