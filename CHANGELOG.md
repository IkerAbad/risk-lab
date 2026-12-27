# Changelog

All notable changes to this project are documented in this file. The format
follows Keep a Changelog and the project uses semantic versioning.

## [Unreleased]

### Added

- Browser demo of the historical, normal and EWMA backtests for any weights of
  the three funds.

## [1.1.2] - 2026-11-24

### Fixed

- `__version__` now matches the distribution version. 1.1.1 shipped with
  `1.1.0` in the package metadata.

## [1.1.1] - 2026-11-24

### Changed

- Distribution name changed to `var-cvar`. PyPI rejected `risk-lab` as too
  similar to the unrelated `risklab` package. The import package is still
  `risk_lab` and the repository is still `risk-lab`.

## [1.1.0] - 2026-11-23

### Added

- `scripts/fetch_live_data.py`: downloads a dated price snapshot to
  `data/fresh`, validates the schema and both checksums, and never writes to
  `data/prices.csv`.
- `scripts/make_fresh_analysis.py`: repeats the main and conditional backtests
  on the dated fresh file, adds a common-period revision check, and writes the
  side-by-side tables to `docs/fresh`.
- `data/fresh/prices_2026-11-23.csv` with its SHA-256.
- `docs/results_fresh.md` with the fresh tables, the winner change and the
  GARCH refit diagnostics.
- Tests for the dated download, the schema and checksum validation, the
  overwrite guard and the byte-for-byte immutability of the committed snapshot.

### Changed

- 191 tests and 100% statement coverage.
- Version bumped to 1.1.0, not tagged yet.

### Notes

- The committed `data/prices.csv` snapshot is unchanged.
- The fresh data adds one trading day and small Yahoo revisions. The
  point-estimate winner changes from GARCH(1,1) to EWMA at 95% and 99%.
- The pre-registered winner rule still returns no clear winner: the
  Holm-adjusted Diebold-Mariano p-value is 1.0000.
- GARCH moves from rank 1 to rank 6 at 95% because three refits are
  degenerate. The diagnostics are in `docs/fresh/garch_diagnostics_summary.csv`.
- The main historical, parametric and Monte Carlo table does not change.

## [1.0.0] - 2026-11-23

### Added

- `risk_lab.conditional`: EWMA variance with λ = 0.94, GARCH(1,1) Gaussian
  quasi-maximum-likelihood fit with a 21-day refit cycle, conditional normal
  VaR and CVaR, standardized residuals and filtered historical simulation.
- `risk_lab.comparison`: six-model walk-forward comparison (`hist500`,
  `param500`, `ewma`, `garch`, `hist_adaptive`, `param_adaptive`), coverage
  summary, quantile losses, 15 pairwise Diebold-Mariano tests with the
  Holm-Bonferroni correction, stress-year table, ES block-bootstrap table and
  the pre-registered winner decision.
- `risk_lab.stats`: `quantile_loss`, `diebold_mariano`, `holm_bonferroni`,
  `block_bootstrap_mean_ci` and `DMResult`.
- `scripts/make_conditional_analysis.py`, which regenerates the five
  `conditional_*.csv` files and figures 3 and 4.
- `docs/results_conditional.md` with the 95% and 99% tables, the ES
  bootstrap intervals, the stress years and the honest conclusion.
- Figures 3 and 4, and the new columns in `docs/api.md`,
  `docs/data_dictionary.md`, `docs/architecture.md`, `docs/decisions.md`,
  `docs/glossary.md` and `docs/reproducibility.md`.
- Pre-registered protocol in `docs/methodology.md` section 10, committed as
  `78143d0` before the results were computed.

### Changed

- 182 tests and 100% statement coverage.
- Version bumped to 1.0.0.

### Notes

- At 95%, GARCH(1,1) and EWMA pass Kupiec, Christoffersen and conditional
  coverage. The fixed and adaptive historical and parametric models fail
  independence.
- The pre-registered winner rule returns no clear winner between GARCH(1,1)
  and EWMA: the Holm-adjusted Diebold-Mariano p-value is 0.7039.
