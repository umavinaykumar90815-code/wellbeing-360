import asyncio
import sys
import unittest
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend-python"))

import main as python_api  # noqa: E402


class FakeTransaction:
    async def __aenter__(self) -> "FakeTransaction":
        return self

    async def __aexit__(self, exc_type: Any, exc: Any, traceback: Any) -> None:
        return None


class FakeDatabase:
    def __init__(self) -> None:
        self.statements: list[tuple[str, dict[str, Any]]] = []

    def begin(self) -> FakeTransaction:
        return FakeTransaction()

    async def execute(self, query: Any, parameters: dict[str, Any]) -> None:
        self.statements.append((str(query), parameters))


class AcceptanceTests(unittest.TestCase):
    def test_T06_resource_library_contains_approved_guides_and_help_contacts(self) -> None:
        response = asyncio.run(
            python_api.get_resources({"id": "student-1", "role": "STUDENT"})
        )

        guides = [item for item in response if item["resourceType"] == "EDUCATIONAL"]
        contacts = [item for item in response if item["resourceType"] == "CONTACT"]
        self.assertEqual(8, len(guides))
        self.assertTrue(all(item["nonClinical"] for item in guides))
        guide_names = {item["name"] for item in guides}
        self.assertEqual(
            {
                "Desk posture ergonomics",
                "20-20-20 eye-strain reset",
                "Box breathing for exam focus",
                "Sleep hygiene checklist",
                "Hydration & stretch breaks",
                "Balanced hostel meal tips",
                "Academic time-blocking",
                "Peer support check-ins",
            },
            guide_names,
        )
        self.assertEqual(4, len(contacts))
        contact_by_name = {item["name"]: item for item in contacts}
        self.assertIn("KL University Student Counseling & Wellness Center", contact_by_name)
        self.assertIn("KLU Campus Health Center & Medical Dispensary", contact_by_name)
        self.assertIn("KLU SAC Health & Well-being Cell", contact_by_name)
        tele_manas = contact_by_name[
            "Tele-MANAS (Govt. of India 24/7 Mental Health Helpline)"
        ]
        self.assertEqual("14416 / 1800-891-4416", tele_manas["phoneNumber"])

        filtered = asyncio.run(
            python_api.get_resources(
                {"id": "student-1", "role": "STUDENT"}, category="SLEEP"
            )
        )
        self.assertEqual(
            {"Sleep hygiene checklist"},
            {item["name"] for item in filtered if item["resourceType"] == "EDUCATIONAL"},
        )
        self.assertEqual(4, sum(item["resourceType"] == "CONTACT" for item in filtered))

    def test_T07_feedback_submission_persists_rating_tags_and_comments(self) -> None:
        database = FakeDatabase()
        body = python_api.FeedbackRequest(
            rating=5,
            focusTags=["TIMING", "ACCESSIBILITY"],
            comments="The session timing worked well.",
        )

        response = asyncio.run(
            python_api.submit_feedback(
                body,
                {"id": "student-1", "role": "STUDENT"},
                database,
            )
        )

        self.assertEqual({"ok": True}, response)
        self.assertEqual(1, len(database.statements))
        query, parameters = database.statements[0]
        self.assertIn('INSERT INTO "Feedback"', query)
        self.assertEqual(5, parameters["rating"])
        self.assertEqual(["TIMING", "ACCESSIBILITY"], parameters["focus_tags"])
        self.assertEqual("The session timing worked well.", parameters["comments"])


if __name__ == "__main__":
    unittest.main()
