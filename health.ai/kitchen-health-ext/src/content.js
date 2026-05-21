// This regex specifically targets 14-digit FSSAI numbers
const FSSAI_REGEX = /\b\d{14}\b/;

function findFssaiOnPage() {
    // Look for fssai text nearby to avoid false positives
    const bodyText = document.body.innerText;
    
    // Zomato and Swiggy usually display FSSAI near "License" or "FSSAI" text
    if (bodyText.toLowerCase().includes('fssai') || bodyText.toLowerCase().includes('license')) {
        const match = bodyText.match(FSSAI_REGEX);

        if (match) {
            const licenseNo = match[0];
            console.log("FSSAI Found:", licenseNo);
            
            // Send to your Python 3.14 FastAPI backend
            chrome.runtime.sendMessage({ 
                action: "FETCH_HEALTH_DATA", 
                licenseNo: licenseNo 
            }, (response) => {
                if (response?.success) {
                    console.log("Health Data Successfully Fetched and Stored");
                } else {
                    console.error("Failed to fetch health data", response?.error);
                }
            });
        }
    }
}

// Run the scraper when the page finishes loading
window.addEventListener('load', () => {
    // Adding a slight delay to allow React/SPA frameworks on Zomato/Swiggy to render the footer
    setTimeout(findFssaiOnPage, 2000);
});