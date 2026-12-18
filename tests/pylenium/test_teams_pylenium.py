"""Pylenium (Selenium wrapper) smoke test for the Hackathon app."""
import os
import time

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8081")


def test_register_with_pylenium(py):
    name = f"Pylenium Team {int(time.time())}"
    py.visit(BASE_URL)
    py.get("#team-name").type(name)
    py.get("#members").type("Bilal, Fatima")
    py.get("#project-idea").type("Campus lost-and-found app")
    py.get("#submit-btn").click()
    assert py.contains(name).should().be_visible()
