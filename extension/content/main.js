// content/main.js
// Starts everything on chatgpt.com. Loaded last (see manifest.json),
// so it can use what selectors.js and prompt.js defined.

// Is ReCheck switched on? Kept up to date from chrome.storage.
let recheckEnabled = false;

// Print the current state in the page's DevTools console.
function logState(isOn) {
  if (isOn) {
    console.log("[ReCheck] active on", window.location.href);
  } else {
    console.log("[ReCheck] switched off. Doing nothing.");
  }
}

// Called by prompt.js every time the user sends a prompt.
async function handlePrompt(promptText) {
  if (!recheckEnabled) {
    return; // switched off: ignore the prompt completely
  }
  console.log("[ReCheck] Prompt captured:\n" + promptText);

  // 1) Save the prompt in chrome.storage. The side panel shows it (step 3).
  const lastPrompt = {
    text: promptText,
    time: Date.now(),            // milliseconds since 1970; also the ID of this prompt
    url: window.location.href    // which chat it came from (used later)
  };
  await chrome.storage.local.set({ lastPrompt: lastPrompt });

  // 2) Ask the service worker to extract the instructions.
  //    Content scripts can't call our backend directly (chatgpt.com is https,
  //    the backend is http://localhost), so the service worker does it.
  //    We don't wait for the result here: it arrives in storage.
  try {
    chrome.runtime
        .sendMessage({ type: "EXTRACT", prompt: promptText, promptTime: lastPrompt.time })
        .catch((error) => console.warn("[ReCheck] Extraction message failed:", error));
  } catch (error) {
    // Happens after reloading the extension without reloading this tab
    // ("Extension context invalidated"). Reloading the ChatGPT tab fixes it.
    console.warn("[ReCheck] Could not reach the extension. Reload this tab.", error);
  }
}

// 1) When the page loads: read the saved switch value once.
chrome.storage.local.get("enabled").then((stored) => {
  recheckEnabled = stored.enabled === true;
  logState(recheckEnabled);
});

// 2) While the page is open: react when the user flips the switch.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.enabled) {
    recheckEnabled = changes.enabled.newValue === true;
    logState(recheckEnabled);
  }
});

// 3) Listen for sent prompts (always listening; handlePrompt checks the switch).
startPromptCapture(handlePrompt);