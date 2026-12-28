"""Selenium UI tests: dashboard health, register a team, and the DevOps page links."""
import time

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait


def test_page_title_and_health(driver, base_url):
    driver.get(base_url)
    assert "Hackathon" in driver.title
    WebDriverWait(driver, 15).until(
        EC.text_to_be_present_in_element((By.ID, "status-text"), "Healthy")
    )
    nav = [a.text for a in driver.find_elements(By.CSS_SELECTOR, ".nav a")]
    assert nav == ["Dashboard", "Teams", "Judging", "Leaderboard", "Schedule", "DevOps"]


def test_register_team_shows_in_list(driver, base_url):
    name = f"Selenium Team {int(time.time())}"
    driver.get(f"{base_url}/teams.html")
    WebDriverWait(driver, 10).until(lambda d: len(Select(d.find_element(By.ID, "track")).options) == 5)
    driver.find_element(By.ID, "team-name").send_keys(name)
    driver.find_element(By.ID, "members").send_keys("Hamza, Ayesha")
    Select(driver.find_element(By.ID, "track")).select_by_visible_text("Web Development")
    driver.find_element(By.ID, "project-idea").send_keys("Smart attendance with QR codes")
    driver.find_element(By.ID, "submit-btn").click()

    # The list is re-rendered after saving, so wait for the text itself
    # instead of holding on to an element that may be replaced.
    WebDriverWait(driver, 15).until(
        EC.text_to_be_present_in_element((By.ID, "teams-container"), name)
    )
    item = WebDriverWait(driver, 10).until(
        EC.visibility_of_element_located((By.XPATH, f"//div[contains(@class,'team-item')][contains(., '{name}')]"))
    )
    assert "Web Development" in item.text


def test_devops_page_lists_tool_links(driver, base_url):
    driver.get(f"{base_url}/devops.html")
    WebDriverWait(driver, 15).until(
        EC.text_to_be_present_in_element((By.ID, "tier-database"), "Connected")
    )
    links = driver.find_element(By.ID, "links-local").text
    for tool in ("Jenkins", "SonarQube", "Kubernetes", "Grafana"):
        assert tool in links
