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
TOKENS_CSS = ROOT / "themes" / "xarxa-favors" / "assets" / "css" / "00-tokens.css"

# WCAG 2.x AA: text normal >= 4.5:1.
MIN_CONTRAST = 4.5

# Parelles (color de text, color de fons) que fa servir el tema, amb noms
# dels tokens de 00-tokens.css. Si afegeixes una combinacio nova de text
# sobre fons, afegeix-la aqui.
TEXT_PAIRS = [
    *[(fg, bg) for fg in ("ink", "ink-70", "brand-text")
      for bg in ("paper", "card", "brand-15", "meadow-15", "sun-15")],
    ("paper", "ink"),
    ("paper", "ink-hover"),
    ("paper", "brand-text"),
    ("ink", "brand"),
    ("error", "error-15"),
]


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

    parent_ids = {
        item["parent"].strip()
        for item in menus["main"]
        if isinstance(item, dict) and isinstance(item.get("parent"), str) and item["parent"].strip()
    }
    identifiers = {
        item["identifier"].strip()
        for item in menus["main"]
        if isinstance(item, dict) and isinstance(item.get("identifier"), str) and item["identifier"].strip()
    }
    missing_parents = parent_ids - identifiers
    if missing_parents:
        raise CheckFailure(f"menus.main references unknown parent identifier(s): {', '.join(sorted(missing_parents))}")

    seen_urls: set[str] = set()
    for index, item in enumerate(menus["main"]):
        if not isinstance(item, dict):
            raise CheckFailure(f"menus.main[{index}] is not a table")
        name = item.get("name")
        url = item.get("url")
        ident = item.get("identifier")
        is_dropdown_parent = isinstance(ident, str) and ident.strip() in parent_ids
        if not isinstance(name, str) or not name.strip():
            raise CheckFailure(f"menus.main[{index}] has no name")
        if not isinstance(url, str) or not url.strip():
            if is_dropdown_parent:
                continue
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


def _parse_tokens(css: str) -> dict[str, str]:
    return {name: value.lower() for name, value in re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;", css)}


def _relative_luminance(hex_color: str) -> float:
    channels = []
    for i in (1, 3, 5):
        c = int(hex_color[i:i + 2], 16) / 255
        channels.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    r, g, b = channels
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(fg: str, bg: str) -> float:
    l1, l2 = sorted((_relative_luminance(fg), _relative_luminance(bg)), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def check_contrast() -> None:
    tokens = _parse_tokens(TOKENS_CSS.read_text(encoding="utf-8"))
    failures = []
    for fg, bg in TEXT_PAIRS:
        missing = [name for name in (fg, bg) if name not in tokens]
        if missing:
            raise CheckFailure(f"00-tokens.css has no hex value for --{', --'.join(missing)}")
        ratio = contrast_ratio(tokens[fg], tokens[bg])
        if ratio < MIN_CONTRAST:
            failures.append(f"--{fg} on --{bg}: {ratio:.2f}:1")
    if failures:
        raise CheckFailure(f"text contrast below {MIN_CONTRAST}:1 (WCAG AA): " + "; ".join(failures))


CHECKS = [check_build, check_config, check_contrast]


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
