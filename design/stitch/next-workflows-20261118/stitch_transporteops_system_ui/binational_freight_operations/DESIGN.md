---
name: Binational Freight Operations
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
  tertiary-container: '#00210a'
  on-tertiary-container: '#339650'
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
  tertiary-fixed: '#95f8a7'
  tertiary-fixed-dim: '#79db8d'
  on-tertiary-fixed: '#00210a'
  on-tertiary-fixed-variant: '#005323'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-sm:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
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
  code-lg:
    fontFamily: JetBrains Mono
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  code-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  code-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.5rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style
The design system establishes a high-precision, utilitarian aesthetic tailored for cross-border freight logistics, customs workflows, and fleet telemetry across Colombia and Peru. Designed for high-volume terminal operators, fleet controllers, and dispatch managers, the UI communicates structural stability, operational clarity, and immediate state awareness.

The design movement synthesizes modern corporate utility with high-contrast data visualization:
- **Structural Integrity:** Grounded by a commanding deep navy infrastructure layer representing security and institutional reliability.
- **Action Precision:** High-chroma operational blue focal points eliminate cognitive friction during urgent logistics interventions.
- **Operational Ergonomics:** Generous contrast ratios, scan-optimized information architecture, and rigorous metadata formatting designed for high-stress dispatch desks handling cross-border customs regulations.

## Colors
The color architecture relies on high-order role segregation to maintain visual clarity across data-dense operations:

### Core Roles
- **Primary Navy (`#0B192C`):** Structural spine. Applied to shell navigation, sidebar navigation, persistent topbars, primary data-grid column headers, and high-impact structural anchors.
- **Action Blue (`#2563EB`):** Interactive driver. Applied to primary calls-to-action, active segment controls, table row hover highlights, links, and keyboard focus states.
- **Canvas Base (`#F8FAFC`):** Soft, low-strain slate canvas applied behind main views.
- **Surface Pure (`#FFFFFF`):** High-clarity elevated cards, slide-over panels, and data tables.
- **Border & Line (`#E2E8F0`):** Hairline structure dividers, subtle data-grid gridlines, and card perimeters.
- **Secondary Slate (`#64748B`):** Supporting metadata, unit indicators (e.g., `USD`, `kg`), secondary labels, and dormant UI states.

### Status Palette (Semáforo de Tráfico)
All statuses require explicit pairing of color with text or iconography to eliminate ambiguity:
- **Disponible / Activa (`#15803D`):** Light tint background (`#DCFCE7`), solid stroke (`#86EFAC`).
- **Próximo / En Alerta (`#B45309`):** Light tint background (`#FEF3C7`), solid stroke (`#FCD34D`).
- **No Disponible / Retraso / Error (`#DC2626`):** Light tint background (`#FEE2E2`), solid stroke (`#FCA5A5`).
- **Inactivo / Sin Datos (`#64748B`):** Light tint background (`#F1F5F9`), solid stroke (`#CBD5E1`).

## Typography
The system enforces a bifurcated typographic strategy:

1. **Interface & Narrative (`Inter`):** Renders all contextual headers, labels, form instructions, and general enterprise reading surfaces. Employs tight letter-spacing on display tiers for authoritative density.
2. **Logistics & Financial Identifiers (`JetBrains Mono`):** Strictly mandated for all data artifacts requiring zero-character ambiguity:
   - License plates (placas vehiculares Colombia/Perú)
   - Route and manifest codes (e.g., `VJ-2026-0011`, `RTA-CO-PE-09`)
   - Bill of lading numbers, invoice identifiers, and customs paperwork (`DTAI`, `CPI`)
   - Numeric quantities, gross weights (kg/ton), timestamps, and financial figures in `USD`.

## Layout & Spacing
The layout system is built on a fluid 12-column grid anchored by a persistent 260px desktop control sidebar.

### Breakpoints & Adaptations
- **Desktop (1280px+):** Full 12-column operational canvas, persistent 260px primary navigation, fluid data tables, side-by-side split panels for manifest checks and GPS telemetry.
- **Tablet (768px - 1279px):** Collapsed icon-rail navigation (64px width), 8-column layout, horizontal scroll locks for complex enterprise tables with sticky identifier columns.
- **Mobile (< 768px):** Single-column stacked presentation, off-canvas navigation drawer, summary key-value cards replacing tabular layouts.

### Spacing Principles
- Compact structural increments (`space-xs` and `space-sm`) allow high density in data grids and form arrays without visual collision.
- Generous outer structural margins ensure isolation between global navigation and execution workspaces.

## Elevation & Depth
Elevation conveys operational focus and data hierarchy without visually heavy shadows:

