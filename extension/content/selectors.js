// content/selectors.js
// ALL ChatGPT page selectors live in this one file.
// When ChatGPT changes its page, this is the only file we should need to fix.
//
// A "selector" is the same kind of text you write in CSS to pick elements,
// e.g. 'button[aria-label="Send"]' = "a <button> whose aria-label is Send".
//
// Checked in DevTools on 2026-12-14:
//   Input box:   <div contenteditable="true" role="textbox" class="ProseMirror" aria-label="Ask ChatGPT" ...>
//   Send button: <button type="submit" aria-label="Send" ...>

const SELECTORS = {
  // The message box where the user types the prompt.
  // We don't use aria-label="Ask ChatGPT" here, because that text changes
  // with the user's language. ProseMirror + role="textbox" does not.
  inputBox: 'div.ProseMirror[contenteditable="true"][role="textbox"]',

  // The round arrow button that sends the prompt.
  // Note: aria-label="Send" is English. Users with ChatGPT in another
  // language may see a different label. We handle that later (step 14).
  sendButton: 'button[aria-label="Send"]',

  // One ChatGPT answer (the element that holds the answer's text).
  // There is one per answer in the chat; the LAST one is the newest.
  assistantMessage: 'div[data-markdown-text-style="assistant-message"]',

  // The element around an answer that carries its unique ID.
  messageIdHolder: '[data-chatgpt-selection-message-id]',

  // The square Stop button. It exists only while ChatGPT is writing.
  // Same language limitation as sendButton.
  stopButton: 'button[aria-label="Stop"]'
};