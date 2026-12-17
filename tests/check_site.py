#!/usr/bin/env python3
"""Static checks for the generated Hugo site."""

from __future__ import annotations

import html
import json
import os
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = Path(os.environ.get("XARXA_PUBLIC", ROOT / "public"))


class CheckFailure(AssertionError):
    pass


def read(rel: str) -> str:
    path = PUBLIC / rel
    if not path.exists():
        raise CheckFailure(f"missing generated file: {rel}")
    return path.read_text(encoding="utf-8")


def assert_file(rel: str) -> None:
    if not (PUBLIC / rel).exists():
        raise CheckFailure(f"missing generated file: {rel}")


def assert_contains(rel: str, needle: str) -> None:
    body = read(rel)
    if needle not in body:
        raise CheckFailure(f"{rel} does not contain {needle!r}")


def assert_not_contains(rel: str, needle: str) -> None:
    body = read(rel)
    if needle in body:
        raise CheckFailure(f"{rel} unexpectedly contains {needle!r}")


def page_text(rel: str) -> str:
    body = html.unescape(read(rel))
    return (
        body.replace("’", "'")
        .replace("‘", "'")
        .replace("“", '"')
        .replace("”", '"')
    )


def assert_text_contains(rel: str, needle: str) -> None:
    if needle not in page_text(rel):
        raise CheckFailure(f"{rel} does not contain {needle!r}")


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tags: list[tuple[str, dict[str, str]]] = []
        self.h1_count = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key: value or "" for key, value in attrs}
        self.tags.append((tag, values))
        if tag == "h1":
            self.h1_count += 1


def parse(rel: str) -> PageParser:
    parser = PageParser()
    parser.feed(read(rel))
    return parser


def check_build() -> None:
    assert_file("index.html")
    body = read("index.html")
    if not re.search(r'<html[^>]*\blang=("?ca"?)(\s|>)', body):
        raise CheckFailure('index.html is not marked as lang="ca"')
    assert_contains("index.html", "<main")
    assert_contains("index.html", "</html>")


def check_shell() -> None:
    for needle in (
        "skip-link",
        "href=#main",
        "<header",
        "<footer",
        "Inici",
        "Valors",
        "Grups",
        "/grups/",
        "FAQ",
        "Normes",
        "Blog",
        "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N",
        "xarxadefavors@gmail.com",
    ):
        assert_contains("index.html", needle)
    body = read("index.html")
    nav = re.search(r'<nav class="?site-nav"?[^>]*>(.*?)</nav>', body, flags=re.DOTALL)
    if not nav:
        raise CheckFailure("index.html has no main navigation")
    labels = []
    for attrs, inner in re.findall(r"<a\b([^>]*)>(.*?)</a>", nav.group(1), flags=re.DOTALL):
        if "site-nav__link" not in attrs:
            continue
        labels.append(html.unescape(re.sub(r"<[^>]+>", "", inner)).strip())
    if labels != ["Inici", "Valors", "Grups", "FAQ", "Normes", "Blog"]:
        raise CheckFailure(f"main navigation labels are {labels!r}")
    if not re.search(r'<link[^>]+href="?/css/main(?:\.min)?\.[a-f0-9]+\.css', body):
        raise CheckFailure("index.html has no fingerprinted /css/main.<hash>.css link")


def check_external_links() -> None:
    body = read("index.html")
    for attrs, inner in re.findall(r"<a\b([^>]*)>(.*?)</a>", body, flags=re.DOTALL):
        if "target=_blank" not in attrs and 'target="_blank"' not in attrs:
            continue
        if "noopener" not in attrs or "noreferrer" not in attrs:
            raise CheckFailure(f"external link missing rel safety: <a{attrs}>")
        text = re.sub(r"<[^>]+>", "", inner).strip()
        if not text and "aria-label=" not in attrs:
            raise CheckFailure(f"external link has no accessible name: <a{attrs}>")


def css_bundle() -> tuple[str, str]:
    body = read("index.html")
    match = re.search(r'href="?(/css/main(?:\.min)?\.[a-f0-9]+\.css)', body)
    if not match:
        raise CheckFailure("index.html has no fingerprinted CSS bundle")
    rel = match.group(1).lstrip("/")
    path = PUBLIC / rel
    if not path.exists():
        raise CheckFailure(f"CSS bundle does not exist: {rel}")
    return rel, path.read_text(encoding="utf-8")


