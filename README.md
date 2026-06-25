# Brazil Material Allocation Sandbox

Static React app for a synthetic logistics allocation problem in Brazil.

The app runs entirely in the browser and is designed for free GitHub Pages hosting. Users can:

- generate a scarce synthetic dataset
- compare a greedy urgency-first baseline with an urgency-plus-CO2 optimization model
- view fulfillment, urgency burden, and emissions metrics
- inspect shipment flows on a Brazil map

## What is implemented

- Rule-based synthetic data for `materials`, `suppliers`, `recipients`, `inventory`, `demands`, `compatibility`, and `routes`
- Deliberate scarcity by generating demand from stock at `1.4x` to `1.8x` by material
- Gaussian-like urgency scores clipped to `1..10`
- Greedy baseline with stock and route-compatibility constraints
- Browser-side MILP-style solver using `javascript-lp-solver`
- Shared evaluation logic for fulfillment, urgency burden, transport CO2, inherent CO2, and total CO2
- Plotly charts and a map-style allocation visualization

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run lint
npm run build
```

The static output is written to `dist/`.

## GitHub Pages recommended usage limits

The optimized model runs in the browser, not on a server. For a smooth GitHub Pages demo, keep the default scale roughly around:

- 6 suppliers
- 8 recipients
- 6 materials
