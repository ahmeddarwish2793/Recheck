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

  // Save the prompt in chrome.storage. The side panel listens for this
  // change and shows the prompt. If the panel is closed, the prompt
  // waits in storage and appears when the panel is opened.
  const lastPrompt = {
    text: promptText,
    time: Date.now(),            // milliseconds since 1970, easy to store
    url: window.location.href    // which chat it came from (used later, step 6)
  };
  await chrome.storage.local.set({ lastPrompt: lastPrompt });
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