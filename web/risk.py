"""Rolling VaR of a portfolio for the page. Runs inside Pyodide and in the build."""

from __future__ import annotations

import json

import numpy as np

from risk_lab.conditional import conditional_normal_risk
from risk_lab.stats import (
    christoffersen_conditional_coverage,
    christoffersen_independence,
    kupiec_pof,
)
from risk_lab.var import historical_risk, parametric_risk

EWMA_LAMBDA = 0.94


def _p_value(result) -> float | None:
    return float(result.p_value) if result.valid and np.isfinite(result.p_value) else None


def backtest(returns: np.ndarray, weights: list[float], level: float, window: int) -> dict:
    """One-day VaR for every day after the first window, with the coverage tests."""
    portfolio = returns @ np.asarray(weights, dtype=float)
    days = range(window, portfolio.size)
    variance = float(np.var(portfolio[:window], ddof=1))
    var: dict[str, list[float]] = {"historical": [], "normal": [], "ewma": []}
    for day in days:
        past = portfolio[day - window : day]
        variance = EWMA_LAMBDA * variance + (1.0 - EWMA_LAMBDA) * portfolio[day - 1] ** 2
        var["historical"].append(historical_risk(past, level).var)
        var["normal"].append(parametric_risk(past, level).var)
        var["ewma"].append(conditional_normal_risk(0.0, float(np.sqrt(variance)), level).var)

    realized = portfolio[window:]
    models = {}
    for name, estimates in var.items():
        misses = (-realized > np.asarray(estimates)).astype(int)
        models[name] = {
            "var": estimates,
            "misses": int(misses.sum()),
            "kupiec": _p_value(kupiec_pof(misses, p0=1.0 - level)),
            "independence": _p_value(christoffersen_independence(misses)),
            "coverage": _p_value(christoffersen_conditional_coverage(misses, p0=1.0 - level)),
        }
    return {
        "first": window,
        "days": len(days),
        "expected": len(days) * (1.0 - level),
        "returns": realized.tolist(),
        "models": models,
    }


def run(returns_json: str, request_json: str) -> str:
    """The same calculation with text in and out, for the worker."""
    returns = np.asarray(json.loads(returns_json)["returns"], dtype=float)
    request = json.loads(request_json)
    return json.dumps(backtest(returns, request["weights"], request["level"], request["window"]))