def check_css() -> None:
    rel, css = css_bundle()
    compact = re.sub(r"\s+", "", css).lower()
    for needle in (
        "--paper:#fcf7ef",
        "--ink:#2c2b2a",
        "--brand:#3cbee1",
        "--brand-text:#1f6f80",
        ":focus-visible",
        "prefers-reduced-motion:reduce",
        "overflow-wrap:anywhere",
        "@font-face",
    ):
        if needle not in compact:
            raise CheckFailure(f"{rel} does not contain {needle!r}")
    for forbidden in ("@importurl(\"http", "fonts.googleapis.com", "cdn."):
        if forbidden in compact:
            raise CheckFailure(f"{rel} contains external dependency {forbidden!r}")


def luminance(hex_colour: str) -> float:
    value = hex_colour.lstrip("#")
    channels = [int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)]

    def linear(channel: float) -> float:
        return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4

    red, green, blue = (linear(channel) for channel in channels)
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def contrast(foreground: str, background: str) -> float:
    lighter, darker = sorted((luminance(foreground), luminance(background)), reverse=True)
    return (lighter + 0.05) / (darker + 0.05)


def source_css(name: str) -> str:
    return (ROOT / "themes/xarxa-favors/assets/css" / name).read_text(encoding="utf-8")


def check_wrapping() -> None:
    base = source_css("10-base.css")
    if not re.search(r"h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6,\s*summary\s*\{[^}]*overflow-wrap:\s*anywhere", base):
        raise CheckFailure("headings and summaries do not use overflow-wrap: anywhere")
    pages = source_css("40-pages.css")
    if re.search(r"\.hero-chip\s*\{[^}]*white-space:\s*nowrap", pages):
        raise CheckFailure("hero chips still force nowrap")


def check_reading_measure() -> None:
    pages = source_css("40-pages.css")
    for selector in (".faq-item__body", ".faq-preview__item p", ".manifest p"):
        pattern = re.escape(selector) + r"\s*\{[^}]*max-width:\s*68ch"
        if not re.search(pattern, pages):
            raise CheckFailure(f"{selector} has no 68ch reading measure")


def check_meta_quality() -> None:
    pages = (
        "index.html",
        "valors/index.html",
        "grups/index.html",
        "faq/index.html",
        "normes/index.html",
        "blog/index.html",
        "blog/agenda/index.html",
        "blog/passades/index.html",
        "blog/passades/cafe-de-la-xarxa/index.html",
        "blog/entrades/index.html",
        "blog/entrades/demanar-ajuda/index.html",
        "blog/agenda/trobada-oberta/index.html",
    )
    for rel in pages:
        body = read(rel)
        match = re.search(r'<meta[^>]+name="?description"?[^>]+content="([^"]*)"', body)
        if not match:
            raise CheckFailure(f"{rel} has no meta description")
        description = html.unescape(match.group(1))
        if "\n" in description or "\r" in description:
            raise CheckFailure(f"{rel} meta description contains a newline")
        if not 50 <= len(description) <= 160:
            raise CheckFailure(f"{rel} meta description length is {len(description)}")
        if re.search(r"&[a-zA-Z]+;", match.group(1)):
            raise CheckFailure(f"{rel} meta description contains an HTML entity")
        for block in jsonld_blocks(rel):
            if block.get("description") and len(block["description"]) > 160:
                raise CheckFailure(f"{rel} JSON-LD description is too long")


def check_targets() -> None:
    sources = "\n".join(source_css(name) for name in ("20-layout.css", "40-pages.css"))
    for selector in (
        ".site-nav__link",
        ".site-footer__links a",
        ".blog-tabs__link",
        ".back-link",
        ".blog-preview__all",
        ".post-card__link",
    ):
        pattern = re.escape(selector) + r"[^{]*\{[^}]*min-height:\s*2\.75rem"
        if not re.search(pattern, sources):
            raise CheckFailure(f"{selector} has no 44px minimum target")


