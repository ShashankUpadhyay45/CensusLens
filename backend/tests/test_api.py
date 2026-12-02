"""Backend integration and MapReduce regression tests for CensusLens."""
import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient


class CensusLensBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp_dir = tempfile.TemporaryDirectory()
        os.environ["CENSUSLENS_DB_PATH"] = str(Path(cls.tmp_dir.name) / "test_censuslens.db")
        from backend.app.main import app, seed_initial_data

        seed_initial_data()
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.tmp_dir.cleanup()

    def test_health_and_meta(self):
        r = self.client.get("/api/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")

        meta = self.client.get("/api/meta")
        self.assertEqual(meta.status_code, 200)
        self.assertIn(2011, meta.json()["years"])
        self.assertIn(2001, meta.json()["years"])

    def test_overview_real_census_totals_and_comparison(self):
        r = self.client.get("/api/analytics/overview?year=2011")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        kpis = data["kpis"]
        self.assertEqual(kpis["total_population"], 1210854977)
        self.assertEqual(kpis["states_count"], 35)
        self.assertGreater(kpis["overall_literacy_rate"], 70.0)
        self.assertIsNotNone(data["comparison"])
        self.assertEqual(data["comparison"]["baseline_year"], 2001)

    def test_literacy_and_insights(self):
        lit = self.client.get("/api/analytics/literacy?year=2011").json()
        self.assertEqual(len(lit["states"]), 35)
        self.assertEqual(len(lit["top_districts"]), 10)
        self.assertEqual(len(lit["bottom_districts"]), 10)

        ins = self.client.get("/api/analytics/insights?year=2011").json()
        self.assertGreaterEqual(len(ins["insights"]), 6)

    def test_explorer_filters_and_search(self):
        exp = self.client.get(
            "/api/analytics/explorer?year=2011&state=Kerala&min_lit=90"
        ).json()
        self.assertGreater(exp["total"], 0)
        for row in exp["rows"]:
            self.assertEqual(row["state"], "Kerala")
            self.assertGreaterEqual(row["overall_literacy_rate"], 90.0)

        srch = self.client.get("/api/search?q=Pune&year=2011").json()
        self.assertTrue(any(d["district"] == "Pune" for d in srch["districts"]))

    def test_auth_login_and_register(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Test Analyst",
                "email": "test.analyst@example.org",
                "password": "TestOnlyPassword!99",
            },
        )
        self.assertEqual(reg.status_code, 201)

        login = self.client.post(
            "/api/auth/login",
            json={"email": "test.analyst@example.org", "password": "TestOnlyPassword!99"},
        )
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]
        me = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], "test.analyst@example.org")

    def test_dataset_validate_upload_preview_mapreduce_and_delete(self):
        csv_bytes = (
            b"State,District,Year,Total_Population,Male_Population,Female_Population,"
            b"Rural_Population,Urban_Population,Male_Population_0_6,Female_Population_0_6,"
            b"Literate_Population,Male_Literate,Female_Literate,Area_Sq_Km\n"
            b"TestState,DistA,2021,100000,52000,48000,60000,40000,6000,5500,72000,40000,32000,500\n"
            b"TestState,DistB,2021,80000,41000,39000,50000,30000,5000,4500,56000,31000,25000,400\n"
        )
        val = self.client.post(
            "/api/datasets/validate",
            files={"file": ("test_2021.csv", csv_bytes, "text/csv")},
        )
        self.assertEqual(val.status_code, 200)
        self.assertTrue(val.json()["valid"])
        self.assertEqual(val.json()["row_count"], 2)

        up = self.client.post(
            "/api/datasets/upload",
            data={"name": "Test 2021 Dataset", "census_year": "2021"},
            files={"file": ("test_2021.csv", csv_bytes, "text/csv")},
        )
        self.assertEqual(up.status_code, 201)
        ds_id = up.json()["dataset"]["id"]

        prev = self.client.get(f"/api/datasets/{ds_id}/preview").json()
        self.assertEqual(prev["total"], 2)

        job_res = self.client.post(
            "/api/jobs",
            json={"dataset_id": ds_id, "operation": "gender_gap_analysis"},
        )
        self.assertEqual(job_res.status_code, 201)
        job = job_res.json()["job"]
        self.assertEqual(job["status"], "Completed")
        self.assertEqual(job["input_records"], 2)
        self.assertEqual(job["output_records"], 2)
        self.assertIn("[MAPPER]", job["mapper_logs"])
        self.assertIn("[REDUCER]", job["reducer_logs"])

        rep_res = self.client.post(
            "/api/reports/generate",
            json={"dataset_id": ds_id, "census_year": 2021, "report_type": "summary", "format": "pdf"},
        )
        self.assertEqual(rep_res.status_code, 201)
        rep_id = rep_res.json()["report"]["id"]
        dl = self.client.get(f"/api/reports/{rep_id}/download")
        self.assertEqual(dl.status_code, 200)
        self.assertTrue(dl.content.startswith(b"%PDF-1.4"))

        # Cleanup uploaded test dataset
        del_res = self.client.delete(f"/api/datasets/{ds_id}")
        self.assertEqual(del_res.status_code, 200)


if __name__ == "__main__":
    unittest.main()
