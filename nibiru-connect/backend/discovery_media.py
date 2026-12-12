"""Optional Commons credits for a *specific* Wikidata image statement.

Only Wikidata-bound files are eligible. No image search, generated artwork, arbitrary
URL fetches, or image metadata in Gemini. Missing rights/data means no image.
"""
import asyncio
from hashlib import md5
from html.parser import HTMLParser
import json
import re
from time import monotonic
from urllib.parse import quote, unquote

import httpx
from pydantic import BaseModel

COMMONS = "https://commons.wikimedia.org/w/api.php"
SOURCE = "https://commons.wikimedia.org/wiki/File:"
UPLOAD = "https://upload.wikimedia.org/wikipedia/commons/"
FILE = re.compile(r"[\w(][\w .,'’&()+–—-]{0,156}\.(?:jpg|jpeg|png|svg|webp)", re.IGNORECASE)
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
        "svg": "image/svg+xml"}
TERMS = {
    f"CC {kind.upper()} {version}": (f"cc-{kind}-{version}", f"licenses/{kind}/{version}")
    for kind in ("by", "by-sa") for version in ("2.0", "2.5", "3.0", "4.0")
}
TERMS["CC0"] = ("cc-zero", "publicdomain/zero/1.0")
TERMS["CC0 1.0"] = TERMS["CC0"]
_COOLDOWN = 0.0


class CommonsMedia(BaseModel):
    thumbnailUrl: str
    sourceUrl: str
    title: str
    artist: str
    license: str
    licenseUrl: str


def file_title(binding: object) -> str:
    """Parse only the canonical Commons URI form emitted by WDQS for P18 / P154."""
    if not isinstance(binding, dict) or binding.get("type") != "uri":
        return ""
    url = binding.get("value")
    if not isinstance(url, str) or len(url) > 1024:
        return ""
    match = re.fullmatch(r"https?://commons\.wikimedia\.org/wiki/Special:FilePath/([^/?#]+)", url)
    if not match:
        return ""
    name = unquote(match[1]).replace("_", " ")
    return name if FILE.fullmatch(name) and ".." not in name else ""


class _Credit(HTMLParser):
    """Keep actual credit text, never user-supplied markup, URLs or attributes."""
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag not in {"a", "br", "span", "b", "i", "small", "strong", "em", "div", "p"}:
            raise ValueError
        if tag in {"br", "div", "p"}:
            self.parts.append(" ")

    def handle_data(self, data):
        self.parts.append(data)


def _credit(raw: str) -> str:
    if not isinstance(raw, str) or len(raw) > 4096:
        raise ValueError
    parser = _Credit()
    parser.feed(raw)
    parser.close()
    credit = " ".join("".join(parser.parts).split())
    if (not re.fullmatch(r"[\w\s.,'’&()+:;©/\-–—]{2,160}", credit)
            or re.search(r"https?:|www\.|\bunknown\b|\d{7}", credit, re.I)):
        raise ValueError
    return credit


def _asset(url: str, expected: str) -> bool:
    # Current Commons imageinfo also emits thumb.wikimedia.org with tracking
    # parameters. Validate the entire decoded path, then emit only our own URL.
    if not isinstance(url, str) or "#" in url:
        return False
    path, _, query = url.partition("?")
    if query and not re.fullmatch(r"utm_\w+=[\w.-]+(?:&utm_\w+=[\w.-]+)*", query):
        return False
    return path.startswith(("https://commons.wikimedia.org/", "https://upload.wikimedia.org/",
                            "https://thumb.wikimedia.org/")) and unquote(path) == expected


