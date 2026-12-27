"""Drive the browser demo with Playwright and compare it with this Python.

    python tests/web/test_page.py build/web

Set PYODIDE_DIR to a folder with the Pyodide files to run without its CDN.
"""

from __future__ import annotations

import contextlib
import csv
import functools
import http.server
import json
import os
import sys
import threading
import unittest
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SITE = Path(sys.argv.pop(1) if len(sys.argv) > 1 else "build/web").resolve()
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "web")]

import risk  # noqa: E402

BASE = [0.5, 0.35, 0.15]
PYTHON = 180_000


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        if path.startswith("/pyodide/"):
            name = path.removeprefix("/pyodide/").split("?")[0]
            return str(Path(os.environ["PYODIDE_DIR"]) / name)
        return super().translate_path(path)

    def copyfile(self, source: Any, outputfile: Any) -> None:
        # The page closes a download when its worker stops.
        with contextlib.suppress(ConnectionError):
            super().copyfile(source, outputfile)

    def log_message(self, format: str, *args: object) -> None:
        pass


def native(weights: list[float], level: float, window: int) -> dict:
    returns = (SITE / "returns.json").read_text(encoding="utf-8")
    request = {"weights": weights, "level": level, "window": window}
    return json.loads(risk.run(returns, json.dumps(request)))


def rows(name: str) -> list[dict[str, str]]:
    with (ROOT / "docs" / name).open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


class ResultsTest(unittest.TestCase):
    """The calculation of the page against the committed tables."""

    def check(self, row: dict[str, str], model: str, window: int) -> None:
        result = native(BASE, float(row["level"]), window)
        values = result["models"][model]
        self.assertEqual(result["days"], int(row["observations"]))
        self.assertEqual(values["misses"], int(row["violations"]))
        self.assertAlmostEqual(values["kupiec"], float(row["kupiec_p"]), places=7)
        self.assertAlmostEqual(values["independence"], float(row["christoffersen_p"]), places=7)
        self.assertAlmostEqual(values["coverage"], float(row["conditional_p"]), places=7)

    def test_historical_and_normal(self) -> None:
        names = {"historical": "historical", "parametric": "normal"}
        checked = 0
        for row in rows("sensitivity.csv"):
            if row["method"] in names:
                with self.subTest(level=row["level"], window=row["window"], method=row["method"]):
                    self.check(row, names[row["method"]], int(row["window"]))
                checked += 1
        self.assertEqual(checked, 12)

    def test_ewma(self) -> None:
        ewma = [row for row in rows("conditional_summary.csv") if row["model"] == "ewma"]
        self.assertEqual(len(ewma), 2)
        for row in ewma:
            self.check(row, "ewma", 500)

    def test_daily_var(self) -> None:
        models = native(BASE, 0.95, 500)["models"]
        columns = {"historical": "var_hist500", "normal": "var_param500", "ewma": "var_ewma"}
        for i, row in enumerate(rows("conditional_series_95.csv")):
            for name, column in columns.items():
                self.assertAlmostEqual(models[name]["var"][i], float(row[column]), places=7)


