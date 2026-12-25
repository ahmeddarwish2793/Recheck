// content/reply.js
// F5 – Reply capture: wait until ChatGPT has FINISHED writing its answer,
// then read the full answer text.
//
// The problem: ChatGPT "streams" its answer, adding a few words at a time.
// If we read too early we only get half the answer. There is no
// "answer finished" event we could listen to, so we watch the page:
//
//   A new answer counts as finished when
//   1) there are more answers on the page than when the prompt was sent,
//   2) the Stop button is gone (ChatGPT says it's done), and
//   3) the answer text hasn't changed for REPLY_STABLE_MS milliseconds
//      (safety margin: sometimes text still arrives just after Stop disappears).

const REPLY_STABLE_MS = 1500;      // text must stay unchanged this long
const REPLY_TIMEOUT_MS = 180000;   // give up after 3 minutes

// The watch that is currently running (only one at a time).
let activeReplyWatch = null;

// All answers on the page, as a list.
function getAssistantMessages() {
    return document.querySelectorAll(SELECTORS.assistantMessage);
}

// Is ChatGPT still writing? (The Stop button exists only while it writes.)
function isGenerating() {
    return document.querySelector(SELECTORS.stopButton) !== null;
}

// Start watching for the answer to the prompt that was just sent.
// Must be called at the moment the prompt is sent, BEFORE the new answer
// appears (prompt.js runs in the capture phase, so this is the case).
// onReplyFinished({ text, messageId }) is called once, when the answer is complete.
function watchForReply(onReplyFinished) {
    // A new prompt replaces any older watch that hasn't finished yet.
    if (activeReplyWatch) {
        activeReplyWatch.stop();
    }

    const answersBefore = getAssistantMessages().length;
    let lastText = null;       // answer text at the last check
    let stableTimer = null;    // timer that fires when the text stayed unchanged

    // Called after every change on the page (see MutationObserver below).
    function check() {
        const answers = getAssistantMessages();
        if (answers.length <= answersBefore) {
            return; // 1) the new answer isn't on the page yet
        }
        if (isGenerating()) {
            clearTimeout(stableTimer); // 2) still writing: wait
            stableTimer = null;
            return;
        }
        const text = answers[answers.length - 1].innerText.trim();
        if (text === "") {
            return;
        }
        if (text !== lastText) {
            // 3) text changed (or first time we see it): start counting again
            lastText = text;
            clearTimeout(stableTimer);
            stableTimer = setTimeout(finishIfStillDone, REPLY_STABLE_MS);
        }
    }

    // Runs when the text stayed the same for REPLY_STABLE_MS. Check once more.
    function finishIfStillDone() {
        const answers = getAssistantMessages();
        const latest = answers[answers.length - 1];
        if (isGenerating() || !latest || latest.innerText.trim() !== lastText) {
            return; // something changed in the meantime; check() will run again
        }
        const idHolder = latest.closest(SELECTORS.messageIdHolder);
        const messageId = idHolder ? idHolder.getAttribute("data-chatgpt-selection-message-id") : null;
        stop();
        onReplyFinished({ text: lastText, messageId: messageId });
    }

    // A MutationObserver calls check() whenever the page changes:
    //   childList      = elements added or removed (new answer, Stop button gone)
    //   characterData  = text inside an element changed
    //   attributes + attributeFilter = an aria-label changed (in case ChatGPT
    //                    turns the Stop button back into Send instead of replacing it)
    //   subtree        = anywhere inside <body>, not only its direct children
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-label"],
        subtree: true
    });

    // Safety net: never watch forever (e.g. ChatGPT shows an error instead).
    const timeoutTimer = setTimeout(() => {
        console.warn("[ReCheck] No finished answer after 3 minutes. Stopped waiting.");
        stop();
    }, REPLY_TIMEOUT_MS);

    function stop() {
        observer.disconnect();
        clearTimeout(stableTimer);
        clearTimeout(timeoutTimer);
        activeReplyWatch = null;
    }

    activeReplyWatch = { stop: stop };
    console.log("[ReCheck] Waiting for ChatGPT's answer…");
}