def check_contrast() -> None:
    pairs = (
        ("#2c2b2a", "#fcf7ef", 4.5),
        ("#6a6865", "#fcf7ef", 4.5),
        ("#2c2b2a", "#3cbee1", 4.5),
        ("#2c2b2a", "#67be93", 4.5),
        ("#1f6f80", "#fcf7ef", 4.5),
    )
    for foreground, background, minimum in pairs:
        ratio = contrast(foreground, background)
        if ratio < minimum:
            raise CheckFailure(f"contrast {foreground} on {background} is {ratio:.2f}:1, needs {minimum}:1")


def check_home() -> None:
    body = read("index.html")
    if parse("index.html").h1_count != 1:
        raise CheckFailure("landing page must have exactly one h1")
    for needle in (
        "La teva comunitat, més a prop que mai",
        "Altruisme pur",
        "Zero deutes",
        "Comunitat viva",
        "Entra a la comunitat",
        "Demana o ofereix un cop de mà",
        "Acorda els detalls i agraeix-ho",
        "Pujar una bossa pesada",
        "Acompanyar a una visita mèdica",
        "Regar les plantes",
        "Ensenyar a fer servir el mòbil",
        "Prestar una escala o una eina",
        "Passejar el gos un matí",
        "T'hi sumes? Aquí tothom hi té un lloc",
        "/valors/",
        "/faq/",
        "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N",
    ):
        if needle not in body:
            raise CheckFailure(f"landing page does not contain {needle!r}")
    for removed in ("Petits gestos que fan barri", "favour-grid", "favour-card"):
        if removed in body:
            raise CheckFailure(f"landing page still contains removed favours section marker {removed!r}")


HERO_FAVOUR_TITLES = (
    "Pujar una bossa pesada",
    "Acompanyar a una visita mèdica",
    "Regar les plantes",
    "Ensenyar a fer servir el mòbil",
    "Prestar una escala o una eina",
    "Passejar el gos un matí",
)
HERO_FAVOUR_ICONS = ("heart", "walk", "leaf", "book", "handshake", "coffee")


class HeroLabelParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.labels: list[str] = []
        self._inside = False
        self._buffer = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "span" and "hero-chip__label" in (values.get("class") or "").split():
            self._inside = True
            self._buffer = ""

    def handle_data(self, data: str) -> None:
        if self._inside:
            self._buffer += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "span" and self._inside:
            self.labels.append(self._buffer.strip())
            self._inside = False


def check_hero_favours() -> None:
    rel = "index.html"
    parser = parse(rel)
    hero = None
    button = None
    live = None
    script = None
    for tag, attrs in parser.tags:
        classes = (attrs.get("class") or "").split()
        if tag == "div" and "data-hero-favours" in attrs:
            hero = attrs
        if tag == "button" and "hero__art-toggle" in classes:
            button = attrs
        if tag == "p" and "data-hero-favours-live" in attrs:
            live = attrs
        if tag == "script" and "/js/hero-favours" in attrs.get("src", ""):
            script = attrs
    if hero is None:
        raise CheckFailure("hero panel has no data-hero-favours hook")
    try:
        favours = json.loads(hero.get("data-favours", ""))
    except json.JSONDecodeError as exc:
        raise CheckFailure(f"hero data-favours is not valid JSON: {exc}")
    if [item.get("title") for item in favours] != list(HERO_FAVOUR_TITLES):
        raise CheckFailure("hero data-favours titles do not match content")
    if [item.get("icon") for item in favours] != list(HERO_FAVOUR_ICONS):
        raise CheckFailure("hero data-favours icons do not match content")
    labels = HeroLabelParser()
    labels.feed(read(rel))
    if labels.labels != list(HERO_FAVOUR_TITLES[:3]):
        raise CheckFailure(f"hero default chip labels are {labels.labels!r}")
    if button is None:
        raise CheckFailure("hero panel has no overlay button")
    if button.get("type") != "button":
        raise CheckFailure("hero overlay button is not type=button")
    if button.get("aria-label") != "Mostra altres exemples de favors":
        raise CheckFailure("hero overlay button has no accessible label")
    if "hidden" not in button:
        raise CheckFailure("hero overlay button is exposed without JavaScript")
    if live is None or live.get("aria-live") != "polite":
        raise CheckFailure("hero panel has no polite live region")
    if script is None:
        raise CheckFailure("index.html has no hero favours script")
    src = script["src"]
    if not re.match(r"^/js/hero-favours(\.[a-z0-9]+)*\.[a-f0-9]+\.js$", src):
        raise CheckFailure(f"hero script is not fingerprinted: {src}")
    if not script.get("integrity"):
        raise CheckFailure("hero script has no integrity hash")
    if "defer" not in script:
        raise CheckFailure("hero script is not deferred")
    bundle = PUBLIC / src.lstrip("/")
    if not bundle.exists() or bundle.stat().st_size == 0:
        raise CheckFailure(f"hero script bundle is missing: {src}")
    js = bundle.read_text(encoding="utf-8")
    for needle in ("prefers-reduced-motion", "hero__chips--swapping", "Ara es mostren", "#icon-"):
        if needle not in js:
            raise CheckFailure(f"{src} does not contain {needle!r}")
    _, css = css_bundle()
    compact = re.sub(r"\s+", "", css).lower()
    for needle in (".hero__art-toggle", ".hero__chips--swapping"):
        if needle not in compact:
            raise CheckFailure(f"CSS bundle does not contain {needle!r}")


