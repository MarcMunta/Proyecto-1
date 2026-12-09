---
name: Rutia
description: Cold-chain delivery planner for IA Delivery SL (Mataró). A floating-panel layer over the same map terrain.
colors:
  land: "#f2f0eb"
  land-soft: "#f7f6f2"
  land-deep: "#e8e4db"
  surface: "#ffffff"
  line: "#ebe7df"
  line-strong: "#d6d0c4"
  ink: "#1f2430"
  ink-2: "#5a6170"
  route: "#4a2a86"
  route-hover: "#5d39a3"
  route-soft: "#c3b4e2"
  route-wash: "#f1edf9"
  water-ink: "#1c5a90"
  water-wash: "#e9f4fc"
  park: "#d4e8c7"
  park-wash: "#ecf5e6"
  park-ink: "#2a673b"
  amber-wash: "#fcf1de"
  amber-ink: "#8f5200"
  alert: "#c4203a"
  alert-wash: "#fcecef"
typography:
  display:
    fontFamily: "Figtree Variable, Figtree, system-ui, sans-serif"
    fontSize: "clamp(2rem, 1.55rem + 1.6vw, 2.9rem)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Figtree Variable, Figtree, system-ui, sans-serif"
    fontSize: "1.12rem"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Figtree Variable, Figtree, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree Variable, Figtree, system-ui, sans-serif"
    fontSize: "0.76rem"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  lg: "18px"
  md: "12px"
  pill: "999px"
spacing:
  page-gutter: "clamp(14px, 3vw, 36px)"
components:
  button-primary:
    backgroundColor: "{colors.route}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "8px 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.route-hover}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 20px"
    height: "44px"
  button-quiet-hover:
    backgroundColor: "{colors.land-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  chassis-tab-current:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.route}"
    rounded: "{rounded.pill}"
    height: "38px"
  panel-glass:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
  trace-route:
    backgroundColor: "{colors.route}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
  trace-scheduled:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.route}"
    rounded: "{rounded.pill}"
  trace-done:
    backgroundColor: "{colors.park}"
    textColor: "{colors.park-ink}"
    rounded: "{rounded.pill}"
  rest-span:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.pill}"
  now-line:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
---

# Design System: Rutia

## Overview

**Creative North Star: "The Map Layer"**

Rutia is a map with panels on it. Every view sits on the same land-coloured terrain (`land`, the tone of the Mapbox Standard ground) and every surface is a white panel that floats above it: the top bar (the "chassis"), the plan recorder, the route inspector, the what-if form, the dialogs. The map pages are full-bleed; the content pages put a faint contour-line drawing behind the page title. The violet route is the one thread that ties plan, map and data together.

The character is calm and cartographic, not dashboard-like. Density is moderate on content pages and deliberately light on map pages, where the map carries the detail and the panels only annotate it. Depth comes from soft, diffuse shadows and a light frosted blur on overlay panels, never from borders or hard offsets.

Key Characteristics:
- Floating white panels (18 px radius) over a land-coloured ground.
- Violet route ink as the only strong solid colour; everything else is a tint.
- Pill controls and capsule traces; rounded rectangles for panels.
- Map pages are full-bleed; overlays offset from the chassis via `--map-top`.
- Figtree throughout, tabular figures on by default.

## Colors

A cartographic palette: land, sea, park and route. Solid fills are rare; most state colour arrives as a pale wash with a darker ink for text.

