## Step 1 – Extension skeleton with side panel and on/off switch (2026-12-14)

- **Manifest V3**, plain JavaScript, no framework or library.
- **UI lives in the Chrome side panel** (not a popup), so it stays open next to the chat. Clicking the toolbar icon opens it (`setPanelBehavior` in the service worker).
- **On/off state is stored in `chrome.storage.local`** under the key `enabled`. Default is **off** after install, so ReCheck never runs without the user knowing.
- **No messaging yet.** The side panel writes the value; the content script listens with `chrome.storage.onChanged`. Simpler than sending messages, enough for one shared value.
- **Content script only runs on `https://chatgpt.com/*`** and does not touch the page yet (only console logs), so no ChatGPT selectors are needed in this step.
- No custom icons yet; Chrome shows a default letter icon.


## Step 2 – Capture the prompt (2026-12-14)

- **Selectors checked in DevTools**, kept in `content/selectors.js` only. Input box: `div.ProseMirror[contenteditable="true"][role="textbox"]`. Send button: `button[aria-label="Send"]`.
- Input box selector avoids `aria-label="Ask ChatGPT"` because that text depends on the UI language. The Send button has no language-independent attribute yet (no `id`/`data-testid`); known limitation, revisit in step 14.
- **Two ways to send are captured:** click on Send, and Enter (not Shift+Enter, not during IME composition) in the input box.
- **Event delegation on `document`, capture phase.** ChatGPT re-creates the Send button often, so we don't attach to the button itself. Capture phase makes our code run before ChatGPT clears the box.
- Text is read with `innerText` (keeps line breaks as the user sees them), trimmed; empty prompts ignored; the same prompt within 1 s counted once.
- Listeners are always attached; `main.js` ignores prompts while ReCheck is off. Simpler than adding/removing listeners.
- Content scripts split into `selectors.js`, `prompt.js`, `main.js`, loaded in that order; they share one scope, so later files can use what earlier files define.


## Step 3 – Show the prompt in the side panel (2026-12-15)

- **Content script → side panel via `chrome.storage`, not messages.** The content script saves `lastPrompt` (`{ text, time, url }`) in `chrome.storage.local`; the panel shows it on open and updates through `chrome.storage.onChanged`. This also works when the panel is closed while the prompt is sent (a message would get lost then).
- Only the **last** prompt is kept for now. A list per conversation comes with the instruction store (step 6).
- The chat URL is saved with the prompt already, so step 6 can tell conversations apart.
- Prompt is shown with `textContent`, never `innerHTML`, so text in a prompt can't inject HTML into the panel.
- Long prompts: line breaks kept (`white-space: pre-wrap`), box scrolls after 200 px.