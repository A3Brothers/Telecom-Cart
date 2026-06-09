# Telecom Cart Experience API

Thin HTTP API for telecom cart operations with an in-memory Salesforce cart test double.

## Setup

```bash
npm install
```

## Run (dev)

```bash
npm run dev
```

Server listens on `http://localhost:3000` (or `PORT` env var).

## Build

```bash
npm run build
npm start
```

## Test

```bash
npm test
```

Unit tests only (`tests/integration/` is skipped).

## API

Base path: `/api/v1`. See [docs/specs/api.md](docs/specs/api.md).

Auth: `Authorization: Bearer <userId>` or `X-Guest-Token: <uuid>`.

## Decisions and tradeoffs

- **Implicit cart creation** — no `POST /carts`; first `POST /cart/items` creates a cart for the caller.
- **In-memory TTL simulation** — `SalesforceCartClient` enforces `CartContext` expiry on every read/write, matching Salesforce session behavior.
- **Config injection** — TTL, max items, tax rate, currency, and stub stock live in `src/config/cart.config.ts`; clients cannot override via API.
- **Stock not in request body** — stock is validated server-side from `config.stockBySku` so clients cannot bypass inventory checks.

## Known gaps

- Integration tests not implemented (`tests/integration/cart-api.spec.ts` is `describe.skip`).
- No real Salesforce API client.
- Auth uses token stub (`Bearer` token value is treated as `userId`).