def _parse(page: dict, title: str) -> CommonsMedia:
    if (page["ns"] != 6 or page["imagerepository"] != "local" or page.get("badfile")
            or any(key in page for key in ("missing", "invalid", "redirect"))):
        raise ValueError
    info, = page["imageinfo"]
    if "filehidden" in info or info.get("badfile"):
        raise ValueError
    meta = {k: v["value"] for k, v in info["extmetadata"].items()}
    license_name = meta["LicenseShortName"]
    license_id, path = TERMS[license_name]
    license_url = "https://creativecommons.org/" + path + "/"
    if (meta["License"] != license_id or meta.get("Restrictions")
            or meta["LicenseUrl"].removesuffix("/") not in {
                scheme + "//creativecommons.org/" + path for scheme in ("https:", "http:", "")
            }):
        raise ValueError
    artist = _credit(meta["Artist"])
    if meta.get("Attribution"):
        specified = _credit(meta["Attribution"])
        if artist not in specified:
            raise ValueError
        artist = specified
    name = title.replace(" ", "_")
    mime = MIME[title.rsplit(".", 1)[-1].lower()]
    svg = mime == "image/svg+xml"
    if info["mime"] != mime or info["thumbmime"] != ("image/png" if svg else mime):
        raise ValueError
    if not (120 <= info["thumbwidth"] <= 1280 and 30 <= info["thumbheight"] <= 2400):
        raise ValueError
    # Filename MD5 is MediaWiki's public directory layout, not a security hash.
    digest = md5(name.encode(), usedforsecurity=False).hexdigest()
    prefix = f"{digest[0]}/{digest[:2]}/"
    if (not _asset(info["url"], UPLOAD + prefix + name)
            or not _asset(info["descriptionurl"], SOURCE + name)):
        raise ValueError
    thumb = info["thumburl"]
    size = re.search(r"/([1-9]\d{2,3})px-", thumb)
    if not size or not 120 <= int(size[1]) <= 1280:
        raise ValueError
    thumb_path = f"thumb/{prefix}{name}/{size[1]}px-{name}" + (".png" if svg else "")
    if not any(_asset(thumb, host + thumb_path)
               for host in (UPLOAD, "https://thumb.wikimedia.org/wikipedia/commons/")):
        raise ValueError
    return CommonsMedia(
        thumbnailUrl=UPLOAD + quote(thumb_path), sourceUrl=SOURCE + quote(name),
        title=title, artist=artist, license="CC0 1.0" if license_name == "CC0" else license_name,
        licenseUrl=license_url,
    )


async def lookup(client: httpx.AsyncClient, titles: set[str], user_agent: str) -> dict[str, CommonsMedia]:
    """One bounded batch after selection; media failure must not discard paid reports."""
    global _COOLDOWN
    if (not titles or len(titles) > 8 or monotonic() < _COOLDOWN
            or any(not FILE.fullmatch(t) or ".." in t for t in titles)):
        return {}
    params = {
        "action": "query", "format": "json", "formatversion": "2", "prop": "imageinfo",
        "titles": "|".join("File:" + t for t in sorted(titles)),
        "iiprop": "url|mime|thumbmime|extmetadata|badfile", "iiurlwidth": 500, "iilimit": 1,
        "iiextmetadatalanguage": "en",
        "iiextmetadatafilter": "License|LicenseShortName|LicenseUrl|Artist|Restrictions|Attribution",
    }
    try:
        async with asyncio.timeout(10), client.stream(
            "GET", COMMONS, params=params, follow_redirects=False,
            headers={"Accept": "application/json", "Accept-Encoding": "identity", "User-Agent": user_agent},
        ) as res:
            if res.status_code in (429, 503):
                delay = res.headers.get("retry-after", "")
                _COOLDOWN = monotonic() + (max(60, int(delay)) if delay.isdecimal() and len(delay) <= 8 else 300)
                return {}
            if res.status_code != 200 or res.headers.get("content-type", "").split(";")[0] != "application/json":
                return {}
            raw = bytearray()
            async for chunk in res.aiter_bytes(chunk_size=4096):
                if len(raw) + len(chunk) > 262144:
                    return {}
                raw.extend(chunk)
        data = json.loads(raw)
        if "warnings" in data or "error" in data or "redirects" in data["query"]:
            return {}
        pages = data["query"]["pages"]
        if not isinstance(pages, list) or len(pages) > len(titles):
            return {}
    except (TimeoutError, httpx.HTTPError, AttributeError, KeyError, TypeError, ValueError, RecursionError):
        return {}
    result = {}
    seen = set()
    for page in pages:
        try:
            title = page["title"].removeprefix("File:")
            if title not in titles or page["title"] != "File:" + title:
                continue
            if title in seen:
                result.pop(title, None)
                continue
            seen.add(title)
            result[title] = _parse(page, title)
        except (AssertionError, AttributeError, KeyError, TypeError, ValueError, RecursionError):
            continue
    return result
