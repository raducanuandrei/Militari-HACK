"""Optional after a web build: refresh the short-lived YouTube preview manifest.
No keys, browser session, video files, thumbnail bytes or embed HTML. The result
belongs only in the current dist/ directory, never in the Git source tree.
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import time

import httpx

OUTPUT = Path(__file__).resolve().parents[1] / "apps/web/dist/clip-previews.json"
IDS = ("Q0mJyXbMJaE", "AlkwRe0yFFc", "6K5OO-9vs94", "HZaNEtdMVmY", "yHwdYR-96MI", "POmFABZYoo4",
       "lajvVPPbNfs", "skK5KIFeVt0", "Etpd-6X0bhc", "TMu71cAON8Y", "_QJhFqp_JKA")
FIELDS = ("provider_name", "type", "author_url", "title", "thumbnail_url")


def fetch(video_id: str) -> dict | None:
    try:
        response = httpx.get("https://www.youtube.com/oembed", params={
            "url": "https://www.youtube.com/watch?v=" + video_id, "format": "json",
        }, follow_redirects=False, timeout=14)
        response.raise_for_status()
        row = response.json()
        if (row["provider_name"] == "YouTube" and row["type"] == "video"
                and row["thumbnail_url"] == f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
                and all(isinstance(row[k], str) for k in FIELDS)):
            return {k: row[k] for k in FIELDS}
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        pass
    return None


if __name__ == "__main__":
    if not (OUTPUT.parent / "index.html").is_file() or OUTPUT.is_symlink():
        raise SystemExit("Build apps/web first. Output must be a regular file.")
    fetched = int(time.time() * 1000)
    with ThreadPoolExecutor(max_workers=5) as pool:
        clips = {key: value for key, value in zip(IDS, pool.map(fetch, IDS)) if value}
    OUTPUT.write_text(json.dumps({"fetched": fetched, "clips": clips}, ensure_ascii=False), encoding="utf-8")
    print(f"Refreshed {len(clips)}/{len(IDS)} public video previews. Replace/remove artifact after 7 days.")
