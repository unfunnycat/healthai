from health_data import generate_health_data, STATUSES, SENTIMENTS


def test_deterministic_for_same_license():
    assert generate_health_data("12345678901234") == generate_health_data("12345678901234")


def test_license_is_echoed():
    data = generate_health_data("12345678901234")
    assert data["health"]["license_no"] == "12345678901234"


def test_rating_in_range():
    rating = float(generate_health_data("12345678901234")["health"]["rating"])
    assert 2.5 <= rating <= 5.0


def test_review_count_in_range():
    count = generate_health_data("12345678901234")["reviews"]["review_count"]
    assert 15 <= count <= 800


def test_enums_are_valid():
    data = generate_health_data("99999999999999")
    assert data["health"]["status"] in STATUSES
    assert data["reviews"]["sentiment"] in SENTIMENTS


def test_data_source_flag_is_simulated():
    assert generate_health_data("12345678901234")["data_source"] == "simulated"


def test_platform_string_preserved():
    assert generate_health_data("12345678901234")["reviews"]["platform"] == "Aggregated (Reddit, Google)"
