# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary user: the traffic planner (jefe de tráfico / operaciones) of IA Delivery SL in Mataró. Each day they review incoming orders, check what production must start, decide which refrigerated truck carries what, follow trucks on the road and watch the freshness of perishable goods at delivery. They work on a desktop or laptop, and sometimes check a route from a phone.

Secondary audience: the class teacher and evaluation panel, who see the product demonstrated live (projector) and want to understand the data cleaning, the coordinate correction and the AI planning model.

## Product Purpose

Rutia plans and follows the cold-chain delivery of IA Delivery SL: perishable food manufactured in Mataró and delivered by refrigerated truck to customers across peninsular Spain. It turns the BDIADelivery database (clients, destinations, products, orders, order lines) into a production schedule, an optimised route plan and a live view of each route. Success means every order arrives inside its freshness window at the lowest cost, with fewer kilometres and less CO₂ than shipping each order on its own.

## Positioning

The plan is computed from the real company database with real road distances (OSRM on OpenStreetMap), EU driving-time rules (Regulation 561/2006) and a freshness rule tied to each product's shelf life. Every figure on screen (routes, ETAs, costs, savings, freshness) is traceable to that data and that model, including the destinations whose coordinates were wrong and had to be corrected.

## Operating Context

- Daily planning ritual: check today's departures and deliveries, the next scheduled routes and the deliveries with the lowest freshness.
- Route follow-up on a map (Mapbox when a public token exists, Leaflet + OpenStreetMap otherwise), plus a simulated turn-by-turn drive to any delivery.
- What-if planning: change fleet size, truck capacity or the minimum freshness and compare against the current plan.
- Data quality review: corrected coordinates, invalid tax IDs, emptied postcodes and other cleaning results from the bronze → silver → gold pipeline.
- Live demonstration in class on a projector.

## Capabilities and Constraints

- Frontend: React 19 + TypeScript + Vite (existing). Backend: Python FastAPI + DuckDB over Parquet (backend/).
- Data: 133 orders, 819,617 units, 16,515 order lines, 10,000 products, 1,500 destinations in 47 provinces, 500 clients. All orders share the same timestamp (25 Nov 2026). Addresses and city names in the database are fictitious ("Calle 1", "Ciudad 1"); the real municipality comes from the corrected coordinates.
- No vehicle, warehouse or cost data in the database: fleet size, truck capacity, costs and the Mataró base location are documented assumptions exposed in the API.
- Scenario clock: the plan's first departure day at 12:00 (11 Dec 2026), used for all statuses.
- Languages: Spanish (es-ES, default), English (en-GB) and Catalan (ca-ES), chosen in the top bar and remembered in the browser. The API translates its prose by Accept-Language; database names and status keys stay in Spanish.

## Brand Commitments

- Brand name: **Rutia** (route + IA). Legal entity in the assignment remains **IA Delivery SL**, based in Mataró.
- The previous identity ("IA Delivery · Centro logístico", dark green sidebar, lime accent) is retired.

## Evidence on Hand

- Database and cleaning documentation: `bbdd/` (MySQL dump, bronze, silver, gold, `EXPLICACION.md`, `gold/LEEME.md`).
- Model results: 46 routes, 68,149 km, 67,623 €, savings of 59.4 % in cost against one trip per order (backend `/api/modelo`); best of six methods in 29 of 30 evaluation instances (`/api/evaluacion`).
- 16 destinations corrected (4 with orders), listed in `bbdd/gold/coordenadas_corregidas.csv`.
- No customer testimonials, real brand assets, logos or photography exist; do not fabricate them.

## Product Principles

1. Every number traces back to the database or to a stated assumption.
2. Freshness is the first-class constraint: show it wherever a delivery appears.
3. Operational clarity over decoration: the planner must find today's work in seconds.
4. Explain the model honestly, including what it cannot satisfy.
5. Works offline from cached data; degrades gracefully without Mapbox or OSRM.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard operation, visible focus, sufficient contrast on a projector, reduced-motion support, screen-reader labels in the active language.
