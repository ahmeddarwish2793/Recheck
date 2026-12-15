// sidepanel/sidepanel.js
// Logic for the side panel: the on/off switch and the last captured prompt.

// Find the elements we need in sidepanel.html
const toggle = document.getElementById("toggle");
const statusText = document.getElementById("status");
const promptSection = document.getElementById("prompt-section");
const instructionsSection = document.getElementById("instructions-section");
const promptEmpty = document.getElementById("prompt-empty");
const promptBox = document.getElementById("prompt-box");
const promptTime = document.getElementById("prompt-time");
const promptText = document.getElementById("prompt-text");

// ---------- On/off switch ----------

// Update what the panel shows for a given state (true = on, false = off).
function showState(isOn) {
  toggle.checked = isOn;
  statusText.textContent = isOn
    ? "ReCheck is ON. It works on chatgpt.com."
    : "ReCheck is OFF. Turn it on to start.";
  promptSection.classList.toggle("disabled", !isOn);
  instructionsSection.classList.toggle("disabled", !isOn);
}

// When the user clicks the switch: save the new value.
toggle.addEventListener("change", async () => {
  const isOn = toggle.checked;
  await chrome.storage.local.set({ enabled: isOn });
  showState(isOn);
});

// ---------- Last prompt ----------

// Show a prompt object { text, time, url } in the panel.
// If there is no prompt yet, show the "No prompt yet" message instead.
function showPrompt(lastPrompt) {
  if (!lastPrompt) {
    promptEmpty.hidden = false;
    promptBox.hidden = true;
    return;
  }
  // textContent (not innerHTML): the prompt is shown as plain text,
  // so HTML inside a prompt (e.g. "<b>hi</b>") is never run or rendered.
  promptText.textContent = lastPrompt.text;
  promptTime.textContent = "Sent at " + new Date(lastPrompt.time).toLocaleTimeString();
  promptEmpty.hidden = true;
  promptBox.hidden = false;
}

// ---------- Start ----------

// 1) When the panel opens: read both saved values at once and show them.
chrome.storage.local.get(["enabled", "lastPrompt"]).then((stored) => {
  showState(stored.enabled === true);
  showPrompt(stored.lastPrompt);
});

// 2) While the panel is open: update when something changes in storage
//    (a new prompt from the ChatGPT tab, or the switch changed elsewhere).
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }
  if (changes.lastPrompt) {
    showPrompt(changes.lastPrompt.newValue);
  }
  if (changes.enabled) {
    showState(changes.enabled.newValue === true);
  }
});