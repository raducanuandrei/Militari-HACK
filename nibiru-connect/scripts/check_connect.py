"""Optional end-to-end checks for the actual portable HTML. No network or provider required."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def verify(browser):
    page = browser.new_page(viewport={"width": 1360, "height": 870}, offline=True)
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((Path(__file__).resolve().parents[1] / "NibiruSync.html").as_uri())

    def press(label):
        page.locator("button:visible").filter(has_text=label).first.click()

    def enter(role):
        page.reload()
        page.get_by_text(role, exact=True).first.click()
        press("Intră")

    for role in ["Artist", "Festival", "Brand"]:
        page.set_viewport_size({"width": 390, "height": 844})
        enter(role)
        press("Connect")
        page.locator(".thread").first.click()
        page.get_by_label("Detalii partener").click()
        expect(page.locator(".deal")).to_contain_text("Eligibil")
        page.locator(".deal button").first.click()
        assert page.evaluate("document.body.scrollWidth <= window.innerWidth")

    page.set_viewport_size({"width": 1360, "height": 870})
    enter("Brand")
    press("Citește")
    press("Vezi momentele")
    press("Contact Partner")
    press("Mesaj intern")
    press("Asistent AI")
    press("Inserează")
    assert page.locator(".write textarea").input_value()
    expect(page.locator(".transcript article")).to_have_count(0)
    page.get_by_label("Trimite mesaj").click()
    page.locator(".composer").get_by_text("Propunere", exact=True).click()
    press("Trimite versiunea")
    press("Revizuiește")
    page.locator("dialog select").select_option("paid30")
    press("Trimite versiunea")
    expect(page.locator(".chat header")).to_contain_text("Accepted")
    page.get_by_text("Campanii", exact=True).first.click()
    expect(page.locator(".campaign").first).to_contain_text("Accepted")
    enter("Brand")
    press("Connect")
    expect(page.locator(".chat header")).to_contain_text("Accepted")
    press("Întâlnire")
    page.locator("[name=start]").fill("2035-10-19T13:00")
    press("Propune întâlnirea")
    page.locator(".bubble").last.get_by_text("Acceptă").click()
    with page.expect_download() as download:
        page.get_by_text("Descarcă ICS").first.click()
    assert "BEGIN:VEVENT" in download.value.path().read_text()
    page.locator(".write input[type=file]").set_input_files(
        dict(name="sample.txt", mimeType="text/plain", buffer=b"Example")
    )
    page.get_by_label("Trimite mesaj").click()
    expect(page.locator(".transcript")).to_contain_text("sample.txt")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        verify(browser)
        browser.close()
        print("Connect offline checks passed")
