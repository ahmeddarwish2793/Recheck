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


## Step 4 – Spring Boot backend skeleton (2026-12-15)

- **Spring Boot 4.2.0, Java 21 (LTS), Maven.** Starter `spring-boot-starter-webmvc` (Spring Boot 4 name for "Spring Web"); tests with `spring-boot-starter-webmvc-test` (JUnit 5 + MockMvc).
- Package `de.tudortmund.recheck`; REST controllers live in `api/`. First endpoint: `GET /api/health` → `{"status":"ok","service":"recheck-backend","version":"0.1.0"}`.
- **Docker:** multi-stage Dockerfile (Maven+JDK to build, JRE-only image to run). `docker-compose.yml` in the repo root starts the backend on port 8080; PostgreSQL will be added there later.
- **All backend calls go through the service worker** (`background.js`). The side panel (later the content script) sends a message (`{type: "CHECK_BACKEND"}`) and gets the result back. One place knows the backend URL; the content script on https://chatgpt.com couldn't call http://localhost directly anyway.
- **No CORS setup on the backend:** the extension declares `host_permissions: ["http://localhost:8080/*"]`, which lets the service worker call the backend without CORS headers. Revisit if the backend is ever deployed to a real server.
- fetch has a 3 s timeout; the panel shows a green/red dot and a "Check again" button.


## Step 5 – Instruction extraction with an LLM (2026-12-16, updated 2026-12-24)

- **LLM first, rules as fallback.** `LlmExtractor` sends the prompt to an LLM; `RuleBasedExtractor` (regex patterns) is used when no key is set or the LLM call fails, so the extension keeps working.
- **Provider: the university's Campus AI (KI:connect.nrw)**, free for TU Dortmund via API (tutor's advice, 2026-12-21). Replaces the paid OpenAI API planned first. Data stays with a university service, which is better for the study.
- **API: OpenAI-compatible Chat Completions** (`POST https://chat.kiconnect.nrw/api/v1/chat/completions`). The OpenAI Responses API is not supported by Campus AI (400 `unsupported_model`). Because the format is OpenAI-compatible, switching provider only means changing `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`.
- **Model: `qwen3.8-27b`** (default, configurable via `LLM_MODEL`). In a first test it extracted only the lasting rules ("formal tone", "avoid em dashes") in 5.4 s; `OpenAI GPT OSS 120B` wrongly kept the one-time task ("Shorten the paragraph") and took 12.9 s. GPT 6 Luna (mentioned by the tutor) was not in the model list for my key. Only one test prompt so far, so re-evaluate with real prompts.
- **Structured outputs** (`response_format: json_schema`, strict) force the answer `{"instructions":[{text, type, value}]}`; `type` is limited to the `InstructionType` enum. `value` is a plain string (`""` = none, converted to `null`) because nullable types may not be supported by every server. The parser also tolerates JSON wrapped in a code fence.
- **`ExtractionService`** chooses LLM or rules and reports it: `"source": "llm:<model>"` or `"rules"`.
- **API key only on the backend**, from the environment variable `LLM_API_KEY` (`.env` for Docker Compose, gitignored; `.env.example` committed). Never in the extension, never in Git.
- Timeout 30 s (Campus AI answered in 5–13 s), then fallback.
- **API:** `POST /api/extract` with `{"prompt": "..."}` → `{"instructions": [...], "source": "..."}`; empty prompt → 400.
- **Tests never call the real API**: the parser is tested with saved example answers, the fallback with a Mockito mock.
- Mockito is loaded as a Java agent in surefire (`pom.xml`), because newer JDKs block its self-attach.


## Step 6 – Show the instructions in the side panel (2026-12-24)

- **Flow:** content script captures the prompt → sends `{type: "EXTRACT", prompt, promptTime}` to the service worker → service worker calls `POST /api/extract` → saves the result in `chrome.storage.local` under `extraction` → side panel shows it via `storage.onChanged`. Same storage "pipe" as `lastPrompt` (step 3), so results also appear if the panel was closed.
- **`extraction` has three states:** `loading`, `done` (`instructions`, `source`) and `error` (`error`). The panel shows "Finding instructions…", the list, or a red error.
- **`promptTime` is the prompt's ID.** If a newer prompt was sent while an older extraction was still running, the older result is dropped, so the panel never shows instructions for the wrong prompt.
- The extension waits up to 40 s for `/api/extract`; the backend already falls back to rules after 30 s.
- Each instruction is a list item with a mark (`○` = not checked yet; ✓/✗ in step 8), the text and its type. The panel says who found them ("Found by qwen3.8-27b" or "simple rules (LLM not available)").
- List items are built with `createElement` + `textContent` (LLM output is never treated as HTML).
- Only the instructions of the **last** prompt are shown for now; keeping instructions across prompts per conversation comes later.


## Step 7 – Capture ChatGPT's finished answer (2026-12-25)

- **Selectors checked in DevTools:** answer text `div[data-markdown-text-style="assistant-message"]` (newest = last on the page), message ID from the ancestor `[data-chatgpt-selection-message-id]`, Stop button `button[aria-label="Stop"]`. All in `selectors.js`.
- **New file `content/reply.js`.** A `MutationObserver` on `<body>` (child list, text, `aria-label` attributes) starts when a prompt is sent and stops when the answer is complete, after 3 minutes, or when a newer prompt starts a new watch.
- **"Finished" = three conditions:** more answers on the page than at send time (so an old answer is never taken), no Stop button, and the text unchanged for 1.5 s (text can still arrive just after Stop disappears).
- The answer is read with `innerText` and saved as `lastReply` (`text`, `messageId`, `promptTime`, `time`) in `chrome.storage.local`. `promptTime` links it to its prompt.
- The side panel shows "Waiting for ChatGPT's answer…" / "Answer captured: N words" and the full text in a collapsible `<details>` box. The answer is not sent to the backend yet (step 8).
- **Known limitations:** `aria-label="Stop"` is English only (like Send); regenerated or edited answers aren't handled yet; `innerText` may include small UI text inside answers (e.g. code-block buttons). Revisit in step 14.