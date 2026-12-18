import os

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8081")


@pytest.fixture
def base_url():
    return BASE_URL


@pytest.fixture
def driver():
    opts = Options()
    opts.add_argument("--headless=new")
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    opts.add_argument("--window-size=1366,900")
    drv = webdriver.Chrome(options=opts)   # Selenium Manager finds the driver
    drv.implicitly_wait(2)
    yield drv
    drv.quit()
