from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import settings
import random
import asyncio

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)

# CORS Configuration for Chromium Extension
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict this in production to the extension ID
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "operational", "version": "1.0.0"}

@app.get("/check/{license_no}", tags=["Check"])
async def check_health_data(license_no: str):
    # Simulate a web scraping delay (Reddit, Google Reviews, FSSAI)
    await asyncio.sleep(1.5)
    
    # Mocking data generation since no real database or scraper is fully configured
    # In a real scenario, we'd use httpx + bs4 here to scrape reddit/google for `license_no`
    
    # Generate some plausible looking data
    statuses = ["Active", "Active", "Active", "Suspended", "Under Review"]
    sentiments = ["Positive", "Mixed", "Negative", "Excellent", "Poor"]
    
    score = round(random.uniform(2.5, 5.0), 1)
    status = random.choice(statuses)
    
    return {
        "health": {
            "license_no": license_no,
            "status": status,
            "rating": str(score)
        },
        "reviews": {
            "sentiment": random.choice(sentiments),
            "review_count": random.randint(15, 800),
            "platform": "Aggregated (Reddit, Google)"
        }
    }