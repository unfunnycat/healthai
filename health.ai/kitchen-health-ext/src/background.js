chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "FETCH_HEALTH_DATA") {
        // Querying your local FastAPI server
        fetch(`http://127.0.0.1:8000/check/${request.licenseNo}`)
            .then(res => {
                if (!res.ok) throw new Error("Network response was not ok");
                return res.json();
            })
            .then(data => {
                // Save the result to local storage so the popup can read it
                chrome.storage.local.set({ lastResult: data }, () => {
                    sendResponse({ success: true, data: data });
                });
            })
            .catch(err => {
                console.error("Backend unreachable:", err);
                chrome.storage.local.set({ lastError: "Backend unreachable" }, () => {
                    sendResponse({ success: false, error: err.toString() });
                });
            });
            
        return true; // Keeps the message channel open for async response
    }
}); 