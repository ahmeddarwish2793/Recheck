## Step 1 – Extension skeleton with side panel and on/off switch (2026-12-14)

- **Manifest V3**, plain JavaScript, no framework or library.
- **UI lives in the Chrome side panel** (not a popup), so it stays open next to the chat. Clicking the toolbar icon opens it (`setPanelBehavior` in the service worker).
- **On/off state is stored in `chrome.storage.local`** under the key `enabled`. Default is **off** after install, so ReCheck never runs without the user knowing.
- **No messaging yet.** The side panel writes the value; the content script listens with `chrome.storage.onChanged`. Simpler than sending messages, enough for one shared value.
- **Content script only runs on `https://chatgpt.com/*`** and does not touch the page yet (only console logs), so no ChatGPT selectors are needed in this step.
- No custom icons yet; Chrome shows a default letter icon.