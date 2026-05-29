import hashlib
from random import Random

# "Active" weighted 3x to reflect that most licensed establishments are operating.
STATUSES = ["Active", "Active", "Active", "Suspended", "Under Review"]
SENTIMENTS = ["Positive", "Mixed", "Negative", "Excellent", "Poor"]


def _seed_from_license(license_no: str) -> int:
    digest = hashlib.sha256(license_no.encode("utf-8")).hexdigest()
    return int(digest, 16)


def generate_health_data(license_no: str) -> dict:
    """Deterministic simulated hygiene data, seeded by ``license_no``.

    Uses a local Random instance (no global RNG mutation) so the same
    license always yields the same result and the function is concurrency-safe.
    """
    rng = Random(_seed_from_license(license_no))
    score = round(rng.uniform(2.5, 5.0), 1)
    return {
        "health": {
            "license_no": license_no,
            "status": rng.choice(STATUSES),
            "rating": str(score),
        },
        "reviews": {
            "sentiment": rng.choice(SENTIMENTS),
            "review_count": rng.randint(15, 800),
            "platform": "Aggregated (Reddit, Google)",
        },
        "data_source": "simulated",
    }
