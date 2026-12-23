"""Exercise encrypted downloads across two disposable simulation databases."""
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from playwright.sync_api import sync_playwright, expect


@contextmanager
def instance(path, key):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}"
    env = dict(os.environ, PORT=str(port), SIMULATION_DB=str(path),
               SIMULATION_BACKUP_KEY=key, MYSQL_URL="", DATABASE_URL="")
    server = subprocess.Popen(["node", "backend/server.cjs"], env=env)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(url + "/api/health", timeout=1).close()
                break
            except OSError:
                time.sleep(0.1)
        yield url
    finally:
        server.terminate()
        server.wait()


def login(page, url):
    page.goto(url)
    page.fill("#username", "admin")
    page.fill("#password", "demo1234")
    page.click("#login-form button")
    page.wait_for_selector(".central")


with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
    folder = Path(directory)
    key = secrets.token_hex(32)
    with pw.chromium.launch(executable_path=shutil.which("chromium")) as browser:
        page = browser.new_page()
        page.route("https://**", lambda route: route.abort())
        with instance(folder / "original.sqlite", key) as source:
            login(page, source)
            page.click('nav [data-id="Top-up"]')
            page.select_option('[name=seller]', 'seller')
            page.fill('[name=amount]', '1234567')
            page.click('[data-task=topup] button')
            expect(page.locator('[role=status]').first).to_contain_text("bertambah")
            page.wait_for_function("localStorage.getItem('marketplace-backup-v1') !== null")
            page.click('nav [data-id="Settings"]')
            with page.expect_download() as download:
                page.click("#backup-download")
            archive = folder / "test.mpbackup"
            download.value.save_as(archive)
            assert archive.stat().st_size > 1000
        with instance(folder / "new.sqlite", key) as fresh:
            login(page, fresh)
            page.click('nav [data-id="Settings"]')
            page.set_input_files("#backup-recovery input", archive)
            expect(page.locator("#backup-preview")).to_contain_text("1 entri jurnal")
            page.click("#backup-preview button")
            page.wait_for_selector("#login-form")
            login(page, fresh)
            page.click('nav [data-id="Accounting"]')
            expect(page.locator("#market-body")).to_contain_text("1.234.567")
            page.click('nav [data-id="Settings"]')
            expect(page.locator("#backup-recovery input")).to_have_count(0)
            print("PASS encrypted archive download, fresh-server restore, journal and overwrite protection")
