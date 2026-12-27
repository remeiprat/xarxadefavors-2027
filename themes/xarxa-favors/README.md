# Xarxa de Favors — Hugo theme

A warm, accessible Hugo theme built for Xarxa de Favors de Terrassa. It uses the official brand palette, local Google Sans and Quattrocento Sans fonts, an inline SVG icon sprite, and small progressive-enhancement scripts for the landing-page hero favour examples and the community norms dialog.

## Requirements

- Hugo 0.171 or newer.
- No Node, Tailwind, PostCSS or external CDN.

## Install

Copy the theme into `themes/xarxa-favors/`, then set:

```toml
theme = 'xarxa-favors'
locale = 'ca-ES'
defaultContentLanguage = 'ca'
```

The theme expects YAML frontmatter.

## Required site params

```toml
[params]
  description = "Short site description used as a fallback meta description and in structured data."
  whatsappURL = "https://chat.whatsapp.com/..."
  email = "hello@example.org"
  ogImage = "/brand/og-image.jpg"
```

`whatsappURL` and `email` drive the header CTA, footer, contact blocks and final CTAs. If `whatsappURL` is missing, WhatsApp CTAs are omitted. If `email` is missing, email links are omitted.

## Navigation

Define the main menu in the site config:

```toml
[[menus.main]]
  name = 'Inici'
  url = '/'
  weight = 10
```

The theme marks the current item with `aria-current="page"`.

## Content types

### Passades

Past activities live in `content/blog/passades/`. The section’s `_index.md` sets its `type` and a `cascade` so child pages inherit it:

```yaml
type: passades
cascade:
  type: passades
```

An activity needs `eventDate`. Full frontmatter:

```yaml
---
title: "Trobada de juny"
date: 2026-05-20
eventDate: 2026-06-12
eventTime: "18:00 h"
location: "Casal de Sant Pere (Terrassa)"
category: "Trobada"
summary: "Una trobada oberta per conèixer la Xarxa."
reviewNotes: []
---
```

`eventTime`, `location` and `reviewNotes` are optional. `/blog/passades/` renders past activities sorted descending and shows the text “Ja ha passat”.

### Ciència i altruisme (blog posts)

Posts live in `content/blog/entrades/` and inherit `type: entrades` from the section cascade. They need:

```yaml
date: 2026-06-12
summary: "Short card summary."
```

`description` is optional. The meta description falls back to `summary`, then the page summary, then the site description. Posts are paginated with the site’s `pagerSize`. The section is served at `/blog/entrades/` and labelled **Ciència i altruisme** in the interface.

### Static sections

Create section index pages for:

- `content/qui-som/_index.md` (includes values & alias `/valors/`)
- `content/faq/_index.md`
- `content/normes/_index.md`
- `content/grups/_index.md`

They are rendered by `layouts/valors/list.html`, `layouts/faq/list.html`, `layouts/normes/list.html` and `layouts/grups/list.html`.

The groups page reads a `groups` list from its frontmatter. Each item needs a `name` and `description`; `icon` is optional and defaults to `users`:

```yaml
groups:
  - name: "Jocs de Taula"
    icon: "users"
    description: "Group description."
```

### Blog hub

`content/blog/_index.md` renders `layouts/blog/list.html`. It previews past activities and the latest posts. The child sections are:

- `content/blog/passades/_index.md` with `type: passades` and `cascade.type: passades`
- `content/blog/entrades/_index.md` with `type: entrades` and `cascade.type: entrades`

## Assets

- `assets/css/00-tokens.css` — fonts and design tokens.
- `assets/css/10-base.css` — reset, typography and focus styles.
- `assets/css/20-layout.css` — containers, header and footer.
- `assets/css/30-components.css` — buttons, chips, cards, badges and the community norms dialog.
- `assets/css/40-pages.css` — landing, prose, FAQ, event and blog layouts.
- `assets/css/90-print.css` — print styles.
- `static/fonts/` — local woff2 files.
- `static/brand/` — logos (SVG, plus a 1200 px PNG used as the Organization logo in JSON-LD), mark, favicon and OG images.

CSS files are concatenated by `layouts/partials/head.html` and fingerprinted at build time.

## Partials

Useful partials:

- `date.html` — Catalan dates: `(dict "date" $date "format" "short"|"long"|"iso"|"day"|"month"|"month-long"|"weekday")`.
- `icon.html` — `(dict "name" "whatsapp" "class" "icon")`.
- `faq-group.html` — `(dict "group" $group)`.
- `event-card.html` and `post-card.html` — list cards.
- `cta.html` — final WhatsApp/email band.
- `community-dialog.html` — site-wide norms dialog; reads `data/normes.json` and works with `assets/js/community-dialog.js`. Mark WhatsApp join anchors with `data-community-link` so they open the dialog.

## Accessibility

- One `h1` per page.
- Skip link and semantic landmarks.
- Native `<details>` for FAQ and mobile navigation.
- Visible focus styles.
- 44px minimum interactive targets.
- Text contrast checked in `tests/check_site.py`: `check_contrast` reads the colour tokens from `assets/css/00-tokens.css` and fails the build if any text/background pair listed in `TEXT_PAIRS` is below 4.5:1 (WCAG AA). Add new pairs there when you introduce a new text-on-background combination.
- No colour-only status: past activities also show the text “Ja ha passat”.

## License and brand

The theme structure follows the project that contains it. The Xarxa de Favors name, logo, dandelion mark and written content belong to the collective. Font licences are in the `design-docs/TIPOGRAFÍA` archives of the private repository `remeiprat/xarxadefavors-disseny`.