- At 99%, GARCH(1,1) and EWMA fail Kupiec. No model passes coverage and
  independence at the same time.
- No existing table or figure changes. `data/prices.csv` is unchanged.

## [0.2.10] - 2026-11-23

### Fixed

- Pinned `ossf/scorecard-action` to `v2.6.0`. The action does not publish a
  moving `v2` tag, so the Scorecard workflow in `v0.2.9` failed at action
  resolution.

### Changed

- Version bumped to 0.2.10.

### Notes

- No numerical result changes.
- This release supersedes `v0.2.9` for the scheduled Scorecard check.

## [0.2.9] - 2026-11-23

### Added

- `constraints.txt` with the exact direct dependency versions used to build
  the committed results.
- Pinned-dependency CI job that installs from `constraints.txt` and runs the
  test suite.
- The wheel job now runs the full test suite against the installed wheel.
- `docs/glossary.md` with the risk terms used in the report.
- `docs/troubleshooting.md` with the common setup and data errors.
- OpenSSF Scorecard workflow.
- Data attribution note in the README.

### Changed

- 135 tests and 100% statement coverage.
- Version bumped to 0.2.9.

### Notes

- No numerical result changes.

## [0.2.8] - 2026-11-23

### Fixed

- Forced LF line endings for Markdown and checksum files in `.gitattributes`.
  A fresh Windows checkout converted `docs/data_quality.md` to CRLF, which
  changed its SHA-256 and failed the committed-output checksum test. The
  repository now checks out those files with LF on every platform.

### Changed

- Version bumped to 0.2.8.

### Notes

- No numerical result changes.
- This release supersedes `v0.2.7`, whose Windows CI run failed on the
  line-ending checksum check.

## [0.2.7] - 2026-11-23

### Added

- `docs/data_dictionary.md` covering every column in the committed CSV files,
  with a test that checks the coverage.
- `docs/reproducibility.md` with the environment, the commands, the data
  checksum and the determinism rules.
- `docs/checksums.sha256` with the hashes of the committed figures and tables.
  The test suite verifies every line. `scripts/update_checksums.py` regenerates
  the file.
- Release workflow that builds a wheel and attaches it to the GitHub release for
  a `v*` tag.

### Changed

- 135 tests and 100% statement coverage.
- Version bumped to 0.2.7.

### Notes

- No numerical result changes.

## [0.2.6] - 2026-11-23

### Added

- 100% statement coverage. The two remaining defensive branches now have
  explicit tests: a non-datetime index in `load_prices` and a non-finite
  Christoffersen statistic.
- Dependency audit job with `pip-audit`.
- `docs/architecture.md` and `docs/decisions.md`.
- GitHub issue report form and pull request template.

### Changed

- 135 tests and 100% statement coverage.
- Version bumped to 0.2.6.

### Notes

- No numerical result changes.

## [0.2.5] - 2026-11-23

### Added

- `scripts/mutation_smoke.py` with five source mutations: historical VaR sign,
  historical CVaR sign, empirical quantile level, p-value tail and the
  violation comparison.
- Mutation smoke job in CI and in `scripts/check_all.py`.
- Local `pre-commit` configuration for `ruff check`, `ruff format --check`,
  `mypy` and Bandit.
- `CODEOWNERS`.
- Tests for the API reference coverage, the README version, PNG validity and
  the downloader automatic fallback through the CLI.

### Changed

- 127 tests and 99.52% statement coverage.
- Version bumped to 0.2.5.

### Notes

- No numerical result changes.

## [0.2.4] - 2026-11-23

### Changed

- Applied Ruff formatting to the whole codebase.
- CI and `scripts/check_all.py` now run `ruff format --check`.
- `mypy` now checks `src`, `tests` and `scripts` instead of only `src`.
- Fixed the type annotations in the script-loading test helpers.
- 122 tests and 99.52% statement coverage.
- Version bumped to 0.2.4.

### Notes

- No numerical result changes.

## [0.2.3] - 2026-11-23

### Added

