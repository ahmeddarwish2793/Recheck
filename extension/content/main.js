// content/main.js
// A content script: Chrome injects this file into every chatgpt.com page
// (see "content_scripts" in manifest.json). It runs next to ChatGPT's own code
// and can read the page. In step 1 it only reports whether ReCheck is on or off.

// Print the current state in the page's DevTools console.
function logState(isOn) {
  if (isOn) {
    console.log("[ReCheck] active on", window.location.href);
  } else {
    console.log("[ReCheck] switched off. Doing nothing.");
  }
}

// 1) When the page loads: read the saved switch value once.
chrome.storage.local.get("enabled").then((stored) => {
  logState(stored.enabled === true);
});

// 2) While the page is open: react when the user flips the switch
//    in the side panel. chrome.storage tells every part of the extension
//    about changes, so we do not need to send messages ourselves.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.enabled) {
    logState(changes.enabled.newValue === true);
  }
});