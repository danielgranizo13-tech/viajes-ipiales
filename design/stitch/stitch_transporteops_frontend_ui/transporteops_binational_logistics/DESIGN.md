---
name: TransporteOps Binational Logistics
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#44474c'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#75777d'
  outline-variant: '#c5c6cd'
  surface-tint: '#525f75'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#0e1c2f'
  on-primary-container: '#77849c'
  inverse-primary: '#bac7e1'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#00164e'
  on-tertiary-container: '#6780d3'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d6e3fe'
  primary-fixed-dim: '#bac7e1'
  on-primary-fixed: '#0e1c2f'
  on-primary-fixed-variant: '#3a475c'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#dce1ff'
  tertiary-fixed-dim: '#b6c4ff'
  on-tertiary-fixed: '#00164e'
  on-tertiary-fixed-variant: '#264191'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-md:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  title-sm:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '700'
    lineHeight: 14px
    letterSpacing: 0.04em
  data-mono:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

## Brand & Style

This design system serves mission-critical cross-border freight operations between Ecuador and Peru. The brand personality is grounded, authoritative, dependable, and precision-driven. It bridges corporate supply chain management with intensive, high-speed field operations at customs terminals, border crossings (Quito–Tulcán–Ipiales, Huaquillas–Tumbes), and distribution hubs.

The visual style is **Corporate / Modern High-Density Utilitarian**. It avoids superficial decoration in favor of structural clarity, dense tabular presentation, instant visual triage, and robust readability under glare or adverse physical operational conditions. Interfaces prioritize structural white space, low-contrast structural dividers, and purposeful semantic color coding to minimize cognitive strain during high-stress dispatch cycles.

## Colors

The palette operates in a default light mode with balanced slate tones to avoid eye fatigue while ensuring strong daylight contrast.

- **Primary Canvas & Surfaces:** Background canvas uses neutral slate tint `#F8FAFC` (`slate-50`), with primary elevated surfaces set to pure `#FFFFFF`. Borders and interior partitions rely on subtle structural slates `#E2E8F0` and `#CBD5E1`.
- **Primary Logistic Corporate (`#0B192C`):** Used for navigation headers, core typography, high-priority interactive states, and top-level data headers.
- **Interactive Secondary Accent (`#2563EB`):** Drives actionable elements, primary action buttons, active tabs, and hyperlinked track-and-trace IDs.
- **Deep Accent (`#1E3A8A`):** Used for active container states, secondary button borders, and selected multi-row states in manifest tables.
- **Strict Availability Status Colors (Operational Semaphore):**
  - **Confirmed Available:** Solid `#16A34A` text/icon on `#DCFCE7` container fill (1px `#BBF7D0` stroke).
  - **Available in 24–48h / Impending:** Solid `#D97706` text/icon on `#FEF3C7` container fill (1px `#FDE68A` stroke).
  - **Critical Delay / Unavailable:** Solid `#DC2626` text/icon on `#FEE2E2` container fill (1px `#FECACA` stroke).
  - **Unverified / Missing Data:** Solid `#475569` text/icon on `#F1F5F9` container fill (1px `#E2E8F0` stroke).

Color must never be the sole conveyor of status; all badges and markers pair these hex values with mandatory Lucide iconography and explicit bilingual or technical operational labels.

## Typography

Typography leverages **Inter** for all interface levels to maximize optical legibility across varying pixel densities and lighting conditions. For alphanumeric tracking keys, vehicle plates (Ecuador/Peru formats), bill of lading codes, and GPS telemetry, **JetBrains Mono** is specified via the `data-mono` token to guarantee tabular alignment and eliminate ambiguity between characters (e.g., `0` vs `O`, `1` vs `I`).

- Use `title-md` and `title-sm` for card headings and modal subheaders.
- Apply `body-md` as the default for all table cell records and logistical details.
- Reserve `label-sm` in uppercase with wide tracking for table column titles, card section tags, and document verification timestamps.

## Layout & Spacing

The layout architecture employs a responsive 12-column fluid grid system on desktop and tablet, collapsing to a single or 2-column stacked flow on mobile screens.

- **Desktop (1024px+):** 12-column grid, `gutter-desktop` (24px), `margin-desktop` (32px). Maximizes dense monitoring dashboards, side-by-side shipment manifests, and GPS dispatch maps.
- **Tablet (768px - 1023px):** 8-column grid, 16px gutter, 20px outer margin. Side navigation contracts to an icon-only dock to preserve main canvas density.
- **Mobile (< 768px):** 4-column flow, 12px gutter, 16px outer margin. Layout reflows multi-column data tables into vertical status cards with prominent touch targets.

All interior component spacing follows strict 4px/8px incremental units to maintain predictable vertical rhythm across heavy telemetry screens.

## Elevation & Depth

