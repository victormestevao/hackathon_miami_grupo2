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

## GitHub Pages deployment

This repo includes a GitHub Actions workflow that deploys the app to GitHub Pages.

To enable it:

1. Push this repo to GitHub.
2. In GitHub, open `Settings -> Pages`.
3. Set the source to `GitHub Actions`.
4. Push to `main` again or run the workflow manually.

Because `vite.config.ts` uses `base: './'`, the app works cleanly on project pages without extra path rewrites.

## Recommended usage limits

The optimized model runs in the browser, not on a server. For a smooth GitHub Pages demo, keep the default scale roughly around:

- 6 suppliers
- 8 recipients
- 6 materials

That is plenty for presentations and small team demos, while keeping solve times comfortable on normal laptops.

## Next improvements if you want them

- Export generated scenario data and allocation results as CSV
- Add a request table with per-request fulfillment details
- Add a toggle for “CO2-heavy” vs “urgency-heavy” optimization weights
- Reduce bundle size by swapping to a slimmer custom Plotly build
