"""Package the review build for the separate, protected Vercel Preview project.

Run the production frontend build first. This tool copies neither the general
write-capable server nor any configuration, database or credentials.
"""
from argparse import ArgumentParser
from pathlib import Path
from shutil import copyfile

PROJECT = Path(__file__).resolve().parents[1]
BACKEND = (
    "discovery.py", "discovery_catalog.py", "discovery_gemini.py", "discovery_live.py",
    "discovery_media.py", "discovery_web.py", "pilot.py", "pilot_page.py",
)
ASSETS = {".avif", ".css", ".html", ".jpeg", ".jpg", ".js", ".json", ".png", ".svg", ".webp", ".woff2"}
ENTRY = '''import os
from starlette.responses import Response
from backend.pilot import app as pilot_app


async def app(scope, receive, send):
    if scope["type"] == "http" and os.getenv("VERCEL_ENV") != "preview":
        await Response(status_code=404, headers={"Cache-Control": "no-store"})(scope, receive, send)
        return
    await pilot_app(scope, receive, send)
'''


def package(source: Path, destination: Path) -> int:
    if destination.exists():
        raise ValueError("Choose a new empty destination.")
    dist = source / "apps/web/dist"
    files = sorted(p for p in dist.rglob("*") if p.is_file())
    if not (dist / "index.html").is_file() or not (dist / "assets").is_dir():
        raise ValueError("Build the app in connected mode before packaging.")
    for asset in files:
        relative = asset.relative_to(dist)
        if any(part.startswith(".") for part in relative.parts) or asset.is_symlink() or asset.suffix not in ASSETS:
            raise ValueError(f"Unexpected preview asset: {relative}")
    for name in BACKEND:
        p = source / "backend" / name
        if not p.is_file() or p.is_symlink():
            raise ValueError(f"Missing regular backend module: {name}")
    (destination / "backend").mkdir(parents=True)
    (destination / "app.py").write_text(ENTRY, encoding="utf-8")
    dependencies = (source / "backend/requirements.txt").read_text(encoding="utf-8").splitlines()
    allow = ("fastapi==", "httpx==", "authlib==", "itsdangerous==")
    (destination / "requirements.txt").write_text(
        "\n".join(line for line in dependencies if line.startswith(allow)) + "\n", encoding="utf-8",
    )
    for name in BACKEND:
        copyfile(source / "backend" / name, destination / "backend" / name)
    for asset in files:
        target = destination / "apps/web/dist" / asset.relative_to(dist)
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(asset, target)
    return len(files) + len(BACKEND) + 2


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    print(f"Packaged {package(PROJECT, args.destination)} allowlisted backend and web files.")
