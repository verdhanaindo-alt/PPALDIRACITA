"""Test both template downloads and Excel imports in Chromium."""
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


with tempfile.TemporaryDirectory() as d, sync_playwright() as pw, instance(Path(d)/'test.sqlite',secrets.token_hex(32)) as url:
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page()
    p.route("https://**",lambda r:r.abort())
    login(p,url)
    for kind,name in [("Customer","Ayu Demo"),("Seller","Toko Contoh Nusantara")]:
        p.click(f'nav [data-id="{kind}"]')
        with p.expect_download() as dl:
            p.click(".people-import a")
        template = dl.value.path()
        assert template.read_bytes().startswith(b"PK")
        p.click(".people-import button:first-child")
        p.set_input_files(".people-import input",dict(name="template.xlsx",mimeType="application/octet-stream",buffer=template.read_bytes()))
        expect(p.locator(".people-import [role=status]")).to_contain_text("Isi 1")
        p.set_input_files(".people-import input",Path("tests/fixtures") / f"filled-{kind.lower()}.xlsx")
        expect(p.locator(".people-import [role=status]")).to_contain_text(name)
        p.get_by_text("Konfirmasi impor",exact=True).click()
        expect(p.locator(".people-import")).to_contain_text("berhasil diimpor")
        expect(p.locator(".market-row",has_text=name)).to_have_count(1)
    b.close()
    print("PASS Customer and Seller template downloads and example imports")
