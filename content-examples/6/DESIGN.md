---
name: Terrassa Veïnal
colors:
  surface: '#fcf9f8'
  surface-dim: '#dcd9d9'
  surface-bright: '#fcf9f8'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f3f2'
  surface-container: '#f0eded'
  surface-container-high: '#eae7e7'
  surface-container-highest: '#e4e2e1'
  on-surface: '#1b1c1c'
  on-surface-variant: '#57423b'
  inverse-surface: '#303030'
  inverse-on-surface: '#f3f0f0'
  outline: '#8a726a'
  outline-variant: '#dec0b7'
  surface-tint: '#a23e18'
  primary: '#9f3c16'
  on-primary: '#ffffff'
  primary-container: '#bf542c'
  on-primary-container: '#fffbff'
  inverse-primary: '#ffb59c'
  secondary: '#456554'
  on-secondary: '#ffffff'
  secondary-container: '#c7ebd6'
  on-secondary-container: '#4b6b5a'
  tertiary: '#615b51'
  on-tertiary: '#ffffff'
  tertiary-container: '#7b7469'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbcf'
  primary-fixed-dim: '#ffb59c'
  on-primary-fixed: '#390c00'
  on-primary-fixed-variant: '#822801'
  secondary-fixed: '#c7ebd6'
  secondary-fixed-dim: '#accfba'
  on-secondary-fixed: '#012114'
  on-secondary-fixed-variant: '#2e4d3e'
  tertiary-fixed: '#ebe1d4'
  tertiary-fixed-dim: '#cec5b9'
  on-tertiary-fixed: '#1f1b13'
  on-tertiary-fixed-variant: '#4c463d'
  background: '#fcf9f8'
  on-background: '#1b1c1c'
  surface-variant: '#e4e2e1'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 30px
    fontWeight: '700'
    lineHeight: 38px
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 26px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 22px
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  margin: 1.5rem
  margin-desktop: 3rem
  space-xs: 0.5rem
  space-sm: 0.75rem
  space-md: 1.25rem
  space-lg: 2rem
  space-xl: 3rem
---

## Brand & Style

This design system supports **Xarxa de Favors de Terrassa**, a Catalan neighborhood mutual aid community. The personality is human, welcoming, and serene—evoking the warmth of a local plaza where neighbors of all ages, especially older adults, feel safe asking for and offering help.

The visual direction blends **Minimalism** with **Tactile** warmth:
- **Generous whitespace and calm pacing:** Uncluttered layouts with short, scannable paragraphs prevent cognitive overload.
- **High-contrast clarity:** Crisp dark charcoal text on luminous cream and white surfaces ensures effortless reading for aging eyes.
- **Approachable, non-corporate geometry:** Soft, rounded corners and organic, sun-baked neighborhood tones replace rigid, institutional grids.

## Colors

The palette is anchored in **light mode**, pairing a luminous, paper-like cream canvas (`#FAF7F2`) with pure white (`#FFFFFF`) elevated cards to create gentle, natural separation without harshness.

- **Primary (`#C85A32` — Warm Terracotta):** Used for primary calls to action, active navigation states, and key community highlights. Always pair with pure white (`#FFFFFF`) text for strong contrast.
- **Secondary (`#4E6E5D` — Natural Sage Green):** Dedicated to WhatsApp action buttons, neighbor-to-neighbor contact triggers, and positive confirmation states.
- **Tertiary (`#F3E9DC` — Soft Ochre):** Used as a warm accent background for callout banners, community announcements, and category highlights.
- **Neutral (`#2B2B2B` — Dark Charcoal):** The default color for all body copy, headings, and primary icons, ensuring high legibility against both `#FAF7F2` and `#FFFFFF` surfaces. Secondary metadata and captions may use a softer charcoal (`#595550`) while maintaining WCAG AA contrast.

## Typography

Typography prioritizes effortless readability for older adults while preserving a warm, neighborly voice.

