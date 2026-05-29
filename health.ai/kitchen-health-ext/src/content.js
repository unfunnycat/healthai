import { extractFssai } from './lib/fssai';

function findFssaiOnPage() {
    const licenseNo = extractFssai(document.body.innerText);
    if (!licenseNo) return;

    console.log("FSSAI Found:", licenseNo);
    chrome.runtime.sendMessage(
        { action: "FETCH_HEALTH_DATA", licenseNo },
        (response) => {
            if (response?.success) {
                console.log("Health Data Successfully Fetched and Stored");
            } else {
                console.error("Failed to fetch health data", response?.error);
            }
        }
    );
}

// Run after the SPA (Zomato/Swiggy) has rendered its footer.
window.addEventListener('load', () => {
    setTimeout(findFssaiOnPage, 2000);
});
