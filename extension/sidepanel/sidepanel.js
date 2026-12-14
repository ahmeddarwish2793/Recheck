// sidepanel/sidepanel.js
// Logic for the side panel: show the saved on/off state and save it
// when the user clicks the switch.

// Find the elements we need in sidepanel.html
const toggle = document.getElementById("toggle");
const statusText = document.getElementById("status");
const instructionsSection = document.getElementById("instructions-section");

// Update what the panel shows for a given state (true = on, false = off).
function showState(isOn) {
  toggle.checked = isOn;
  statusText.textContent = isOn
    ? "ReCheck is ON. It works on chatgpt.com."
    : "ReCheck is OFF. Turn it on to start.";
  instructionsSection.classList.toggle("disabled", !isOn);
}

// 1) When the panel opens: read the saved value and show it.
chrome.storage.local.get("enabled").then((stored) => {
  showState(stored.enabled === true);
});

// 2) When the user clicks the switch: save the new value.
//    Saving triggers chrome.storage.onChanged in the content script,
//    so the ChatGPT tab learns about it automatically.
toggle.addEventListener("change", async () => {
  const isOn = toggle.checked;
  await chrome.storage.local.set({ enabled: isOn });
  showState(isOn);
});