def check_valors() -> None:
    rel = "valors/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("valors page must have exactly one h1")
    for needle in (
        "Qui som i què ens mou",
        "Altruisme pur i sense condicions",
        "Dignitat en demanar",
        "Gaudi i creativitat",
        "Inclusió i comunitat",
        "Sostenibilitat i consum conscient",
        "L'origen d'una espurna col·lectiva",
        "El Manifest de la Xarxa de Favors",
        "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N",
    ):
        assert_text_contains(rel, needle)


GROUPS = (
    "Jocs de Taula",
    "Sortides culturals i d'oci",
    "Cames i Rodes de la Xarxa",
    "Xat de la Xarxa",
    "Quedem?",
    "De mà en mà",
    "Algú pot?",
    "Caminem",
)
GROUP_PLACEHOLDER = "Grup de la comunitat dedicat a aquesta temàtica. Descripció pendent d'actualitzar."


def check_grups() -> None:
    rel = "grups/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("grups page must have exactly one h1")
    assert_text_contains(rel, "Grups de la comunitat")
    body = read(rel)
    cards = re.findall(
        r'<article[^>]*class="?card group-card"?[^>]*>(.*?)</article>',
        body,
        flags=re.DOTALL,
    )
    if len(cards) != len(GROUPS):
        raise CheckFailure(f"grups page has {len(cards)} group cards, expected {len(GROUPS)}")

    def plain(fragment: str) -> str:
        return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())

    names = []
    for card in cards:
        heading = re.search(r"<h3[^>]*>(.*?)</h3>", card, flags=re.DOTALL)
        paragraph = re.search(r"<p[^>]*>(.*?)</p>", card, flags=re.DOTALL)
        if not heading or not paragraph:
            raise CheckFailure("group card is missing a name or description")
        names.append(plain(heading.group(1)))
        if plain(paragraph.group(1)) != GROUP_PLACEHOLDER:
            raise CheckFailure("group card does not contain the placeholder description")
    if tuple(names) != GROUPS:
        raise CheckFailure(f"group names are {names!r}")
    assert_not_contains(rel, "Entra a la Web")


def check_faq() -> None:
    rel = "faq/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("FAQ page must have exactly one h1")
    body = read(rel)
    details = re.findall(r"<details\b.*?</details>", body, flags=re.DOTALL)
    if len(details) < 8:
        raise CheckFailure(f"FAQ page has only {len(details)} details blocks")
    for index, block in enumerate(details, start=1):
        if "<summary" not in block:
            raise CheckFailure(f"FAQ details block {index} has no summary")
    for needle in (
        "Sobre la filosofia i els favors",
        "Sobre WhatsApp i com participar-hi",
        "Sobre confiança, convivència i organització",
        "Encara tens algun dubte? Parlem-ne!",
        "xarxadefavors@gmail.com",
        "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N",
    ):
        assert_text_contains(rel, needle)


def check_normes() -> None:
    rel = "normes/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("normes page must have exactly one h1")
    for needle in (
        "Normes de convivència i codi ètic",
        "1. Ajuda 100 % gratuïta, voluntària i sense ànim de lucre",
        "2. Sense deute ni obligació de retorn",
        "3. Cooperació veïnal, no serveis professionals",
        "4. Protecció de la salut i rigor",
        "5. Respecte i gestió privada de discrepàncies",
        "6. Privacitat i ús responsable dels contactes",
        "Què NO acceptem",
        "Moderació i conseqüències",
        "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N",
    ):
        assert_text_contains(rel, needle)


