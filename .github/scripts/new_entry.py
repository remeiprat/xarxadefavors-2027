#!/usr/bin/env python3
"""Create a new content entry file for the Xarxa de Favors site."""

import json
import os
import re
import sys
import unicodedata
from datetime import date
from pathlib import Path

ENTRY_TYPES = {
    "agenda": ("content/blog/agenda", "agenda"),
    "passada": ("content/blog/passades", "agenda"),
    "entrada": ("content/blog/entrades", "entrades"),
}

AGENDA_TEMPLATE = """---
title: {title}
date: {day}
eventDate: {day}
eventTime: ""
location: ""
category: ""
summary: ""
reviewNotes: []
---
"""

ENTRADA_TEMPLATE = """---
title: {title}
date: {day}
summary: ""
description: ""
reviewNotes: []
---
"""


def slugify(title: str) -> str:
    normalized = unicodedata.normalize("NFKD", title)
    without_marks = "".join(c for c in normalized if not unicodedata.combining(c))
    slug = re.sub(r"[^a-z0-9]+", "-", without_marks.lower()).strip("-")
    if not slug:
        raise ValueError(f"Title produces an empty filename slug: {title!r}")
    return slug


def create_entry(repo_root: Path, entry_type: str, title: str, today: date) -> Path:
    if entry_type not in ENTRY_TYPES:
        raise ValueError(f"Unknown entry type: {entry_type!r}. Expected one of: {', '.join(ENTRY_TYPES)}")
    if not title.strip():
        raise ValueError("Title must not be blank.")

    folder, kind = ENTRY_TYPES[entry_type]
    slug = slugify(title)
    if len(slug) > 251:
        raise ValueError(f"Title produces a filename longer than 251 characters: {title!r}")
    destination = repo_root / folder / f"{slug}.md"

    template = AGENDA_TEMPLATE if kind == "agenda" else ENTRADA_TEMPLATE
    content = template.format(title=json.dumps(title, ensure_ascii=False), day=today.isoformat())

    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        with open(destination, "x", encoding="utf-8") as entry_file:
            entry_file.write(content)
    except FileExistsError:
        raise FileExistsError(_already_exists_message(repo_root, destination)) from None
    return destination


def _already_exists_message(repo_root: Path, destination: Path) -> str:
    relative = destination.relative_to(repo_root).as_posix()
    repository = os.environ.get("GITHUB_REPOSITORY")
    branch = os.environ.get("GITHUB_REF_NAME")
    if repository and branch:
        url = f"https://github.com/{repository}/edit/{branch}/{relative}"
        return f"Entry already exists: {relative} (edit it at {url})"
    return f"Entry already exists: {relative}"


def main(argv=None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    if len(args) != 2:
        print("Usage: new_entry.py <agenda|passada|entrada> <title>", file=sys.stderr)
        return 1

    entry_type, title = args
    try:
        path = create_entry(Path.cwd(), entry_type, title, date.today())
    except (ValueError, FileExistsError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1

    print(path.relative_to(Path.cwd()).as_posix())
    return 0


if __name__ == "__main__":
    sys.exit(main())