- **Plus Jakarta Sans** is used for headlines and interactive labels, bringing soft, rounded geometry that feels approachable and human.
- **Inter** is used for body copy, offering open apertures and clear letterforms at comfortable reading sizes (`18px` default for primary reading, `16px` minimum for standard body text).
- Keep paragraphs short (2–3 sentences maximum) and constrain line lengths to 60–70 characters for comfortable scanning.

## Layout & Spacing

The layout uses a **fluid 12-column grid** constrained to a comfortable maximum reading width (`1120px` centered) so content never stretches too wide on large monitors.

- **Mobile (`< 768px`):** Single-column stack with `1.5rem` (`24px`) outer margins and `1.5rem` (`24px`) vertical gaps between cards. Touch targets and interactive rows maintain generous breathing room.
- **Tablet (`768px – 1024px`):** 8-column grid with `1.5rem` gutters, allowing 2-column card pairings for favor listings.
- **Desktop (`> 1024px`):** 12-column grid with `1.5rem` gutters and `3rem` (`48px`) outer margins, supporting 3-column favor grids or a 2-column split for reading and action panels.

## Elevation & Depth

Hierarchy is conveyed through **tonal layers** paired with **extra-soft ambient shadows** rather than heavy borders:

- **Base Canvas:** `#FAF7F2` (soft cream) sits at the lowest visual tier.
- **Elevated Cards & Modals:** `#FFFFFF` (pure white) sits above the cream canvas, reinforced by a subtle, warm-tinted ambient shadow (`0 4px 20px rgba(43, 43, 43, 0.05)`) and an optional `1px` low-contrast outline (`rgba(43, 43, 43, 0.06)`).
- **Accent Containers:** `#F3E9DC` (soft ochre) sits flush with the canvas or within cards to highlight important neighborhood notices without adding visual noise.

## Shapes

The design system uses a **Rounded** shape language (`roundedness: 2`) to reinforce a welcoming, non-corporate feel:

- **Standard controls** (buttons, input fields, chips) use `0.5rem` (`8px`) to `0.75rem` (`12px`) corner radii, or pill shapes (`9999px`) for primary action buttons and status tags.
- **Cards and containers** use `rounded-lg` (`1rem` / `16px`) for standard favor cards and `rounded-xl` (`1.5rem` / `24px`) for featured hero banners and modal dialogs.

## Components

All interactive components are sized for easy tapping and clear visual feedback, especially for older adults:

- **Buttons:** Minimum height of `48px` with `16px` bold label text. Primary buttons use `#C85A32` (terracotta) with `#FFFFFF` text and pill-shaped or `12px` rounded corners. WhatsApp action buttons use `#4E6E5D` (sage green) with `#FFFFFF` text and a leading WhatsApp icon. Secondary buttons use a `#FFFFFF` surface with a `1.5px` `#2B2B2B` border.
- **Cards (Favor Listings):** Pure white (`#FFFFFF`) background, `16px`–`24px` (`rounded-lg` to `rounded-xl`) corners, `24px` internal padding (`space-lg`), and soft ambient shadow. Each card displays a clear category chip, a concise title (`headline-sm`), a short 2-line description (`body-md`), and a prominent WhatsApp or detail button.
- **Chips & Category Tags:** Soft ochre (`#F3E9DC`) background with `#2B2B2B` text (`label-md`), `9999px` pill radius, and `6px 14px` padding.
- **Input Fields:** `#FFFFFF` background, `48px` minimum height, `12px` rounded corners, and a clear `1.5px` border (`#2B2B2B` at 25% opacity, darkening to `#C85A32` on focus). Always pair with a visible, persistent label above the field.
- **Checkboxes & Radio Buttons:** Enlarged `24px × 24px` hit areas with `2px` borders and `#C85A32` active fill, paired with `18px` (`body-lg`) labels.
- **Lists:** Generous `16px` vertical spacing between items, separated by subtle `1px` dividers (`rgba(43, 43, 43, 0.08)`) rather than heavy boxes.