class PageTest(unittest.TestCase):
    server: http.server.ThreadingHTTPServer
    url: str
    query: str
    playwright: Any
    browser: Any

    @classmethod
    def setUpClass(cls) -> None:
        handler = functools.partial(Handler, directory=str(SITE))
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}/"
        cls.query = "?local" if "PYODIDE_DIR" in os.environ else ""
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self) -> None:
        self.errors: list[str] = []
        self.requests: list[str] = []
        self.page = self.browser.new_page(viewport={"width": 1280, "height": 1000})
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("request", lambda request: self.requests.append(request.url))
        self.page.goto(self.url + self.query)
        self.page.wait_for_selector(".model")

    def tearDown(self) -> None:
        self.page.close()
        self.assertEqual(self.errors, [])

    def misses(self) -> list[str]:
        return self.page.locator(".count b").all_inner_texts()

    def set_weights(self, *parts: int) -> None:
        for i, part in enumerate(parts):
            slider = self.page.locator("#weights input").nth(i)
            slider.evaluate(
                "(input, value) => { input.value = value; input.dispatchEvent(new Event('change')); }",
                str(part),
            )

    def expect(self, weights: list[float], level: float, window: int) -> None:
        models = native(weights, level, window)["models"].values()
        want = [f"{values['misses']} misses" for values in models]
        self.page.wait_for_function(
            """(want) => {
                const got = [...document.querySelectorAll(".count b")].map((node) => node.textContent);
                return !document.getElementById("status").textContent && got.join() === want.join();
            }""",
            arg=want,
            timeout=PYTHON,
        )

    def test_first_result_does_not_need_python(self) -> None:
        self.assertEqual(self.misses(), ["120 misses", "114 misses", "102 misses"])
        self.assertIn("not independent", self.page.inner_text("[data-model=normal]"))
        self.assertNotIn("not independent", self.page.inner_text("[data-model=ewma]"))
        self.assertFalse([url for url in self.requests if "pyodide" in url])

    def test_changes_run_python_and_match(self) -> None:
        self.set_weights(100, 0, 0)
        self.expect([1.0, 0.0, 0.0], 0.95, 500)
        self.page.select_option("#window", "750")
        self.page.check("[name=level][value='0.99']")
        self.expect([1.0, 0.0, 0.0], 0.99, 750)
        self.set_weights(0, 0, 0)
        self.assertIn("at least one fund", self.page.inner_text("#status"))
        self.page.click("#reset")
        self.expect(BASE, 0.95, 500)

    def test_browser_numbers_equal_native_numbers(self) -> None:
        for weights, level, window in (
            (BASE, 0.95, 500),
            ([0.0, 1.0, 0.0], 0.99, 250),
            ([0.2, 0.3, 0.5], 0.95, 750),
        ):
            browser = self.page.evaluate(
                """([query, request]) => new Promise((resolve, reject) => {
                    window.testWorker ??= new Worker("./worker.js" + query, { type: "module" });
                    window.testWorker.onmessage = ({ data }) => data.error ? reject(data.error) : resolve(data.result);
                    window.testWorker.postMessage({ id: 1, request });
                })""",
                [self.query, {"weights": weights, "level": level, "window": window}],
            )
            want = native(weights, level, window)
            self.assertEqual(browser["days"], want["days"])
            for name, values in want["models"].items():
                got = browser["models"][name]
                self.assertEqual(got["misses"], values["misses"])
                for test in ("kupiec", "independence", "coverage"):
                    self.assertAlmostEqual(got[test], values[test], places=10)
                for a, b in zip(got["var"], values["var"], strict=True):
                    self.assertAlmostEqual(a, b, places=12)

    def test_years_and_models(self) -> None:
        self.page.click("#years button:text-is('2022')")
        self.assertIn("31 misses in 2022", self.page.inner_text("#readout"))
        self.page.click("[data-model=normal]")
        self.assertIn("37 misses in 2022", self.page.inner_text("#readout"))

    def test_keyboard_reads_the_days(self) -> None:
        self.page.focus("#chart")
        self.page.keyboard.press("ArrowRight")
        self.assertEqual(
            self.page.inner_text("#readout"), "2018-11-19: lost 0.74%, VaR 0.67%. Miss"
        )

    def test_a_failed_start_can_be_tried_again(self) -> None:
        self.page.route("**/risk_lab.zip", lambda route: route.abort())
        self.page.context.route("**/risk_lab.zip", lambda route: route.abort())
        self.page.select_option("#window", "250")
        self.page.wait_for_selector("#status:has-text('could not run')", timeout=PYTHON)
        self.page.unroute("**/risk_lab.zip")
        self.page.context.unroute("**/risk_lab.zip")
        self.page.select_option("#window", "750")
        self.expect(BASE, 0.95, 750)

    def test_no_horizontal_scroll_on_a_phone(self) -> None:
        self.page.set_viewport_size({"width": 375, "height": 800})
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"))


if __name__ == "__main__":
    unittest.main()
