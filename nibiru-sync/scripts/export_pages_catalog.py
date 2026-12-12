"""Export only the reviewed public catalog for the read-only Pages build."""
import ast
import json
import sys
from dataclasses import asdict
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.discovery_catalog import CATALOG, PROFESSIONAL_PAGES

# These canonical routing tables are literal data. Do not initialize FastAPI or any
# provider integration to build the static version.
names = {"BRAND_SECTORS", "NICHES", "GOALS", "PUBLIC_GOALS", "GENRE_ALIASES"}
source = ast.parse((ROOT / "backend/discovery.py").read_text(encoding="utf-8"))
tables = {
    assignment.targets[0].id: ast.literal_eval(assignment.value)
    for assignment in source.body
    if isinstance(assignment, ast.Assign)
    and len(assignment.targets) == 1
    and isinstance(assignment.targets[0], ast.Name)
    and assignment.targets[0].id in names
}
if set(tables) != names:
    raise SystemExit("Pages catalog mapping not found; update exporter alongside discovery.")


def public_url(value: str) -> str:
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError(f"Expected a documented public HTTPS address for: {parsed.hostname}")
    return value


rows = []
for item in CATALOG:
    row = asdict(item)
    row["source_url"] = public_url(item.source_url)
    row["website"] = public_url(item.website)
    row["contact"] = public_url(PROFESSIONAL_PAGES[item.name]) if item.name in PROFESSIONAL_PAGES else ""
    rows.append(row)
destination = ROOT / "apps/web/public/pages-catalog.json"
destination.write_text(json.dumps({"version": 1, "rows": rows, **tables}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Exported {len(rows)} public precedents to {destination.relative_to(ROOT)}")
