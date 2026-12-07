# Donations Dashboard (Angular)

**Redesigned admin panel for a donation platform: live donations, filters, exports and per-project permissions, running on a simulated backend so it can be demoed without any server.**

Built for a nonprofit donation platform that processes Pix payments with webhooks. This is the new Angular front, replacing an older Next.js one.

> Published with the organization's authorization. Domains and customer names in mocks were replaced with `example.*` values.

## Highlights

- **Overview:** indicators with period comparison, trend, live donation feed, composition, where Pix payments stopped, top campaigns.
- **Donations:** saved views, search, grouped filters with chips, column presets, record drawer, mark as paid, inline editing, bulk delete, CSV export, "N new records" banner and card layout on mobile.
- **Access control:** login, session, per-project scope and permission-based menu.
- **Shell:** collapsible sidebar, project switcher, live indicator, light and dark themes, command palette (Ctrl+K) with donor search.
- **Simulated backend (MSW):** realistic data, live donations, latency, simulated errors and session expiry, controlled by an in-app *Simulator* panel.
- **Quality:** business rules in plain TypeScript with unit tests (Vitest) and end-to-end tests (Playwright).

## Stack

Angular 22 · Tailwind CSS 4 · Spartan UI · TanStack Table · ECharts · MSW · Vitest · Playwright · PWA (service worker) · Vercel.

## Run

Requires Node 22.22.3 or newer.

```bash
npm install
npm start          # http://localhost:4200, simulated backend
```

Demo login: `admin@demo.local` / `Demo@2026` (mock data only; other profiles: `operador@`, `analista@`, `notas@demo.local`).

| Script | What it does |
|---|---|
| `npm start` | Development with the simulated backend |
| `npm run start:real` | Development against a real API through a proxy |
| `npm run build` / `build:demo` | Production build / static demo build |
| `npm test` / `npm run e2e` | Unit tests / end-to-end tests |

## Documentation

UX, backend integration notes, mock behavior and architecture decisions (ADRs) are in [`docs/`](docs), written in Portuguese.

## Author

Igor Cardoso, [github.com/igorcardos0](https://github.com/igorcardos0)
