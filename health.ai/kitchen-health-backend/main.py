import asyncio
import re

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from health_data import generate_health_data

SIMULATED_DELAY_SECONDS = 1.5  # simulated scrape latency; tests override to 0
LICENSE_PATTERN = re.compile(r"^[0-9]{14}$")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

# CORS: scoped to Chromium extension origins. Credentials are not used,
# which also avoids the invalid wildcard-origin + credentials combination.
# The actual extension->backend fetch is authorized by the manifest's
# host_permissions for http://127.0.0.1:8000; this regex is defense-in-depth
# for requests that do carry a chrome-extension:// Origin header.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"chrome-extension://.*",
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "operational", "version": "1.0.0"}


@app.get("/check/{license_no}", tags=["Check"])
async def check_health_data(license_no: str):
    if not LICENSE_PATTERN.match(license_no):
        raise HTTPException(status_code=422, detail="license_no must be exactly 14 digits")
    await asyncio.sleep(SIMULATED_DELAY_SECONDS)
    return generate_health_data(license_no)