def check_norms_source() -> None:
    data_path = ROOT / "data" / "normes.json"
    if not data_path.exists():
        raise CheckFailure("missing norms data file: data/normes.json")
    try:
        norms = json.loads(data_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise CheckFailure(f"data/normes.json is not valid JSON: {exc}") from exc
    for key in ("title", "eyebrow", "intro", "sections", "notAllowed", "contact"):
        if key not in norms:
            raise CheckFailure(f"data/normes.json is missing {key!r}")
    section_titles = [section.get("title") for section in norms["sections"]]
    if section_titles[:6] != [
        "1. Ajuda 100 % gratuïta, voluntària i sense ànim de lucre",
        "2. Sense deute ni obligació de retorn",
        "3. Cooperació veïnal, no serveis professionals",
        "4. Protecció de la salut i rigor",
        "5. Respecte i gestió privada de discrepàncies",
        "6. Privacitat i ús responsable dels contactes",
    ]:
        raise CheckFailure("data/normes.json does not contain the six numbered rules in order")
    if "Moderació i conseqüències" not in section_titles[6:]:
        raise CheckFailure("data/normes.json is missing the moderation section")
    not_allowed = norms["notAllowed"]
    if not_allowed.get("title") != "Què NO acceptem" or len(not_allowed.get("items", [])) != 7:
        raise CheckFailure("data/normes.json has an incomplete notAllowed section")
    content = (ROOT / "content" / "normes" / "_index.md").read_text(encoding="utf-8")
    for needle in (
        "Ajuda 100 % gratuïta",
        "Moderació i conseqüències",
        not_allowed["items"][0],
        norms["contact"],
    ):
        if needle in content:
            raise CheckFailure("content/normes/_index.md duplicates norms copy from data/normes.json")


def check_community_dialog() -> None:
    norms = json.loads((ROOT / "data" / "normes.json").read_text(encoding="utf-8"))
    whatsapp = "https://chat.whatsapp.com/GekxmhnIVbIJYywhRTPf0N"
    required_copy = [
        norms["title"],
        norms["intro"],
        *[section["title"] for section in norms["sections"]],
        norms["notAllowed"]["title"],
        norms["notAllowed"]["intro"],
        *norms["notAllowed"]["items"],
        norms["contact"],
    ]
    for path in sorted(PUBLIC.rglob("*.html")):
        rel = path.relative_to(PUBLIC).as_posix()
        body = html.unescape(path.read_text(encoding="utf-8"))
        if 'http-equiv="refresh"' in body or "http-equiv=refresh" in body:
            continue
        if body.count("data-community-dialog") != 1:
            raise CheckFailure(f"{rel} must contain exactly one community dialog")
        match = re.search(r"<dialog\b[^>]*data-community-dialog[^>]*>(.*?)</dialog>", body, flags=re.DOTALL)
        if not match:
            raise CheckFailure(f"{rel} community dialog is not a native dialog element")
        dialog = match.group(1)
        for hook in (
            "data-community-scroll",
            "data-community-accept",
            "data-community-join",
            "data-community-close",
            "data-community-status",
        ):
            if hook not in dialog:
                raise CheckFailure(f"{rel} community dialog is missing {hook}")
        dialog_text = re.sub(r"<[^>]+>", " ", dialog)
        for needle in required_copy:
            if needle not in dialog_text:
                raise CheckFailure(f"{rel} community dialog is missing {needle!r}")
        triggers = 0
        for attrs in re.findall(r"<a\b([^>]*)>", body):
            if whatsapp not in attrs:
                continue
            is_trigger = "data-community-link" in attrs
            is_dialog_join = "data-community-join" in attrs
            if is_trigger == is_dialog_join:
                raise CheckFailure(
                    f"{rel} has a WhatsApp link that is neither a marked trigger nor the dialog join link: {attrs.strip()}"
                )
            if is_trigger:
                triggers += 1
        if triggers == 0:
            raise CheckFailure(f"{rel} has no marked WhatsApp join trigger")


def check_blog_shell() -> None:
    for rel in (
        "blog/index.html",
        "blog/agenda/index.html",
        "blog/passades/index.html",
        "blog/entrades/index.html",
    ):
        assert_file(rel)
        if parse(rel).h1_count != 1:
            raise CheckFailure(f"{rel} must have exactly one h1")
        body = read(rel)
        for href in ("/blog/agenda/", "/blog/passades/", "/blog/entrades/"):
            if href not in body:
                raise CheckFailure(f"{rel} is missing blog tab {href}")
        for label in ("Agenda", "Activitats Passades", "Temes d'interès"):
            assert_text_contains(rel, label)
        if "aria-current" not in body:
            raise CheckFailure(f"{rel} does not mark the current blog tab")
    empty_states = {
        "themes/xarxa-favors/layouts/agenda/list.html": "Encara no hi ha activitats",
        "themes/xarxa-favors/layouts/passades/list.html": "Encara no hi ha activitats passades",
        "themes/xarxa-favors/layouts/entrades/list.html": "Encara no hi ha temes",
    }
    for template, needle in empty_states.items():
        source = (ROOT / template).read_text(encoding="utf-8")
        if needle not in source:
            raise CheckFailure(f"{template} has no empty state copy")


UPCOMING_EVENT_TITLES = (
    "Passejada tranquil·la pel Parc de Vallparadís",
    "Trobada oberta de la Xarxa",
)
PAST_EVENT_TITLES = (
    "Cafè de la Xarxa: ens posem cara!",
)


def check_agenda() -> None:
    rel = "blog/agenda/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("agenda page must have exactly one h1")
    body = read(rel)
    for title in UPCOMING_EVENT_TITLES:
        if title not in body:
            raise CheckFailure(f"agenda page does not contain {title!r}")
    for title in PAST_EVENT_TITLES:
        if title in body:
            raise CheckFailure(f"agenda page shows past activity {title!r}")
    if "Properes activitats" not in body:
        raise CheckFailure("agenda page has no upcoming activities heading")
    if "Activitats passades" in body:
        raise CheckFailure("agenda page still renders the past activities group")


def check_agenda_optional() -> None:
    rel = "blog/agenda/trobada-oberta/index.html"
    assert_file(rel)
    assert_text_contains(rel, "Horari i lloc a confirmar")
    assert_not_contains(rel, "&lt;no value&gt;")


def check_passades() -> None:
    rel = "blog/passades/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("passades page must have exactly one h1")
    body = read(rel)
    for title in PAST_EVENT_TITLES:
        if title not in body:
            raise CheckFailure(f"passades page does not contain {title!r}")
    for title in UPCOMING_EVENT_TITLES:
        if title in body:
            raise CheckFailure(f"passades page shows upcoming activity {title!r}")
    assert_text_contains(rel, "Activitats passades")
    assert_text_contains(rel, "Ja ha passat")
    detail = "blog/passades/cafe-de-la-xarxa/index.html"
    assert_file(detail)
    if parse(detail).h1_count != 1:
        raise CheckFailure("passades detail page must have exactly one h1")
    assert_text_contains(detail, "Cafè de la Xarxa: ens posem cara!")
    assert_text_contains(detail, "Ja ha passat")
    assert_text_contains(detail, "Tornar a les activitats passades")


POST_TITLES = (
    "Un Cafè de la Xarxa ple de cares noves i bones idees",
    "Matí de sol, conversa i ritme pausat per Vallparadís",
    "El dia que em va fer vergonya demanar ajuda i vaig guanyar una amiga",
)


def jsonld_blocks(rel: str) -> list[dict]:
    body = read(rel)
    blocks = re.findall(r'<script[^>]*type="?application/ld\+json"?[^>]*>(.*?)</script>', body, flags=re.DOTALL)
    parsed = []
    for block in blocks:
        try:
            parsed.append(json.loads(block))
        except json.JSONDecodeError as exc:
            raise CheckFailure(f"{rel} has invalid JSON-LD: {exc}") from exc
    return parsed


def all_pages() -> list[Path]:
    return sorted(PUBLIC.rglob("*.html"))


def check_a11y() -> None:
    for path in all_pages():
        rel = str(path.relative_to(PUBLIC))
        parser = parse(rel)
        body = read(rel)
        if "http-equiv=refresh" in body or 'http-equiv="refresh"' in body:
            continue
        if parser.h1_count != 1:
            raise CheckFailure(f"{rel} has {parser.h1_count} h1 elements")
        if "skip-link" not in body:
            raise CheckFailure(f"{rel} has no skip link")
        for landmark in ("<header", "<main", "<footer"):
            if landmark not in body:
                raise CheckFailure(f"{rel} is missing {landmark}")
        for tag, attrs in parser.tags:
            if tag == "img" and "alt" not in attrs:
                raise CheckFailure(f"{rel} has an img without alt")
            if tag == "a" and attrs.get("target") == "_blank":
                rel_value = attrs.get("rel", "")
                if "noopener" not in rel_value or "noreferrer" not in rel_value:
                    raise CheckFailure(f"{rel} has an unsafe target=_blank link")
            if tag == "a" and attrs.get("href") == "#":
                raise CheckFailure(f"{rel} has a placeholder href=#")
        for script in re.findall(r"<script\b[^>]*>", body):
            if "application/ld+json" in script:
                continue
            if re.search(r'\bsrc=(?:"|\')?/js/[a-z0-9.-]+\.js', script) and "integrity=" in script:
                continue
            raise CheckFailure(f"{rel} has executable script: {script}")
        for block in re.findall(r"<details\b.*?</details>", body, flags=re.DOTALL):
            if "<summary" not in block:
                raise CheckFailure(f"{rel} has a details element without summary")


def check_links() -> None:
    for path in all_pages():
        rel = str(path.relative_to(PUBLIC))
        parser = parse(rel)
        for tag, attrs in parser.tags:
            if tag not in {"a", "link", "img", "script", "source"}:
                continue
            target = attrs.get("href") or attrs.get("src")
            if not target:
                continue
            if target.startswith(("http://", "https://", "mailto:", "tel:", "#", "data:")):
                continue
            if not target.startswith("/"):
                continue
            if target == "/":
                resolved = PUBLIC / "index.html"
            elif target.endswith("/"):
                resolved = PUBLIC / target.lstrip("/") / "index.html"
            else:
                resolved = PUBLIC / target.lstrip("/")
            if not resolved.exists():
                raise CheckFailure(f"{rel} links to missing file {target}")


def check_seo() -> None:
    pages = (
        "index.html",
        "valors/index.html",
        "grups/index.html",
        "faq/index.html",
        "normes/index.html",
        "blog/index.html",
        "blog/agenda/index.html",
        "blog/passades/index.html",
        "blog/passades/cafe-de-la-xarxa/index.html",
        "blog/entrades/index.html",
        "blog/entrades/demanar-ajuda/index.html",
        "blog/agenda/trobada-oberta/index.html",
    )
    for rel in pages:
        body = read(rel)
        if not re.search(r"<title>[^<]+</title>", body):
            raise CheckFailure(f"{rel} has no non-empty title")
        if not re.search(r'<meta[^>]+name="?description"?[^>]+content="?[^"]+', body):
            raise CheckFailure(f"{rel} has no non-empty meta description")
        if not re.search(r'<link[^>]+rel="?canonical"?[^>]+href="?[^"]+', body):
            raise CheckFailure(f"{rel} has no canonical URL")
        for prop in ("og:title", "og:description", "og:url"):
            if f'property="{prop}"' not in body and f"property={prop}" not in body:
                raise CheckFailure(f"{rel} has no {prop}")
    for rel in ("404.html", "sitemap.xml", "robots.txt", "index.xml"):
        assert_file(rel)
    home_types = {block.get("@type") for block in jsonld_blocks("index.html")}
    if "Organization" not in home_types:
        raise CheckFailure("home page has no Organization JSON-LD")
    post_types = {block.get("@type") for block in jsonld_blocks("blog/entrades/demanar-ajuda/index.html")}
    if "BlogPosting" not in post_types:
        raise CheckFailure("post page has no BlogPosting JSON-LD")
    event_types = {block.get("@type") for block in jsonld_blocks("blog/agenda/trobada-oberta/index.html")}
    if "Event" not in event_types:
        raise CheckFailure("event page has no Event JSON-LD")
    past_event_types = {block.get("@type") for block in jsonld_blocks("blog/passades/cafe-de-la-xarxa/index.html")}
    if "Event" not in past_event_types:
        raise CheckFailure("past event page has no Event JSON-LD")


def check_meta_fallback() -> None:
    rel = "blog/entrades/demanar-ajuda/index.html"
    body = read(rel)
    match = re.search(r'<meta[^>]+name="?description"?[^>]+content="?([^"]+)', body)
    if not match or not match.group(1).strip():
        raise CheckFailure("post without description has no fallback meta description")


def check_blog_hub() -> None:
    rel = "blog/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("blog hub must have exactly one h1")
    for needle in (
        "Properes activitats",
        "Activitats passades",
        "Temes d'interès",
        "Passejada tranquil·la pel Parc de Vallparadís",
        "Cafè de la Xarxa: ens posem cara!",
        "Un Cafè de la Xarxa ple de cares noves i bones idees",
        "/blog/agenda/",
        "/blog/passades/",
        "/blog/entrades/",
    ):
        assert_text_contains(rel, needle)
    text = page_text(rel)
    upcoming_start = text.index("Properes activitats")
    past_start = text.index("Activitats passades", upcoming_start)
    upcoming_only = text[upcoming_start:past_start]
    if "Cafè de la Xarxa: ens posem cara!" in upcoming_only:
        raise CheckFailure("blog hub shows a past event in the upcoming preview")


def check_entrades() -> None:
    rel = "blog/entrades/index.html"
    assert_file(rel)
    if parse(rel).h1_count != 1:
        raise CheckFailure("entrades page must have exactly one h1")
    body = read(rel)
    positions = []
    for title in POST_TITLES:
        if title not in body:
            raise CheckFailure(f"entrades page does not contain {title!r}")
        positions.append(body.index(title))
    if positions != sorted(positions):
        raise CheckFailure("posts are not ordered newest first")
    assert_text_contains(rel, "Temes d'interès")
    for slug in ("cafe-de-la-xarxa-cronica", "passejada-vallparadis-cronica", "demanar-ajuda"):
        detail = f"blog/entrades/{slug}/index.html"
        assert_file(detail)
        if parse(detail).h1_count != 1:
            raise CheckFailure(f"{detail} must have exactly one h1")
        assert_text_contains(detail, "Tornar a Temes d'interès")
    config = (ROOT / "hugo.toml").read_text(encoding="utf-8")
    if "pagerSize = 9" not in config:
        raise CheckFailure("pagination pagerSize is not 9")


def check_docs() -> None:
    required = {
        "README.md": ("hugo server", "hugo --gc --minify", "whatsappURL", "email", "eventDate", "content/blog/passades/", "content/grups/", "reviewNotes"),
        "themes/xarxa-favors/README.md": ("whatsappURL", "email", "eventDate", "cascade", "type: agenda", "type: passades", "type: entrades", "content/grups/_index.md"),
        "CONTENT-REVIEW.md": ("2025", "Casal", "Cadena de favors", "dates"),
    }
    for rel, needles in required.items():
        path = ROOT / rel
        if not path.exists():
            raise CheckFailure(f"missing documentation: {rel}")
        body = path.read_text(encoding="utf-8")
        for needle in needles:
            if needle not in body:
                raise CheckFailure(f"{rel} does not mention {needle!r}")
    for rel in ("archetypes/agenda.md", "archetypes/entrades.md"):
        if not (ROOT / rel).exists():
            raise CheckFailure(f"missing archetype: {rel}")
    config = (ROOT / "hugo.toml").read_text(encoding="utf-8")
    if "My New Hugo Project" in config:
        raise CheckFailure("hugo.toml still has the template title")


CHECKS = [
    check_build,
    check_shell,
    check_external_links,
    check_css,
    check_contrast,
    check_home,
    check_hero_favours,
    check_valors,
    check_grups,
    check_faq,
    check_normes,
    check_norms_source,
    check_community_dialog,
    check_blog_shell,
    check_agenda,
    check_agenda_optional,
    check_passades,
    check_entrades,
    check_blog_hub,
    check_seo,
    check_meta_fallback,
    check_a11y,
    check_links,
    check_docs,
    check_wrapping,
    check_reading_measure,
    check_meta_quality,
    check_targets,
]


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
