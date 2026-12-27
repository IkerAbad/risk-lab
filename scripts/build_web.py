#!/usr/bin/env python3
"""Build the browser demo: the page, the returns, the first result and the code."""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "web")]

import risk

from risk_lab.data import DEFAULT_TICKERS, DEFAULT_WEIGHTS, compute_returns, load_prices

# The page does not need pandas or Matplotlib, so it only takes these modules.
MODULES = ("conditional.py", "stats.py", "var.py")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "build" / "web")
    output = parser.parse_args(argv).output
    output.mkdir(parents=True, exist_ok=True)

    for path in sorted((ROOT / "web").iterdir()):
        if path.suffix in {".html", ".css", ".js"}:
            shutil.copy(path, output / path.name)

    returns = compute_returns(load_prices(ROOT / "data" / "prices.csv"))[list(DEFAULT_TICKERS)]
    data = {
        "tickers": list(DEFAULT_TICKERS),
        "dates": [date.strftime("%Y-%m-%d") for date in returns.index],
        "returns": returns.to_numpy().tolist(),
    }
    (output / "returns.json").write_text(json.dumps(data), encoding="utf-8")

    weights = [DEFAULT_WEIGHTS[ticker] for ticker in DEFAULT_TICKERS]
    first = risk.backtest(returns.to_numpy(), weights, 0.95, 500)
    (output / "first.json").write_text(json.dumps(first), encoding="utf-8")

    with zipfile.ZipFile(output / "risk_lab.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        archive.write(ROOT / "web" / "risk.py", "risk.py")
        archive.writestr("risk_lab/__init__.py", "")
        for name in MODULES:
            archive.write(ROOT / "src" / "risk_lab" / name, f"risk_lab/{name}")
    print(f"demo ready in {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
