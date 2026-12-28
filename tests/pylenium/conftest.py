"""Pylenium setup: load Pylenium's own pytest plugin (the `py` fixture, options, reports)
and read pylenium.json from this folder. Run the tests from this folder: `pytest -v`."""
from pathlib import Path

import pytest

pytest_plugins = ["pylenium.scripts.conftest"]


@pytest.fixture(scope="session", autouse=True)
def project_root() -> Path:
    """Folder that holds pylenium.json and where test_results/ is written."""
    return Path(__file__).absolute().parent
