import os
import tempfile
import unittest

import database.db as db
from app import app
from ml.model import clickbait_model_pipeline
from ml.preprocessor import extract_linguistic_features, preprocess_text


class PreprocessorTests(unittest.TestCase):
    def test_preprocess_text_cleans_and_removes_stopwords(self):
        cleaned = preprocess_text("You Won't Believe This Shocking News!")
        self.assertEqual(cleaned, "wont believe shocking news")

    def test_extract_linguistic_features_detects_clickbait_signals(self):
        features = extract_linguistic_features("You Won't Believe These Shocking Secrets!")
        self.assertIn("shocking", features["sensational_words"])
        self.assertIn("you won't believe", features["hyperbolic_expressions"])
        self.assertTrue(features["has_exclamation"])


class ModelPredictionTests(unittest.TestCase):
    def test_predict_clickbait_headline(self):
        res = clickbait_model_pipeline.predict("15 Shocking Secrets You Won't Believe!")
        self.assertEqual(res["prediction"], "Clickbait")
        self.assertGreater(res["prob_clickbait"], 0.5)
        self.assertIsInstance(res["top_words"], list)

    def test_predict_non_clickbait_headline(self):
        res = clickbait_model_pipeline.predict("Central Bank Raises Interest Rates By 0.5 Percent")
        self.assertEqual(res["prediction"], "Non-Clickbait")
        self.assertGreater(res["prob_non_clickbait"], 0.5)


class Phase1ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.orig_db_path = db.DB_PATH
        db.DB_PATH = os.path.join(self.temp_dir.name, "test_clickbait.db")
        db.init_db()
        app.config["TESTING"] = True
        self.client = app.test_client()

    def tearDown(self):
        db.DB_PATH = self.orig_db_path
        self.temp_dir.cleanup()

    def test_home_and_health_endpoints(self):
        home_res = self.client.get("/")
        self.assertEqual(home_res.status_code, 200)
        self.assertIn(b"Clickbait Detector AI", home_res.data)

        health_res = self.client.get("/api/health")
        self.assertEqual(health_res.status_code, 200)
        payload = health_res.get_json()
        self.assertTrue(payload["success"])
        self.assertEqual(payload["status"], "running")
        self.assertTrue(payload["model_loaded"])

    def test_auth_register_login_and_logout_flow(self):
        # Invalid name rejected
        bad_reg = self.client.post("/api/auth/register", json={
            "name": "User123",
            "email": "user@example.com",
            "password": "Password1",
            "confirm_password": "Password1"
        })
        self.assertEqual(bad_reg.status_code, 400)

        # Valid registration succeeds
        reg = self.client.post("/api/auth/register", json={
            "name": "Test Student",
            "email": "student@example.com",
            "password": "Password1",
            "confirm_password": "Password1"
        })
        self.assertEqual(reg.status_code, 200)
        self.assertTrue(reg.get_json()["success"])

        # Authenticated session check
        me = self.client.get("/api/auth/me")
        self.assertTrue(me.get_json()["authenticated"])
        self.assertEqual(me.get_json()["user"]["email"], "student@example.com")

        # Logout clears session
        logout = self.client.post("/api/auth/logout")
        self.assertTrue(logout.get_json()["success"])
        self.assertFalse(self.client.get("/api/auth/me").get_json()["authenticated"])

        # Login restores session
        login = self.client.post("/api/auth/login", json={
            "email": "student@example.com",
            "password": "Password1"
        })
        self.assertEqual(login.status_code, 200)
        self.assertTrue(login.get_json()["success"])

    def test_predict_endpoint_validation_and_result(self):
        empty_res = self.client.post("/api/predict", json={"headline": "  "})
        self.assertEqual(empty_res.status_code, 400)

        pred_res = self.client.post("/api/predict", json={
            "headline": "Top 10 Secrets Doctors Don't Want You To Know"
        })
        self.assertEqual(pred_res.status_code, 200)
        data = pred_res.get_json()
        self.assertTrue(data["success"])
        result = data["result"]
        self.assertEqual(result["prediction"], "Clickbait")
        self.assertIn("prob_clickbait", result)
        self.assertIn("top_words", result)
        self.assertIsNotNone(result["record_id"])


if __name__ == "__main__":
    unittest.main()
