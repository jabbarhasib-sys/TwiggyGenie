# TwiggyGenie Architecture

## 1. Data Model
Backed by SQLite (`node:sqlite` + Drizzle ORM) in `apps/api/src/db/schema.ts`:
- `users` & `sessions`: Argon2-hashed credentials and bearer tokens with 7-day expiry.
- `profiles`: Per-user `city`, `address`, `lat`/`lng`, `diet` (`veg` | `jain` | `eggetarian` | `nonveg`), `allergens` (JSON array), and `defaultBudget`.
- `restaurants` & `dishes`: Seeded idempotently from `data/twiggy_genie_v1/` (120 restaurants, 3,000 dishes).
- `carts`: One cart per `userId`, enforcing single-restaurant items.
- `confirmations`: Stores `id` (128-bit hex), `userId`, `cartHash` (SHA-256), `cartSnapshot`, `expiresAt` (10 min), `used`, and `acknowledgeHighValue`.
- `orders`: Lifecycle `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (plus `CANCELLED` from `PLACED`/`ACCEPTED`), advanced by `apps/api/src/lib/simulator.ts`.

## 2. Why `confirmation_id` Lives in Code
Models can hallucinate confirmations or skip user approval. Enforcing `confirmation_id` in code guarantees:
1. `preview_order` snapshots the exact cart and computes a SHA-256 `cartHash`.
2. `place_order` runs in a single DB transaction: it verifies ownership, `used === false`, `expiresAt > now`, and recomputes `cartHash`. Any cart edit after preview invalidates the confirmation.

## 3. Guardrail Layers (Code-Enforced)
- **Allergens & Diet**: Filtered out of `search_restaurants` and `get_menu`, and hard-rejected in `add_to_cart` (`apps/api/src/lib/guardrails.ts`).
- **High-Value Gate (> ₹2,000)**: `preview_order` rejects totals above ₹2,000 unless `acknowledge_high_value: true` is passed.
- **Prompt Injection Defense**: Restaurant names and descriptions are sanitized (`sanitizeRestaurantText`) and wrapped in `{"type": "data", "content": ...}` envelopes before reaching the model.

## 4. Agent Ask-vs-Act Policy
- **Ask** (1 clarifying question) when the request is ambiguous (e.g. *"something nice"*) or conflicts with profile constraints.
- **Act** immediately when constraints are actionable.
- **Confirm**: Always call `preview_order`, display the summary, and wait for an explicit `"yes"` before calling `place_order`.
