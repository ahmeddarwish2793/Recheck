// sidepanel/sidepanel.js
// Logic for the side panel: the on/off switch, the backend status,
// the last captured prompt, ChatGPT's answer and the instructions.

// Find the elements we need in sidepanel.html
const toggle = document.getElementById("toggle");
const statusText = document.getElementById("status");
const promptSection = document.getElementById("prompt-section");
const instructionsSection = document.getElementById("instructions-section");
const promptEmpty = document.getElementById("prompt-empty");
const promptBox = document.getElementById("prompt-box");
const promptTime = document.getElementById("prompt-time");
const promptText = document.getElementById("prompt-text");
const backendDot = document.getElementById("backend-dot");
const backendText = document.getElementById("backend-text");
const backendRetry = document.getElementById("backend-retry");
const instructionsMessage = document.getElementById("instructions-message");
const instructionsList = document.getElementById("instructions");
const instructionsSource = document.getElementById("instructions-source");
const replySection = document.getElementById("reply-section");
const replyStatus = document.getElementById("reply-status");
const replyDetails = document.getElementById("reply-details");
const replyText = document.getElementById("reply-text");

// The newest prompt and answer from storage. We keep both, because the
// answer section needs both to decide what to show (see showReply).
let currentPrompt = null;
let currentReply = null;

// ---------- On/off switch ----------

// Update what the panel shows for a given state (true = on, false = off).
function showState(isOn) {
  toggle.checked = isOn;
  statusText.textContent = isOn
      ? "ReCheck is ON. It works on chatgpt.com."
      : "ReCheck is OFF. Turn it on to start.";
  promptSection.classList.toggle("disabled", !isOn);
  replySection.classList.toggle("disabled", !isOn);
  instructionsSection.classList.toggle("disabled", !isOn);
}

// When the user clicks the switch: save the new value.
toggle.addEventListener("change", async () => {
  const isOn = toggle.checked;
  await chrome.storage.local.set({ enabled: isOn });
  showState(isOn);
});

// ---------- Backend status ----------

// Ask the service worker to check the backend, then show the result.
// The panel does not call the backend itself: all backend calls go
// through the service worker (background.js), our single "hub".
async function checkBackend() {
  backendDot.className = "dot";
  backendText.textContent = "Backend: checking…";
  try {
    const result = await chrome.runtime.sendMessage({ type: "CHECK_BACKEND" });
    if (result && result.ok) {
      backendDot.className = "dot ok";
      backendText.textContent = "Backend: connected (v" + result.data.version + ")";
    } else {
      backendDot.className = "dot error";
      backendText.textContent = "Backend: not reachable";
      console.warn("[ReCheck]", result ? result.error : "No answer from service worker");
    }
  } catch (error) {
    // sendMessage itself failed (e.g. service worker crashed)
    backendDot.className = "dot error";
    backendText.textContent = "Backend: not reachable";
    console.warn("[ReCheck] Message to service worker failed:", error);
  }
}

backendRetry.addEventListener("click", checkBackend);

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

// ---------- ChatGPT's answer ----------

// Count words: split at any whitespace, ignore empty pieces.
function countWords(text) {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

// Show the answer status for the current prompt:
//   no prompt yet                       -> "No answer yet."
//   answer belongs to the current prompt -> "Answer captured: 123 words" + text
//   otherwise                           -> "Waiting for ChatGPT's answer…"
function showReply() {
  if (!currentPrompt) {
    replyStatus.textContent = "No answer yet.";
    replyStatus.className = "empty";
    replyDetails.hidden = true;
    return;
  }
  if (!currentReply || currentReply.promptTime !== currentPrompt.time) {
    replyStatus.textContent = "Waiting for ChatGPT's answer…";
    replyStatus.className = "empty loading";
    replyDetails.hidden = true;
    return;
  }
  replyStatus.textContent = "Answer captured: " + countWords(currentReply.text) + " words";
  replyStatus.className = "empty";
  replyText.textContent = currentReply.text; // textContent: never run HTML
  replyDetails.hidden = false;
}

// ---------- Instructions ----------

// Show a one-line message in the Instructions section (and hide the list).
// kind: "" (normal grey), "loading" (italic) or "error" (red)
function showInstructionsMessage(text, kind) {
  instructionsList.replaceChildren(); // remove all old <li>
  instructionsSource.hidden = true;
  instructionsMessage.textContent = text;
  instructionsMessage.className = "empty " + kind;
  instructionsMessage.hidden = false;
}

// Build one <li> for an instruction { text, type, value }:
//   <li class="instruction">
//     <span class="mark">○</span>
//     <div><span class="instruction-text">Avoid em dashes</span>
//          <span class="instruction-type">NO_EM_DASH</span></div>
//   </li>
// We build it with createElement + textContent, never innerHTML,
// because the text comes from the LLM (see the security note in step 3).
function createInstructionItem(instruction) {
  const item = document.createElement("li");
  item.className = "instruction";

  const mark = document.createElement("span");
  mark.className = "mark";
  mark.textContent = "○"; // not checked yet; becomes ✓ / ✗ in step 8
  mark.title = "Not checked yet";

  const body = document.createElement("div");
  const text = document.createElement("span");
  text.className = "instruction-text";
  text.textContent = instruction.text;
  const type = document.createElement("span");
  type.className = "instruction-type";
  type.textContent = instruction.type;
  body.append(text, type);

  item.append(mark, body);
  return item;
}

// Show the "extraction" object from storage (written by background.js).
function showExtraction(extraction) {
  if (!extraction) {
    showInstructionsMessage(
        "No instructions yet. They will appear here after you send a prompt on ChatGPT.", "");
    return;
  }

  if (extraction.status === "loading") {
    showInstructionsMessage("Finding instructions…", "loading");
    return;
  }

  if (extraction.status === "error") {
    showInstructionsMessage(
        "Could not get instructions. Is the backend running? (" + extraction.error + ")", "error");
    return;
  }

  // status === "done"
  if (extraction.instructions.length === 0) {
    showInstructionsMessage("No lasting instructions found in this prompt.", "");
    return;
  }

  instructionsMessage.hidden = true;
  const items = extraction.instructions.map(createInstructionItem);
  instructionsList.replaceChildren(...items); // replace old list with new items

  // "llm:qwen3.8-27b" -> "Found by qwen3.8-27b", "rules" -> fallback note
  instructionsSource.textContent = extraction.source === "rules"
      ? "Found by simple rules (LLM not available)"
      : "Found by " + extraction.source.replace("llm:", "");
  instructionsSource.hidden = false;
}

// ---------- Start ----------

// 1) When the panel opens: read all saved values at once and show them.
chrome.storage.local.get(["enabled", "lastPrompt", "lastReply", "extraction"]).then((stored) => {
  showState(stored.enabled === true);
  showPrompt(stored.lastPrompt);
  currentPrompt = stored.lastPrompt || null;
  currentReply = stored.lastReply || null;
  showReply();
  showExtraction(stored.extraction);
});

// Check the backend once when the panel opens.
checkBackend();

// 2) While the panel is open: update when something changes in storage
//    (a new prompt, a new answer, new instructions, or the switch changed elsewhere).
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }
  if (changes.lastPrompt) {
    showPrompt(changes.lastPrompt.newValue);
    currentPrompt = changes.lastPrompt.newValue || null;
    showReply();
  }
  if (changes.lastReply) {
    currentReply = changes.lastReply.newValue || null;
    showReply();
  }
  if (changes.extraction) {
    showExtraction(changes.extraction.newValue);
  }
  if (changes.enabled) {
    showState(changes.enabled.newValue === true);
  }
});