### Primary
- **Route Violet** (#4a2a86): The route itself, primary CTAs ("Navegar", "Calcular escenario", "Iniciar simulación"), the active tab text, delivery markers, the trace of a route in progress, and the progress fill of the freshness meter. Hover is `route-hover` (#5d39a3). Its tint `route-wash` (#f1edf9) marks the current item in lists and the "En ruta" status.
- **Route Soft** (#c3b4e2): Ring around the selected stop in a list. Used only there.

### Secondary
- **Sea Ink** (#1c5a90): Links, keyboard focus rings and the active-field border. Its tint `water-wash` (#e9f4fc) is the background of the current-time chip in the top bar and of "Programada" statuses.

### Tertiary
- **Park Green** (#2a673b on #d4e8c7, wash #ecf5e6): Done and compliant states: "Completada" traces, passing compliance checks, stop-badge for the final stop, and the delivered stop state on the map.
- **Rest Amber** (#8f5200 on #fcf1de): Rests, breaks and pauses (weekly rest at home, driver pauses, manufacturing "En fabricación"). Never used for the route itself.

### Neutral
- **Land** (#f2f0eb): The page ground. Also the fill of the chart background stripes.
- **Land Soft** (#f7f6f2) and **Land Deep** (#e8e4db): Table headers, hover rows, progress tracks, secondary keys.
- **Surface** (#ffffff): Every panel, dialog and input.
- **Line** (#ebe7df) and **Line Strong** (#d6d0c4): Dividers and control borders.
- **Ink** (#1f2430): Body and headings.
- **Ink 2** (#5a6170): Secondary text, labels, metadata.

### Alarm
- **Alarm Red** (#c4203a, wash #fcecef): Reserved for the "Ahora" now-line and the two-thirds freshness threshold. The build also uses it for failed loads, non-compliant rules, route alerts and scenario regressions (see Do's and Don'ts).

### Named Rules
**The Single Strong Colour Rule.** Violet is the only saturated solid on chrome and on the map route. Sea, park and amber appear as washes with their dark inks, never as solid CTAs.

**The Red Is Time Rule.** Red marks where the plan is now and where the freshness line sits. Do not introduce red for decoration or emphasis.

## Typography

**Display Font:** Figtree Variable (fallback Figtree, system-ui, sans-serif). Loaded from `@fontsource-variable/figtree`.
**Body Font:** Figtree Variable, same stack.
**Label/Mono Font:** None. Codes such as `R-14`, `CAM-08`, `P-0048` use Figtree with `font-variant-numeric: tabular-nums` and weight 650.

**Character:** One humanist sans at heavy and regular weights carries the whole product. Hierarchy comes from weight contrast (800 for titles, 650–750 for labels and names, 400 for prose) rather than from a second family.

### Hierarchy
- **Display** (800, `clamp(2rem, 1.55rem + 1.6vw, 2.9rem)`, line-height 1.02, letter-spacing -0.03em): Page titles, one per page, balanced to two lines at most.
- **Headline** (750, 1.12rem, line-height 1.25, -0.01em): Panel headings ("Cómo decide el modelo", "Cuadrante de conductores"). Map inspector title 1.35rem / 800 on the route header.
- **Title** (650–750, 0.9–1rem): Stop names, route names in pickers, dialog section headings (1rem / 750).
- **Body** (400, 15px, line-height 1.5): Base size. Prose in panels is 0.93–0.95rem, capped at 72ch with `text-wrap: pretty`.
- **Label** (600–650, 0.76–0.84rem, line-height 1.25): Field labels, figure captions, metadata under names, axis days (0.78rem / 650), legend entries (0.84rem).

Figures in money, km and time use the same 650–750 weight as their label, not a separate numeric face.

### Named Rules
**The Figure Is Bold Rule.** Numbers that carry a decision (cost, km, freshness, hours) are set at 650–800 weight; the words around them stay at 400–600.

## Layout

- **Content pages:** max-inline-size 1440 px, gutter `clamp(14px, 3vw, 36px)`, top padding 34 px, bottom 80 px. Panels are full width of the content box.
- **Two-column plan page:** `planner-grid` is 1.1fr / 1fr with a 36 px column gap, collapsing to one column at 940 px.
- **Ledger (Plan page):** three columns with 20 px gap; two columns at 1190 px; one at 940 px.
- **Sheet rhythm:** sheet padding 6 px 24 px 24 px, stacked with 20 px margin; list rows 9–10 px padding; facts grid 180 px minimum column with 14 / 24 px gaps.
- **Map pages:** `.page--map` removes the gutter and the contours. The shell is 100dvh and `overflow: hidden`. The chassis publishes `--chassis-space` (84 px desktop, 132 px at ≤940 px); every overlay starts at `--map-top` = chassis-space + 16 px margin (10 px at ≤899 px). Footer overlays sit at `--map-footer-space` (26 px; 20 px ≤899; 34 px ≤740).
- **Chassis:** sticky on content pages, absolute over the map. Width calc(100% - 2 × gutter), max 1400 px, top 10 px. Below 940 px the tab row drops to a second line and scrolls horizontally behind a fade mask.
- **Breakpoints observed:** 1190, 940, 899 (map overlays), 740, 600, 365 px, and `max-height: 620px` for the driving view.
- **Responsive principle:** tables scroll inside their own region (`table-region`) rather than reflowing; the recorder keeps a fixed-scale timeline with horizontal scroll and a sticky channel label.

## Elevation & Depth

Depth is soft and ambient. Three shadow levels, all diffuse with a negative spread, plus a 1 px hairline border on overlay panels. Overlay glass (`map-glass`, `map-tools`, route picker) adds `backdrop-filter: blur(12px) saturate(1.2–1.25)`, which keeps text legible over map detail; that blur is functional and is part of the world.

### Shadow Vocabulary
- **Resting panel** (`box-shadow: 0 1px 2px rgb(31 36 48 / .05), 0 6px 16px -8px rgb(31 36 48 / .14)`): Sheets, recorder, ledger columns.
- **Floating chassis and map glass** (`box-shadow: 0 2px 6px rgb(31 36 48 / .06), 0 16px 34px -14px rgb(31 36 48 / .26)`): Top bar, map panels, map tools.
- **Dialog and route picker** (`box-shadow: 0 8px 18px rgb(31 36 48 / .08), 0 30px 64px -22px rgb(31 36 48 / .38)`): Detail dialog, route picker popover.
- **Route marker hover** (`0 6px 14px -4px rgb(74 42 134 / .55)`): Violet-tinted lift on an active trace.

### Named Rules
**The Soft Lift Rule.** Shadows are diffuse, have negative spread, and never offset hard. The only coloured shadows are violet (route) and green (done maneuver) at low alpha.

**The Glass Is Functional Rule.** Overlay panels over the map use a light blur and 93 % white. Do not swap them for opaque boxes on map pages; the map must stay visible around them.

## Shapes

- **Panels:** 18 px radius (`radius-lg`) for sheets, recorder, chassis, map glass and route picker. Dialogs and the drive dock use 22 px; the map zoom tools 16 px; the maneuver symbol 20 px. Mobile reduces some of these (dialog 18 px, dock 18 px, symbol 15 px).
- **Controls:** full pills (999 px) for buttons, tabs, statuses, search, selects, pager buttons (circle), chips and traces. Text inputs use 12 px (`radius-md`) rectangles.
- **Icon wells:** route picker icon and next-turn symbols use 10–12 px squares; stop badges are circles (delivery, fuel, rest, break) or 9 px squares (base).
- **Traces:** route, scheduled and done traces are capsules (pill ends) with a 1.5 px border; delivery ticks are 4 px dots on the trace.
- **Borders:** 1 px hairlines (`line`, `line-strong`); overlay panels use 6 % ink borders rather than the line tokens.

## Components

Each component has a character line first, then its states.

### Buttons
- **Shape:** pill, min-height 44 px, padding 8 px 20 px, 15 px / 650.
- **Primary (`button--ink`):** Route Violet fill, white text, soft violet shadow (`0 2px 6px -1px rgb(74 42 134 / .45)`). Used once per view as the forward action.
- **Quiet (`button--quiet`):** Surface fill, Line Strong border; hover to Land Soft with Ink 2 border.
- **Hover / Focus:** Primary deepens to `route-hover` and grows its shadow; both move 1 px down on press. Focus is a 2 px Sea Ink outline with 2 px offset.
- **Disabled:** 55 % opacity, no shadow.

### Chassis (top bar)
- **Style:** white at 92 % opacity, 18 px radius, 1 px 5 % ink border, `shadow-2`, blur 12 px. Brand mark (34 px violet tile with a white route stroke and a sea-blue pin) and name "Rutia" at 1.28rem / 800; owner line in Ink 2 hidden below 1280 px.
- **Tabs:** pill row on Land ground; current tab is white with Route Violet text and a faint 12 % shadow, drawn by one sliding pill (`.channel-pill`, measured from the current tab) that travels to the new tab in 420 ms on the house ease. Hover tints to 70 % white. Below 1100 px the tabs drop to a second full-width row that scrolls sideways with faded edges; map overlays follow because `--chassis-space` is measured from the bar.
- **Clock:** "Hora del plan" chip on Water Wash with Sea Ink label and Ink time.
- **Language picker:** a compact select (`.select--chassis`, 38 px, Land ground, no border until hover) left of the clock, showing the language code (ES · EN · CA) and listing each language in its own name and `lang`.

### Traces and the Recorder
- **Concept:** a timeline of capsule traces: one channel per truck or driver, time running left to right, a red "Ahora" line.
- **Route in progress:** solid violet capsule, white label.
- **Scheduled:** white capsule with a violet outline and violet label.
- **Completed:** green capsule (`park` fill, `park-ink` label, `#a9cf94` border).
- **Rest:** amber capsule (`amber-wash` fill, `#f0d7a8` inset ring) labelled "En casa · duration" for weekly rest at home.
- **Delivery ticks:** 4 px dots at each delivery, in currentColor at 75 % opacity.
- **Hover / focus:** the hovered capsule lifts 1 px with a violet shadow and the others fade to 25 %. The readout beneath prints departure, arrival and minimum freshness. This is the signature interaction.
- **Now-line:** 2 px Alarm Red bar with a red pill "Ahora · hh:mm" at the bottom.

### Status
- Pill with a 7 px dot. Tones: violet (En ruta / En reparto), blue (Programada), green (Completada / Entregado / Expedido), amber (En fabricación), neutral (default), red (alarm).

### Freshness meter
- 8 px track in Land Deep, violet fill to the freshness value, 3 px Alarm Red tick at the two-thirds mark (`UMBRAL` = 2/3). Below the mark the fill turns red and the value text turns red.

### Map markers and tools
- **Delivery marker:** 30 px circle, violet, 2.5 px white border, 800 numerals. Base is a 10 px-radius ink square. Break/fuel/rest are tinted circles (amber, sea, land-deep) so they do not compete with the route.
- **Selected marker:** white with violet ring and a label pill below it.
- **Zoom tools:** 40 px square buttons in a 16 px-radius glass panel; the active perspective button uses `route-wash`.
- **Vehicle:** white-bordered violet dot with a 5 px violet halo, or the truck glyph in perspective views.

### Inputs / Fields
- **Style:** Surface fill, Line Strong border, 12 px radius, 44 px height, field unit cell on Land Soft.
- **Focus:** Sea Ink border with a 3 px 18 % Sea Ink ring.
- **Invalid:** Alarm Red border (`:has(input:invalid)`).
- **Search and select controls:** pill shape, 46 px height, same focus ring.
- **Select (custom, `ui.tsx · Select`):** WAI-ARIA select-only combobox. Trigger is the 46 px pill (40 px `select--inline` variant) with a leading icon, optional Ink 2 prefix ("Orden:"), ellipsised value and a chevron that turns 180° and goes violet while open (open trigger: Route border + 3 px 14 % Route ring). The list is a top-layer popover: Surface, 18 px radius, `shadow-3`, 6 px padding, 40 px options on 12 px radius; active option Land Soft, selected option Route text 700 with a check, selected + active on Route Wash. Opens below, flips above when there is no room, max 420 px tall. Keyboard: arrows, Home/End, PageUp/PageDown, typeahead ignoring accents, Enter/Space/Tab to choose, Escape to close.
- **Number field (scenario):** − and + buttons (38 px, Ink 2, Route Wash hover, out of the tab order because arrow keys already step) around a centred tabular value with its unit; native spinners hidden; range hint "De 1 a 40" below in Ink 2 0.78rem. A changed field gets a 7 px violet dot after its label and a Route-tinted border.
- **Switch:** native checkbox with `role="switch"` over a 40 × 24 px track (Ink 2 at 66 % off, Route on) and an 18 px white knob that slides 16 px; focus ring on the track.

### Tables
- Header row Land Soft with Ink 2 text at 0.8rem / 650; rows separated by Line; hover to Land Soft; numeric columns right-aligned with tabular figures. Tables sit inside a 12 px-radius Line-bordered region that scrolls horizontally.

### Dialogs
- Native `<dialog>`, 22 px radius, max 880 px, sticky 95 % white heading with a Line rule below, backdrop of Ink at 38 % with 3 px blur. Enters rising 14 px with a 0.985 scale in 300 ms while the backdrop fades in; leaves in 140 ms keeping its last content.

### Navigation (driving view)
- **Route header:** glass panel with a back circle, a route picker (48 px trigger, violet icon well, popover list with the current route in route-wash) and a "Navegar" CTA.
- **Maneuver card:** 72 px violet symbol (green for the final stop), 2.2rem distance numeral, next-turn copy and a road reference chip in Sea Ink.
- **Dock:** pill-like glass card at the bottom with progress bar, three metrics, play button and a 3-way simulation rate control in Land.

### Charts (Evaluación del modelo)
- **Character:** hand-drawn SVG at the real pixel width of its panel (ResizeObserver), so text never scales. Charts read like the map: Route Violet is Rutia, Ink 2 at 66 % is every other method, land-deep is uncertainty.
- **Text:** SVG text is Figtree 12–12.5px / 600 for axes and notes, 13.5px / 700 for row labels, values in Ink at 750. Text always wears text tokens; a mark beside it carries the series colour. Labels over marks get a 5 px Surface halo (`paint-order: stroke`).
- **Marks:** 2 px lines, dots ≥ 8 px with a 1.5–2 px Surface ring, bars with a 4 px rounded data end and a square base. Confidence intervals are capsules (land-deep, or 16 % violet for Rutia); means are 3 px Ink ticks. Legend keys are miniature marks with 2–3 px rounding.
- **Grid:** hairline Line rules, Line Strong baseline; no frames.
- **Three-series exception:** the stress test needs three hues at once and uses the validated set violet `#5d39a3`, teal `#00a3a3`, orange `#f47230`, each with a direct end label, a legend and a table.
- **Red:** only the 2/3 freshness threshold line in the histogram.
- **Interaction:** every chart has a hover/touch tooltip (white 96 % card, `shadow-2`, 12 px radius) and a "Ver los datos en una tabla" disclosure. Hover dims other rows to 35 %.
- **Narrow:** below ~560 px row labels move above the plot, end labels drop and tick steps widen so ticks never collide.

### Motion
- **Ease:** `--ease: cubic-bezier(.16,1,.3,1)`; `--quick` 180 ms for hover and colour changes. Exits are always faster than entrances (110–140 ms against 220–300 ms).
- **Section change:** View Transition — the chassis stays still, the page fades out in 120 ms and rises 8 px into place in 280 ms. Same-section changes (opening a record) are instant. Navigation never waits for the animation (skipped after 300 ms or when the tab is hidden).
- **Popovers and disclosures:** select lists scale from 0.97 and move 6 px from their trigger side; `<details>` animate their height where `interpolate-size` is supported.
- **Reduced motion:** a global rule zeroes durations and removes view-transition animations; state changes stay legible through opacity and colour only.

### Signature: Map Layer
Panels are the layer, the map is the terrain. Panels never reach the map edge; they sit 16 px from it and below the chassis.

## Do's and Don'ts

### Do:
- **Do** start every map-page overlay at `top: var(--map-top)` and offset footers by `--map-footer-space`, so the chassis space is respected.
- **Do** use Route Violet for the active route, primary action and delivery markers; use washes of sea, park and amber for states.
- **Do** keep amber for rests, breaks, pauses and manufacturing, so a rest never reads as a delivery.
- **Do** use the 2/3 freshness threshold as the only freshness line; mark it with the red tick.
- **Do** keep panels white, 18 px radius, with the soft shadow levels above.
- **Do** put numeric decisions in 650–800 weight.

### Don't:
- **Don't** use hard offset shadows, neobrutalist borders or flat solid blocks on panels. The world is soft lift.
- **Don't** use Alarm Red for decoration, branding or emphasis that is not the now-line or the freshness threshold.
- **Don't** make the route a colour other than violet, or put a second strong colour next to it.
- **Don't** replace the translucent glass on map pages with opaque boxes; the blur is part of the world.
- **Don't** introduce a second typeface or a system display face.

### Not canonized (defects or one-offs the build carries):
- Alarm Red is also used for failed loads, non-compliant rules, route alerts and scenario regressions. The build does this; it is recorded here as the current behaviour and is not a rule for new surfaces. The intended rule remains: red = now-line and two-thirds line.
- Lucide line icons on buttons, metric tiles, trigger wells and stop badges are the build's icon set; they are not canonized as an icon system.
- Hard-coded hex values outside tokens (`#e4edf2` map canvas, `#cfe6f6` Leaflet ground, `#a9cf94` completed border, `#f0d7a8` rest inset, `#cfc8b9` locator stroke) are recorded in the sidecar only, not in the frontmatter.
- No kickers or eyebrows exist in the build. None are canonized.
