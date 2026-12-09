---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

## Scope

Whole Rutia web app (Operate mode): Panel, Planificador IA, Rutas + Navegación, Pedidos, Productos, Calidad de datos. Primary user: traffic planner; secondary: class tribunal on a projector.

## Direction contract

THESIS: The app is the map's own overlay layer: every view is a floating panel over the same terrain, and the violet route line is the one thread that ties plan, map and data. Refuses ruled instrument strips, grids and straight-edged boxes (user steer, 2 Dec 2026).

OWN-WORLD: Mapbox Standard land ground (#f2f0eb), white floating panels with soft offset shadows and 18 px radii, sea blue for links and focus, park green for done, route violet #4a2a86 as the only strong colour; capsule traces with stop dots; faint elevation contours behind page titles; Figtree throughout.

STORY: The planner reads the plan, what is on the road now and the deliveries nearest the freshness threshold, then opens a route, order or what-if.

FIRST VIEWPORT: Floating white top bar (route-mark logo, pill tabs, plan clock); title over contours; recorder panel of capsule routes with the red "ahora" line; "Abrir rutas" pill at the title's right.

FORM: user-pinned cartographic overlay (replaces recorder world, seed b2530e53).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Signature interaction

Hover or focus a route capsule: it lifts with a shadow, the others fade, and the readout prints departure, arrival and minimum freshness.
