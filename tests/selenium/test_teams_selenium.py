"""Selenium UI tests: register a team and view it in the list."""
import time

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


def test_page_title_and_health(driver, base_url):
    driver.get(base_url)
    assert "Hackathon" in driver.title
    WebDriverWait(driver, 15).until(
        EC.text_to_be_present_in_element((By.ID, "status-text"), "Healthy")
    )


def test_register_team_shows_in_list(driver, base_url):
    name = f"Selenium Team {int(time.time())}"
    driver.get(base_url)
    driver.find_element(By.ID, "team-name").send_keys(name)
    driver.find_element(By.ID, "members").send_keys("Hamza, Ayesha")
    driver.find_element(By.ID, "project-idea").send_keys("Smart attendance with QR codes")
    driver.find_element(By.ID, "submit-btn").click()

    # The list is re-rendered after saving, so wait for the text itself
    # instead of holding on to an element that may be replaced.
    WebDriverWait(driver, 15).until(
        EC.text_to_be_present_in_element((By.ID, "teams-container"), name)
    )
    WebDriverWait(driver, 10).until(
        EC.visibility_of_element_located((By.XPATH, f"//div[contains(@class,'team-item')][contains(., '{name}')]"))
    )
