// content/main.js
// Starts everything on chatgpt.com. Loaded last (see manifest.json),
// so it can use what selectors.js, prompt.js and reply.js defined.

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

  const promptTime = Date.now(); // milliseconds since 1970; also the ID of this prompt

  // 1) Start watching for ChatGPT's answer right now, before it appears.
  //    (Must happen before any "await", while the new answer isn't on the page yet.)
  watchForReply((reply) => handleReply(reply, promptTime));

  // 2) Save the prompt in chrome.storage. The side panel shows it (step 3).
  const lastPrompt = {
    text: promptText,
    time: promptTime,
    url: window.location.href    // which chat it came from (used later)
  };
  await chrome.storage.local.set({ lastPrompt: lastPrompt });

  // 3) Ask the service worker to extract the instructions (step 6).
  //    We don't wait for the result here: it arrives in storage.
  try {
    chrome.runtime
        .sendMessage({ type: "EXTRACT", prompt: promptText, promptTime: promptTime })
        .catch((error) => console.warn("[ReCheck] Extraction message failed:", error));
  } catch (error) {
    // Happens after reloading the extension without reloading this tab
    // ("Extension context invalidated"). Reloading the ChatGPT tab fixes it.
    console.warn("[ReCheck] Could not reach the extension. Reload this tab.", error);
  }
}

// Called by reply.js when ChatGPT's answer to a prompt is complete.
async function handleReply(reply, promptTime) {
  if (!recheckEnabled) {
    return; // switched off while ChatGPT was writing
  }
  console.log("[ReCheck] Answer captured (" + reply.text.length + " characters):\n" + reply.text);

  // Save it for the side panel (and for checking in step 8).
  // promptTime links the answer to the prompt it belongs to.
  await chrome.storage.local.set({
    lastReply: {
      text: reply.text,
      messageId: reply.messageId,
      promptTime: promptTime,
      time: Date.now()
    }
  });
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