Visual hierarchy uses a disciplined combination of **low-contrast outlines** and **subtle ambient shadows** to keep operational screens grounded and clear:

- **Surface Base (Level 0):** Pure `#F8FAFC` canvas. Flat, no shadow.
- **Card and Container Tier (Level 1):** `#FFFFFF` fill with a crisp 1px solid border in `#E2E8F0` and an ultra-subtle ambient shadow: `box-shadow: 0 1px 3px 0 rgba(15, 23, 42, 0.05)`.
- **Raised Dropdowns / Popovers (Level 2):** Elevated interactive pickers, autocomplete lists, and filter flyouts use `#FFFFFF`, a 1px `#CBD5E1` border, and `box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.08)`.
- **Modals & Critical Sheets (Level 3):** Centered modal overlays and mobile bottom inspection sheets utilize backdrop scrim `rgba(11, 25, 44, 0.5)` combined with `box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.15)`.

Glassmorphism and blurred frosted surfaces are intentionally excluded to prevent rendering latency on field devices and to maintain high readability in direct sunlight.

## Shapes

The shape system is balanced at **Level 2 (Rounded)**:
- Standard inputs, buttons, segmented controls, and badges use **0.5rem (8px)** corner radii.
- Operational cards, metric panels, and list groups implement **1rem (16px)** (`rounded-lg`).
- Modal dialogs, bottom sheets, and major status containers utilize **1.5rem (24px)** (`rounded-xl`).
- Micro status indicators and pill chips utilize full rounding (`9999px`) to visually differentiate metadata tags from interactive square buttons.

## Components

### 1. Buttons & Touch Action Controls
- **Field Target Rule:** All mobile interactive items must meet a minimum height of **44px** (ideally 48px for driver field interactions).
- **Primary Button:** `#2563EB` solid background, `#FFFFFF` text, `title-sm` or `label-lg`, 0.5rem radius, padding `0.75rem 1.25rem`. Active state shifts to `#1D4ED8`.
- **Secondary Button:** `#FFFFFF` background, 1px solid `#CBD5E1`, `#0B192C` text. Hover shifts to `#F8FAFC`.
- **Destructive Button:** `#DC2626` background, `#FFFFFF` text. Used exclusively for voyage cancellations, cargo rejection, and emergency alerts.

### 2. Form Inputs & Selectors
- **Input Fields:** Minimum height of 46px. Pure `#FFFFFF` background, 1px solid `#CBD5E1`, `0.5rem` radius, padding `0.625rem 0.875rem`, font `body-md`. Focus rings use a 2px outer outline in `#2563EB` with no offset.
- **Labels:** Positioned strictly above the field using `label-md` in `#334155` (`slate-700`), accompanied by mandatory indicator asterisks for required customs documents.
- **Validation Messages:** Positioned 4px below the input with a dedicated warning or error icon.

### 3. Semaphore Status Badges
- Strict layout: `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold`.
- **Confirmed Available:** Background `#DCFCE7`, text `#15803D`, border `#BBF7D0`, icon: `CheckCircle2` (14px). Text: "DISPONIBLE".
- **Available 24–48h:** Background `#FEF3C7`, text `#B45309`, border `#FDE68A`, icon: `Clock` (14px). Text: "DISP. 24-48H".
- **Unavailable / Delayed:** Background `#FEE2E2`, text `#B91C1C`, border `#FECACA`, icon: `AlertTriangle` (14px). Text: "NO DISPONIBLE".
- **Unverified Data:** Background `#F1F5F9`, text `#475569`, border `#E2E8F0`, icon: `HelpCircle` (14px). Text: "SIN DATOS".

### 4. Logistics Manifest Cards & Data Tables
- **Cards (Mobile / Field):** Container background `#FFFFFF`, border 1px `#E2E8F0`, radius `rounded-lg`, interior padding `1rem`. Top row displays vehicle plate in `data-mono` font alongside the Semaphore Status Badge. Middle row contains origin-destination path (`Quito [EC] -> Huaquillas -> Lima [PE]`) with visual direction arrows. Bottom row features rapid driver call and document review buttons.
- **Data Tables (Desktop Dashboard):** Alternating rows avoided; clean separation achieved via 1px `#F1F5F9` bottom borders. Header background `#F8FAFC`, header typography `label-sm` uppercase `#64748B`. Hover state applies `#F8FAFC` transition.

### 5. Checkboxes, Radio Buttons, and Toggles
- Sized at a minimum of `20x20px` with an extended `44x44px` invisible tap target for glove or thumb operation.
- Checked state uses `#2563EB` fill with a sharp white checkmark.

### 6. Modal Panels & Drawers
- Desktop modals feature fixed max-widths (`560px` for standard inspection, `840px` for customs declaration reviews), padded with `1.5rem`, corner radius `rounded-xl`.
- Mobile screens translate modals into bottom-anchored sheets with a visible 36px drag handle at the top.