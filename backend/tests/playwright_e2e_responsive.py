"""Playwright end-to-end, map completeness, and 10-viewport responsive test runner for CensusLens."""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

VIEWPORTS = [
    ("small-mobile-320", 320, 640),
    ("mobile-360", 360, 800),
    ("mobile-375", 375, 812),
    ("mobile-390", 390, 844),
    ("large-mobile-430", 430, 932),
    ("tablet-portrait-768", 768, 1024),
    ("tablet-landscape-1024", 1024, 768),
    ("laptop-1280", 1280, 800),
    ("desktop-1440", 1440, 900),
    ("fullhd-1920", 1920, 1080),
]

ROUTES = [
    "/",
    "/explorer",
    "/datasets",
    "/jobs",
    "/jobs/1",
    "/analysis/population",
    "/analysis/literacy",
    "/analysis/geography",
    "/reports",
    "/settings",
    "/about",
]


def wait_settled(page) -> None:
    page.wait_for_selector("main h1", timeout=12000)
    page.wait_for_function(
        "() => document.querySelectorAll('main .animate-pulse').length === 0",
        timeout=12000,
    )
    page.wait_for_timeout(300)


def check_map_completeness(page) -> dict:
    geo_section = page.locator("section[aria-labelledby='geo-heading']")
    geo_section.scroll_into_view_if_needed()
    page.wait_for_selector(".leaflet-container path.leaflet-interactive", timeout=10000)
    page.wait_for_timeout(350)
    return page.evaluate(
        """() => {
            const container = document.querySelector('.leaflet-container');
            const cRect = container.getBoundingClientRect();
            const paths = Array.from(container.querySelectorAll('path.leaflet-interactive'));
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            for (const p of paths) {
                const r = p.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                minX = Math.min(minX, r.left);
                maxX = Math.max(maxX, r.right);
                minY = Math.min(minY, r.top);
                maxY = Math.max(maxY, r.bottom);
            }
            const clipped =
                minX < cRect.left - 1 ||
                maxX > cRect.right + 1 ||
                minY < cRect.top - 1 ||
                maxY > cRect.bottom + 1;
            const watermarkText = document.body.innerText.includes('API KEY REQUIRED');
            return {
                featurePaths: paths.length,
                containerWidth: Math.round(cRect.width),
                containerHeight: Math.round(cRect.height),
                boundsWidth: Math.round(maxX - minX),
                boundsHeight: Math.round(maxY - minY),
                clipped,
                hasWatermark: watermarkText,
            };
        }"""
    )


