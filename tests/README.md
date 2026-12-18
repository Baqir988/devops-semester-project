# Automated UI tests

| Folder | Tool | What it checks |
|---|---|---|
| `playwright/` | Playwright (JS) | Main suite, runs in CI: page loads, register team, list, duplicate check, delete, `/metrics` |
| `selenium/` | Selenium + pytest | Register a team and see it in the list (runs in CI) |
| `pylenium/` | Pylenium | Same flow written with Pylenium (run locally) |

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
