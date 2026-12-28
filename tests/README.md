# Automated UI tests

| Folder | Tool | What it checks |
|---|---|---|
| `playwright/` | Playwright (JS) | Main suite (11 tests), runs in GitHub Actions and Jenkins: dashboard and menu, register, duplicate check, search and filter, edit, delete, judging + leaderboard, schedule + announcements, DevOps page, `/metrics` |
| `selenium/` | Selenium + pytest | Dashboard health and menu, register a team on the Teams page, DevOps page links (runs in GitHub Actions) |
| `pylenium/` | Pylenium | Register a team and open the leaderboard (runs in GitHub Actions) |

Start the app first (`docker compose up -d --build`), then:

```bash
# Playwright
cd tests/playwright && npm install && npx playwright install --with-deps chromium && npx playwright test

# Selenium
pip install -r tests/selenium/requirements.txt
pytest tests/selenium -v

# Pylenium
cd tests/pylenium && pytest -v
```

Set `BASE_URL` to test another environment, e.g. `BASE_URL=http://<ec2-ip>:8081`.
If any test fails, the CI pipeline stops and nothing is deployed.