- Minimum-dependency CI job with numpy 1.26.4, scipy 1.11.4, pandas 2.1.4 and
  matplotlib 3.8.4 on Python 3.12.
- Wheel build and clean-install CI job, including a check for the `py.typed`
  marker.
- CodeQL workflow for static security analysis.
- Dependency review workflow for pull requests.
- `scripts/data_quality.py` and `docs/data_quality.md` with row counts, price
  ranges, return statistics and observations by year.
- Tests for the data quality report.

### Changed

- 122 tests and 99.52% statement coverage.
- Version bumped to 0.2.3.

### Notes

- No numerical result changes.

## [0.2.2] - 2026-11-22

### Added

- Markdown link checker for all repository documentation.
- Tests that compare the README main table and the 99% results table with the
  committed CSV files.
- Public API tests for `__all__` exports and docstrings.
- CLI argument tests for both scripts.
- Property tests for portfolio linearity in the weights and for a
  `load_prices` roundtrip.
- `scripts/check_all.py`, a one-command local quality gate that checks the
  snapshot checksum, Ruff, mypy, Bandit and pytest.

### Changed

- 118 tests and 99.52% statement coverage.
- Version bumped to 0.2.2.

### Notes

- No numerical result changes.

## [0.2.1] - 2026-11-22

### Added

- Hypothesis property tests for CVaR >= VaR, monotonicity in the confidence
  level, the empirical quantile identity and p-value ranges.
- Plot input validation for empty frames, non-datetime indexes, missing return
  columns and invalid levels.
- PEP 561 `py.typed` marker and package-data declaration.
- Packaging classifiers and keywords.
- API reference in `docs/api.md`.
- Test that the documented SHA-256 matches `data/prices.sha256`.
- Downloader write-error handling and its tests.

### Changed

- 103 tests and 99.52% statement coverage.
- Version bumped to 0.2.1.

### Notes

- No numerical result changes.

## [0.2.0] - 2026-11-22

### Added

- Snapshot checksum `data/prices.sha256` and a test that verifies the exact
  CSV bytes, the row count and the date range.
- 85 tests, including downloader parsing with mocked HTTP, script integration
  tests and the validation paths of every public function.
- 99.5% statement coverage of `src/risk_lab`, enforced at 99% in CI.
- Clean error messages in `make_figures.py` and `make_extended_analysis.py`.
- Defensive guards in the Yahoo downloader for missing `adjclose`, `quote` and
  timestamp fields.
- Security scan with Bandit.
- CI on macOS in addition to Ubuntu and Windows.
- Dependabot for GitHub Actions and Python dependencies.
- `SECURITY.md`, `CONTRIBUTING.md` and `CITATION.cff`.

### Changed

- `load_prices` reports an empty CSV before checking the index type.
- Version bumped to 0.2.0.

### Notes

- No numerical result changes. The committed figures and tables are unchanged.

## [0.1.0] - 2026-11-22

### Added

- One-day historical, parametric and Monte Carlo VaR and CVaR estimators.
- Fixed 50/35/15 portfolio for SPY, TLT and GLD.
- Versioned adjusted-close snapshot with 2,513 rows from 2016-11-22 to
  2026-11-20.
- Walk-forward backtest with a 500-day window, daily re-estimation and one-day
  forecasts.
- Kupiec unconditional coverage test.
- Christoffersen independence test.
- Christoffersen conditional coverage test.
- 95% and 99% analysis with 250, 500 and 750-day windows.
- Violations by calendar year.
- Two figures: returns with VaR violations and rolling VaR against realized
  loss.
- 42 tests covering the estimators, the backtest, the statistical tests and
  the plots.
- Continuous integration on Ubuntu and Windows with Python 3.12 and 3.14.

### Notes

- The committed snapshot uses Yahoo Finance adjusted closes. The Stooq CSV
  endpoint returned `Access denied` on 2026-11-22. The downloader keeps Stooq
  as the first source and falls back to Yahoo.
- At 95% with a 500-day window, all three methods fail the independence test.
  At 99%, the normal models fail Kupiec. The results are reported without
  smoothing.
