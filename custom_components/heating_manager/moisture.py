"""Feuchte an kalten Wänden und Nutzen des Lüftens (ohne Home-Assistant-Abhängigkeiten).

Schimmel wächst dort, wo die Luft an der Oberfläche dauerhaft über etwa 80 % feucht ist, nicht
erst bei Tauwasser. Die Temperatur kalter Wandstellen wird über den Temperaturfaktor geschätzt
(DIN 4108-2 verlangt mindestens 0,70). Das ist eine Schätzung, keine Messung an der Wand.
"""

from __future__ import annotations

import math

WALL_FACTOR = {"good": 0.8, "normal": 0.7, "old": 0.6}
MOLD_HUMIDITY = 80.0  # % an der Wand
MOLD_CLEAR = 77.0
WORTH_GRAMS = 1.0  # g/m³ weniger Wasser: ab da lohnt sich Lüften …
WORTH_KEEP_GRAMS = 0.5  # … und darunter nicht mehr


def saturation_pressure(temp: float) -> float:
    """Sättigungsdampfdruck nach Magnus (hPa)."""
    return 6.112 * math.exp(17.62 * temp / (243.12 + temp))


def wall_temperature(inside: float, outside: float, factor: float) -> float:
    return inside if outside >= inside else outside + factor * (inside - outside)


def wall_humidity(inside: float, humidity: float, wall: float) -> float:
    """Relative Feuchte der Raumluft, wenn sie sich an der Wand abkühlt."""
    return min(100.0, humidity * saturation_pressure(inside) / saturation_pressure(wall))


def humidity_limit(inside: float, wall: float) -> float:
    """Ab dieser Raumfeuchte wird es an der Wand kritisch."""
    return MOLD_HUMIDITY * saturation_pressure(wall) / saturation_pressure(inside)


def _grams(pressure: float, temp: float) -> float:
    return 216.7 * pressure / (273.15 + temp)


def absolute_humidity(temp: float, humidity: float) -> float:
    """Wasser in der Luft (g/m³)."""
    return _grams(humidity / 100 * saturation_pressure(temp), temp)


def airing_gain(inside: float, humidity: float, outside: float, outside_humidity: float) -> float:
    """So viel trockener (g/m³) ist die Außenluft, wenn sie auf Raumtemperatur erwärmt ist."""
    indoor = humidity / 100 * saturation_pressure(inside)
    outdoor = outside_humidity / 100 * saturation_pressure(outside)
    return _grams(indoor - outdoor, inside)