def main() -> None:
    root_dir = Path(__file__).resolve().parent.parent.parent
    shots_dir = root_dir / "docs" / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)

    tmp_dir = tempfile.TemporaryDirectory()
    env = os.environ.copy()
    env["CENSUSLENS_DB_PATH"] = str(Path(tmp_dir.name) / "pw_censuslens.db")

    log_file = Path(tmp_dir.name) / "uvicorn.log"
    log_fh = log_file.open("w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", "8015"],
        cwd=str(root_dir),
        env=env,
        stdout=log_fh,
        stderr=log_fh,
    )

    report = {
        "routes": [],
        "viewports": [],
        "map_viewports": [],
        "workflows": [],
        "console_errors": [],
        "page_errors": [],
        "http_errors": [],
    }

    try:
        for _ in range(40):
            try:
                with urllib.request.urlopen("http://127.0.0.1:8015/api/health", timeout=1) as r:
                    if r.status == 200:
                        break
            except Exception:
                time.sleep(0.3)

        exe_path = CHROME_PATH if Path(CHROME_PATH).exists() else EDGE_PATH

        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=exe_path, headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            context.route("https://**", lambda route: route.abort())
            page = context.new_page()

            page.on(
                "console",
                lambda msg: report["console_errors"].append(f"{page.url}: {msg.text}")
                if msg.type == "error"
                and "ERR_FAILED" not in msg.text
                and "ERR_NAME_NOT_RESOLVED" not in msg.text
                else None,
            )
            page.on("pageerror", lambda err: report["page_errors"].append(f"{page.url}: {err}"))
            page.on(
                "response",
                lambda res: report["http_errors"].append(f"{res.status} {res.url}")
                if res.status >= 400 and "/api/" in res.url
                else None,
            )

            # 1. Test every route at desktop 1440x900
            for route in ROUTES:
                t0 = time.perf_counter()
                page.goto(f"http://127.0.0.1:8015{route}", wait_until="domcontentloaded", timeout=15000)
                wait_settled(page)
                load_ms = round((time.perf_counter() - t0) * 1000)
                metrics = page.evaluate(
                    """() => ({
                        scrollWidth: document.documentElement.scrollWidth,
                        clientWidth: document.documentElement.clientWidth,
                        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                        textLen: document.body.innerText.trim().length,
                        h1: document.querySelector('h1')?.innerText || ''
                    })"""
                )
                report["routes"].append({"route": route, "load_ms": load_ms, **metrics})

            # 2. Test all 10 responsive viewports on key pages AND verify complete India map at every viewport
            key_pages = ["/", "/explorer", "/datasets", "/jobs"]
            for vp_name, w, h in VIEWPORTS:
                page.set_viewport_size({"width": w, "height": h})
                vp_results = []
                for kp in key_pages:
                    page.goto(f"http://127.0.0.1:8015{kp}", wait_until="domcontentloaded", timeout=15000)
                    wait_settled(page)
                    ov = page.evaluate(
                        """() => ({
                            scrollWidth: document.documentElement.scrollWidth,
                            clientWidth: document.documentElement.clientWidth,
                            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                            headerHeight: document.querySelector('header')?.getBoundingClientRect().height || 0
                        })"""
                    )
                    vp_results.append({"page": kp, **ov})
                    if kp == "/":
                        map_info = check_map_completeness(page)
                        report["map_viewports"].append({"name": vp_name, "width": w, "height": h, **map_info})
                        page.locator("section[aria-labelledby='geo-heading']").screenshot(
                            path=str(shots_dir / f"map_{vp_name}.png")
                        )
                        if vp_name in ("small-mobile-320", "mobile-375", "tablet-portrait-768", "desktop-1440"):
                            page.evaluate("() => window.scrollTo(0, 0)")
                            page.wait_for_timeout(150)
                            page.screenshot(path=str(shots_dir / f"dashboard_{vp_name}.png"), full_page=False)
                report["viewports"].append({"name": vp_name, "width": w, "height": h, "pages": vp_results})

            # 3. Interactive workflows at 1440x900
            page.set_viewport_size({"width": 1440, "height": 900})
            page.goto("http://127.0.0.1:8015/", wait_until="domcontentloaded")
            wait_settled(page)

            has_2011_pop = "1,21,08,54,977" in page.inner_text("body")
            report["workflows"].append({"name": "Dashboard displays Census 2011 population", "passed": has_2011_pop})

            # Verify all 5 map metric modes + state selection & district drill-down
            geo_sec = page.locator("section[aria-labelledby='geo-heading']")
            geo_sec.scroll_into_view_if_needed()
            mode_ok = True
            for mode_label in [
                "Total Population",
                "Literacy Rate",
                "Male Literacy Rate",
                "Female Literacy Rate",
                "Gender Literacy Gap",
            ]:
                geo_sec.get_by_role("button", name=mode_label, exact=True).click()
                page.wait_for_timeout(200)
                if mode_label not in geo_sec.inner_text():
                    mode_ok = False
            report["workflows"].append({"name": "All 5 map metric modes switch cleanly", "passed": mode_ok})

            geo_sec.get_by_role("button", name="Maharashtra").first.click()
            page.wait_for_timeout(600)
            sec_text = geo_sec.inner_text()
            drilldown_ok = "district drill-down" in sec_text.lower() and "Mumbai Suburban" in sec_text
            report["workflows"].append({"name": "State selection shows district drill-down", "passed": drilldown_ok})

            page.locator("#header-year-select").select_option("2001")
            page.wait_for_timeout(600)
            has_2001_pop = "1,02,87,37,436" in page.inner_text("body")
            report["workflows"].append({"name": "Year selector switches dashboard to 2001", "passed": has_2001_pop})
            page.locator("#header-year-select").select_option("2011")
            page.wait_for_timeout(500)

            search_input = page.get_by_label("Search states, districts, census years, or indicators")
            search_input.fill("Pune")
            page.wait_for_timeout(500)
            pune_visible = "Pune" in page.inner_text("header")
            report["workflows"].append({"name": "Global search suggests Pune district", "passed": pune_visible})

            page.goto("http://127.0.0.1:8015/explorer", wait_until="domcontentloaded")
            wait_settled(page)
            page.locator("#exp-state").select_option("Kerala")
            page.wait_for_timeout(600)
            kerala_ok = "Malappuram" in page.inner_text("body")
            page.get_by_role("button", name="Reset Filters").click()
            page.wait_for_timeout(600)
            reset_ok = "Uttar Pradesh" in page.inner_text("body") or "Maharashtra" in page.inner_text("body")
            report["workflows"].append({"name": "Explorer state filter & reset", "passed": kerala_ok and reset_ok})

            page.goto("http://127.0.0.1:8015/jobs", wait_until="networkidle" if False else "domcontentloaded")
            wait_settled(page)
            page.locator("#mr-operation").select_option("rural_urban_distribution")
            page.locator("#mr-name").fill("Playwright Rural Urban Verification")
            page.get_by_role("button", name="Execute MapReduce Job").click()
            page.wait_for_timeout(1200)
            on_job_detail = "/jobs/" in page.url and "Completed" in page.inner_text("body")
            report["workflows"].append({"name": "Submit MapReduce job and navigate to details", "passed": on_job_detail})

            page.goto("http://127.0.0.1:8015/reports", wait_until="domcontentloaded")
            wait_settled(page)
            page.locator("#rep-name").fill("Playwright QA PDF Report")
            page.get_by_role("button", name="Generate").click()
            page.wait_for_timeout(1200)
            rep_created = "Playwright QA PDF Report" in page.inner_text("body")
            report["workflows"].append({"name": "Generate PDF report from Reports UI", "passed": rep_created})

            page.get_by_label("Switch to dark theme").click()
            page.wait_for_timeout(200)
            dark_active = page.evaluate("() => document.documentElement.classList.contains('dark')")
            report["workflows"].append({"name": "Theme toggle activates dark mode", "passed": dark_active})

            page.set_viewport_size({"width": 320, "height": 640})
            page.goto("http://127.0.0.1:8015/", wait_until="domcontentloaded")
            wait_settled(page)
            page.get_by_label("Open navigation menu").click()
            page.wait_for_timeout(300)
            drawer_open = page.get_by_role("dialog", name="Mobile Navigation").is_visible()
            report["workflows"].append({"name": "Mobile 320px drawer opens cleanly", "passed": drawer_open})

            browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=5)
        log_fh.close()
        tmp_dir.cleanup()

    out_json = root_dir / "docs" / "playwright_results.json"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("PLAYWRIGHT RUN FINISHED")
    print("Console errors:", len(report["console_errors"]))
    print("Page errors:", len(report["page_errors"]))
    print("HTTP errors:", len(report["http_errors"]))
    clipped_maps = [m["name"] for m in report["map_viewports"] if m["clipped"] or m["featurePaths"] != 36 or m["hasWatermark"]]
    print("Map viewports verified:", len(report["map_viewports"]), "issues:", clipped_maps)
    print("Workflows:", report["workflows"])


if __name__ == "__main__":
    main()
