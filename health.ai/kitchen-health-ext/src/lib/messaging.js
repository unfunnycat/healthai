/**
 * Shared messaging helpers for the MV3 extension.
 * Exported so background.js can import them and tests can exercise them directly.
 */

export const keyForTab = (tabId) => `result_${tabId}`;

/**
 * Handle an incoming runtime message.
 * This is the exact logic previously inlined in background.js.
 *
 * @param {object} request
 * @param {{ tab?: { id?: number } }} sender
 * @param {(response: unknown) => void} sendResponse
 * @returns {boolean | undefined}
 */
export function handleMessage(request, sender, sendResponse) {
    if (request.action !== "FETCH_HEALTH_DATA") return;

    const tabId = sender.tab?.id;
    if (tabId === undefined) {
        sendResponse({ success: false, error: "No tab context" });
        return false;
    }
    const key = keyForTab(tabId);

    fetch(`http://127.0.0.1:8000/check/${request.licenseNo}`)
        .then((res) => {
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        })
        .then((data) => {
            chrome.storage.local.set(
                { [key]: { licenseNo: request.licenseNo, data, error: null, ts: Date.now() } },
                () => {
                    if (chrome.runtime.lastError) {
                        sendResponse({ success: false, error: chrome.runtime.lastError.message });
                    } else {
                        sendResponse({ success: true, data });
                    }
                }
            );
        })
        .catch((err) => {
            console.error("Backend unreachable:", err);
            chrome.storage.local.set(
                { [key]: { licenseNo: request.licenseNo, data: null, error: "Backend unreachable", ts: Date.now() } },
                () => {
                    const msg = chrome.runtime.lastError
                        ? chrome.runtime.lastError.message
                        : err.toString();
                    sendResponse({ success: false, error: msg });
                }
            );
        });

    return true; // keep the message channel open for the async response
}

/**
 * Remove a tab's stored result when the tab closes.
 * @param {number} tabId
 */
export function removeTabResult(tabId) {
    chrome.storage.local.remove(keyForTab(tabId));
}
