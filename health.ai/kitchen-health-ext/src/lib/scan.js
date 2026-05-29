/**
 * Page-scan logic extracted from content.js so it can be unit-tested.
 * Vite inlines this import into the content-script bundle; the final
 * dist/src/content.js contains no ESM export statements.
 */
import { extractFssai } from './fssai';

/**
 * Scan the current page for an FSSAI license and, if found, send a message
 * to the background service worker to fetch health data.
 *
 * @returns {string | null} The license number found, or null if none.
 */
export function scanAndReport() {
    const licenseNo = extractFssai(document.body.innerText);
    if (!licenseNo) return null;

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
    return licenseNo;
}
