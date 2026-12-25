"""Rechenkerne: Vorheizen, Feuchte an der Wand, Vergleich der Heizzeit."""

from __future__ import annotations

import importlib.util
import pathlib
from datetime import date, timedelta

import pytest

PKG = pathlib.Path(__file__).parent.parent / "custom_components" / "heating_manager"


def _load(name):
    spec = importlib.util.spec_from_file_location(f"hm_{name}", PKG / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


preheat, moisture, heatlog = _load("preheat"), _load("moisture"), _load("heatlog")


def _s(rate, outdoor=None):
    return {"day": "2026-12-01", "rate": rate, "outdoor": outdoor}


def test_preheat_needs_three_samples_and_ignores_outliers():
    assert preheat.minutes_per_degree([_s(20), _s(22)], 5) is None
    assert preheat.minutes_per_degree([_s(20), _s(22), _s(200)], 5) == 22


def test_preheat_takes_longer_when_colder():
    samples = [_s(40 - 2 * t, t) for t in (-4, -2, 0, 2, 4, 6)]
    assert preheat.minutes_per_degree(samples, -4) == pytest.approx(48)
    assert preheat.minutes_per_degree(samples, 6) == pytest.approx(28)
    # nicht über den gemessenen Bereich hinaus
    assert preheat.minutes_per_degree(samples, -20) == pytest.approx(48)


def test_preheat_never_learns_that_cold_is_faster():
    samples = [_s(20 + 2 * t, t) for t in (0, 2, 4, 6, 8)]
    assert preheat.minutes_per_degree(samples, 0) == preheat.minutes_per_degree(samples, 8)


def test_lead_is_rounded_capped_and_zero_when_warm():
    assert preheat.lead_minutes(20, 18, 21) == 55  # 2,7 K × 20 = 54
    assert preheat.lead_minutes(100, 16, 21) == preheat.MAX_LEAD
    assert preheat.lead_minutes(20, 20.8, 21) == 0


def test_samples_drop_short_or_absurd_runs():
    assert preheat.make_sample(40, 2, 3.04, "2026-12-01", True) == {"day": "2026-12-01", "rate": 20.0, "outdoor": 3.0}
    assert preheat.make_sample(40, 0.2, 3, "2026-12-01", True) is None
    assert preheat.make_sample(1, 2, 3, "2026-12-01", True) is None
    assert preheat.make_sample(30, 1, 3, "2026-12-01", False) is None  # abgebrochen und zu kurz
    assert preheat.make_sample(90, 1, 3, "2026-12-01", False)["rate"] == 90


def test_wall_humidity_and_limit():
    wall = moisture.wall_temperature(20, -5, 0.7)
    assert wall == pytest.approx(12.5)
    # DIN 4108-2: 20 °C, 50 % und -5 °C ergeben am Mindestwert gerade 80 %
    assert moisture.wall_humidity(20, 50, wall) == pytest.approx(80, abs=1)
    assert moisture.humidity_limit(20, wall) == pytest.approx(50, abs=1)
    assert moisture.wall_temperature(20, 25, 0.7) == 20  # Sommer: Wand nicht kälter


def test_airing_gain():
    assert moisture.absolute_humidity(20, 50) == pytest.approx(8.6, abs=0.1)
    assert moisture.airing_gain(20, 60, 0, 90) > 5  # Winterluft ist trocken, trotz 90 %
    assert moisture.airing_gain(20, 60, 22, 80) < 0  # schwüler Sommer: es wird feuchter


TODAY = date(2026, 12, 25)


def _log(days, hours, **extra):
    """hours(i): Stunden am Tag i vor heute."""
    return {
        (TODAY - timedelta(days=i)).isoformat(): {"valve": hours(i) * 3600, "open": 0, "seen": 86400, "vacation": False, **extra}
        for i in range(1, days + 1)
    }


def test_comparison_is_adjusted_for_weather():
    # letzte Woche doppelt so viele Gradtage und doppelt so viel geheizt: keine Änderung
    outdoor = {d: (0.0 if i < 7 else 10.0) for i, d in enumerate(_log(14, lambda i: 1))}
    result = heatlog.summarize([_log(14, lambda i: 4 if i <= 7 else 2)], outdoor, TODAY, 7)
    assert result == {"hours": 28.0, "days": 7, "change": 0}
    result = heatlog.summarize([_log(14, lambda i: 3 if i <= 7 else 2)], outdoor, TODAY, 7)
    assert result["change"] == -25


def test_no_comparison_without_enough_good_days():
    outdoor = {d: 5.0 for d in _log(14, lambda i: 1)}
    assert heatlog.summarize([_log(10, lambda i: 2)], outdoor, TODAY, 7)["change"] is None
    assert heatlog.summarize([_log(14, lambda i: 2, vacation=True)], outdoor, TODAY, 7)["change"] is None
    assert heatlog.summarize([_log(14, lambda i: 2, seen=3600)], outdoor, TODAY, 7)["change"] is None
    assert heatlog.summarize([_log(14, lambda i: 2)], {d: 18.0 for d in outdoor}, TODAY, 7)["change"] is None
    assert heatlog.summarize([], outdoor, TODAY, 7) == {"hours": 0.0, "days": 0, "change": None}


def test_window_ends_yesterday_and_log_is_pruned():
    assert heatlog.window(TODAY, 7) == [f"2026-12-{d}" for d in range(18, 25)]
    assert heatlog.window(TODAY, 7, 1)[-1] == "2026-12-17"
    assert len(heatlog.prune(_log(100, lambda i: 1), TODAY)) == heatlog.KEEP_DAYS
