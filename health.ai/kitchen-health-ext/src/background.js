const keyForTab = (tabId) => `result_${tabId}`;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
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
                const msg = chrome.runtime.lastError ? chrome.runtime.lastError.message : err.toString();
                sendResponse({ success: false, error: msg });
            }
            );
        });

    return true; // keep the message channel open for the async response
});

// Drop a tab's stored result when the tab closes.
chrome.tabs.onRemoved.addListener((tabId) => {
    chrome.storage.local.remove(keyForTab(tabId));
});
