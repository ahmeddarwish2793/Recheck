// content/prompt.js
// F1 – Prompt capture: notice when the user sends a prompt and read its text.
//
// The user can send in two ways:
//   1. clicking the Send button
//   2. pressing Enter in the input box (Shift+Enter only makes a new line)
// We listen for both.

// Read the text the user typed in the input box.
// Returns "" if the box can't be found or is empty.
function readPromptText() {
  const inputBox = document.querySelector(SELECTORS.inputBox);
  if (!inputBox) {
    console.warn("[ReCheck] Input box not found. Check SELECTORS.inputBox in selectors.js.");
    return "";
  }
  // innerText gives the text as the user sees it, with line breaks.
  return inputBox.innerText.trim();
}

// Remember the last captured prompt and when, so one send is not counted twice
// (for example if a single send triggers both our click and our key listener).
let lastPrompt = "";
let lastPromptTime = 0;

// Read the prompt and hand it to onPromptSent (a function from main.js).
function capturePrompt(onPromptSent) {
  const text = readPromptText();
  if (text === "") {
    return; // nothing typed, nothing to capture
  }

  const now = Date.now();
  if (text === lastPrompt && now - lastPromptTime < 1000) {
    return; // same prompt less than 1 second ago: a duplicate
  }
  lastPrompt = text;
  lastPromptTime = now;

  onPromptSent(text);
}

// Start listening. Called once by main.js.
function startPromptCapture(onPromptSent) {
  // Way 1: click on the Send button.
  // We listen on the whole document, not on the button itself, because
  // ChatGPT removes and re-creates the button all the time (it is only
  // there while the box contains text). "closest" checks whether the click
  // happened on the Send button or on something inside it (like the arrow icon).
  //
  // "true" at the end = capture phase: our listener runs BEFORE ChatGPT's own
  // code, so the text is still in the box when we read it.
  document.addEventListener(
    "click",
    (event) => {
      if (event.target.closest(SELECTORS.sendButton)) {
        capturePrompt(onPromptSent);
      }
    },
    true
  );

  // Way 2: Enter key inside the input box.
  document.addEventListener(
    "keydown",
    (event) => {
      const inInputBox = event.target.closest(SELECTORS.inputBox);
      const isSendKey =
        event.key === "Enter" &&
        !event.shiftKey &&     // Shift+Enter = new line, not send
        !event.isComposing;    // Enter while typing e.g. Japanese/Chinese characters = confirm, not send
      if (inInputBox && isSendKey) {
        capturePrompt(onPromptSent);
      }
    },
    true
  );

  console.log("[ReCheck] Prompt capture started.");
}