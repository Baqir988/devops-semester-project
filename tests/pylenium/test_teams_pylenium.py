"""Pylenium (Selenium wrapper) tests for the Hackathon app."""
import os
import time

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8081")


def test_register_with_pylenium(py):
    name = f"Pylenium Team {int(time.time())}"
    py.visit(f"{BASE_URL}/teams.html")
    py.get("#track").should().contain_text("Mobile Apps")
    py.get("#team-name").type(name)
    py.get("#members").type("Bilal, Fatima")
    py.get("#track").select_by_text("Mobile Apps")
    py.get("#project-idea").type("Campus lost-and-found app")
    py.get("#submit-btn").click()
    assert py.contains(name).should().be_visible()


def test_leaderboard_page_with_pylenium(py):
    py.visit(f"{BASE_URL}/leaderboard.html")
    assert "Leaderboard" in py.title()
    assert py.get("#leaderboard-table").should().be_visible()
    assert py.get(".nav a.active").text() == "Leaderboard"