- **Level 0 (Canvas):** Background `#F8FAFC`, flat.
- **Level 1 (Card & Grid Containers):** Surface `#FFFFFF`, border `1px solid #E2E8F0`, ambient shadow `0 1px 3px rgba(11, 25, 44, 0.05)`.
- **Level 2 (Hover States & Dropdowns):** Surface `#FFFFFF`, border `1px solid #CBD5E1`, elevated shadow `0 4px 6px -1px rgba(11, 25, 44, 0.08), 0 2px 4px -2px rgba(11, 25, 44, 0.04)`.
- **Level 3 (Modals & Slide-over Manifest Inspection Panels):** Surface `#FFFFFF`, shadow `0 20px 25px -5px rgba(11, 25, 44, 0.12), 0 8px 10px -6px rgba(11, 25, 44, 0.08)`.
- **Level Overlay (Backdrop):** `#0B192C` with `40%` opacity and `4px` backdrop blur for customs detail overlays.

## Shapes
A disciplined corner radius balances modern visual softness with enterprise information density:

- **Base Components (Inputs, Buttons, Badges):** `rounded-md` (0.5rem / 8px). Creates crisp, durable interaction affordances.
- **Structural Modules (Cards, Summary Panels, Data Grids):** `rounded-lg` (1rem / 16px). Softens large analytical sections.
- **Hero Containers & Slide-overs:** `rounded-xl` (1.5rem / 24px) for prominent modular surfaces.
- **Operational Status Chips:** Pill-styled (`9999px`) to visually differentiate status tokens from actionable standard inputs.

## Components

### Buttons
- **Primary:** Background `#2563EB`, text `#FFFFFF`, hover `#1D4ED8`, active `#1E40AF`, focus ring `2px solid #2563EB` offset `2px`. Font: `Inter` SemiBold (14px). Radius: `rounded-md`.
- **Secondary:** Surface `#FFFFFF`, border `1px solid #E2E8F0`, text `#0B192C`, hover background `#F8FAFC`, hover border `#CBD5E1`.
- **Destructive:** Background `#DC2626`, text `#FFFFFF`, hover `#B91C1C`.
- **Dense/Compact:** For table row inline actions, height reduced to 32px with `space-sm` horizontal padding.

### Chips & Badges
- **Status Badges:** Mandatory dual-attribute design (icon + label or leading 6px circular indicator + label).
  - *Activa/Disponible:* `#DCFCE7` background, `#15803D` text and icon.
  - *Alerta/Próximo:* `#FEF3C7` background, `#B45309` text and icon.
  - *Retraso/Peligro:* `#FEE2E2` background, `#DC2626` text and icon.
  - *Inactivo:* `#F1F5F9` background, `#64748B` text and icon.
- **Identifier Chips:** Monospace text (`JetBrains Mono`, 12px), background `#F1F5F9`, border `1px solid #E2E8F0`, text `#0B192C`. Used for transit plates, customs declarations, and dispatch IDs.

### Data Tables
- **Header:** Background `#0B192C`, text `#F8FAFC`, uppercase `label-caps`, padding `12px 16px`.
- **Rows:** Alternating subtle zebra striping optional; default `#FFFFFF` with hover state `#F8FAFC`. Border bottom `1px solid #E2E8F0`. Vertical cell padding `12px 16px`.
- **Financial/Numeric Alignment:** Monospaced figures right-aligned with column header tracking right. License and manifest tracking keys styled via `code-md`.

### Form Inputs
- **Text & Select:** Background `#FFFFFF`, border `1px solid #E2E8F0`, border-radius `rounded-md`, padding `10px 14px`. Text: `#0B192C`, placeholder: `#64748B`.
- **Focus:** Border color `#2563EB`, box-shadow `0 0 0 3px rgba(37, 99, 235, 0.15)`.
- **Currency & Unit Add-ons:** Fixed prefix container (`USD`, `kg`) styled with background `#F8FAFC`, border-right `1px solid #E2E8F0`, font `JetBrains Mono`.

### Cards & Metrics
- **Metric Cards:** Padding `space-lg`, border `1px solid #E2E8F0`, background `#FFFFFF`, radius `rounded-lg`.
- **Key-Value Layout:** Small uppercase category label (`label-caps`), large metric readout (`headline-lg` or `code-lg`), supporting change indicator paired with status color token.

### Logistics-Specific Components
- **Binational Route Progress Bar:** Multi-stop progress strip mapping checkpoints (e.g., *Bogotá -> Cali -> Ipiales (Frontera) -> Tumbes -> Lima*). Completed milestones `#15803D`, active customs transit `#2563EB` (pulsing indicator), pending legs `#E2E8F0`.
- **Border Customs Alert Banner:** Border-left `4px solid #B45309`, light background `#FEF3C7`, highlighting DIAN (Colombia) and SUNAT (Peru) clearance milestones.