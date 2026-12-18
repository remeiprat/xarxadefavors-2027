#!/usr/bin/env python3
"""Static checks for the generated Hugo site."""

from __future__ import annotations

import os
import re
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = Path(os.environ.get("XARXA_PUBLIC", ROOT / "public"))
CONFIG = ROOT / "hugo.toml"


class CheckFailure(AssertionError):
    pass


def assert_file(rel: str) -> None:
    path = PUBLIC / rel
    if not path.exists():
        raise CheckFailure(f"missing generated file: {rel}")


def check_build() -> None:
    for rel in ("index.html", "404.html", "sitemap.xml", "robots.txt", "index.xml"):
        assert_file(rel)

    body = (PUBLIC / "index.html").read_text(encoding="utf-8")
    if not re.search(r'<html[^>]*\blang=("?ca"?)(\s|>)', body):
        raise CheckFailure('index.html is not marked as lang="ca"')
    if "<main" not in body:
        raise CheckFailure("index.html has no <main> element")
    if "</html>" not in body:
        raise CheckFailure("index.html has no closing </html> tag")

    for path in PUBLIC.rglob("*.html"):
        if "livereload.js" in path.read_text(encoding="utf-8"):
            raise CheckFailure(f"{path.relative_to(PUBLIC)} contains a livereload script")


def check_config() -> None:
    try:
        config = tomllib.loads(CONFIG.read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as exc:
        raise CheckFailure(f"hugo.toml is not valid TOML: {exc}") from exc

    params = config.get("params")
    if not isinstance(params, dict):
        raise CheckFailure("hugo.toml has no [params] table")
    for key in ("description", "whatsappURL", "email", "ogImage"):
        value = params.get(key)
        if not isinstance(value, str) or not value.strip():
            raise CheckFailure(f"hugo.toml is missing a non-empty params.{key}")

    menus = config.get("menus")
    if not isinstance(menus, dict) or not isinstance(menus.get("main"), list):
        raise CheckFailure("hugo.toml has no [[menus.main]] entries")
    seen_urls: set[str] = set()
    for index, item in enumerate(menus["main"]):
        if not isinstance(item, dict):
            raise CheckFailure(f"menus.main[{index}] is not a table")
        name = item.get("name")
        url = item.get("url")
        if not isinstance(name, str) or not name.strip():
            raise CheckFailure(f"menus.main[{index}] has no name")
        if not isinstance(url, str) or not url.strip():
            raise CheckFailure(f"menus.main[{index}] has no url")
        if url in seen_urls:
            raise CheckFailure(f"menus.main[{index}] repeats url {url!r}")
        seen_urls.add(url)

    pagination = config.get("pagination")
    pager_size = pagination.get("pagerSize") if isinstance(pagination, dict) else None
    if isinstance(pager_size, bool) or not isinstance(pager_size, int) or pager_size <= 0:
        raise CheckFailure("hugo.toml has no positive [pagination] pagerSize")

    if config.get("baseURL") == "https://example.org/":
        print("WARN check_config: hugo.toml still has the placeholder baseURL")


CHECKS = [check_build, check_config]


def main() -> int:
    failed = 0
    for check in CHECKS:
        try:
            check()
        except CheckFailure as exc:
            print(f"FAIL {check.__name__}: {exc}")
            failed += 1
        else:
            print(f"PASS {check.__name__}")
    if failed:
        print(f"\n{failed} check(s) failed")
        return 1
    print(f"\nAll {len(CHECKS)} checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
