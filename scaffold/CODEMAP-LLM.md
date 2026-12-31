# Code map (agent reference)

Dense codebase/system map for agents — compact is fine. Optimized so an agent can understand the system without grepping the whole codebase.

Confirmed product and system facts only. No open questions. Lessons and pitfalls belong here as short factual notes, or in scaffold/CODEMAP-HUMAN.md when they are mainly a maintainer-facing map note.

## Product

- A personal web PWA, hosted on the owner's VPS, for food inventory, groceries, and recipes.
- Eating food reduces inventory; missing inventory informs the grocery list. Recipes should show ingredient availability and whether there is enough to make them.
- Track food value by cost per calorie and cost per protein. Grok bot should be able to read the app, populate the grocery list, and suggest recipes.
- Interoperate with Management, the owner's daily checklist and daily structure app, to avoid logging the same food in two places.

- The app is named Inventory. Its interface uses Times New Roman, a royal blue background, and a chaotic 90s personal website / old desktop software aesthetic; no logo.

## Implementation

- Node HTTP server (`server.js`) uses built-in SQLite (`node:sqlite`, Node 22.13+) and serves `public/`. `DB_PATH` selects the database; default `data/food.db`.
- API supports inventory creation/editing/deletion and atomic consumption, grocery creation/checking/deletion, and a combined state read. `ACCESS_TOKEN` enables bearer authentication; binding beyond loopback requires it. The browser stores the token in sessionStorage.
- Food price, calories, and protein are per inventory unit. Low stock means quantity at or below the configured minimum. Grocery entries are independent of stock; adding a low-stock food to the list is manual.
- The service worker caches the app shell only; API operations require a network connection. Management integration and recipes are not implemented.
- VPS deployment: `/home/linuxuser/prod-apps/food-inventory`, systemd `food-inventory.service` bound to `127.0.0.1:8788`; token and database path in `/etc/food-inventory/server.env` (root:linuxuser, 0640). `food-inventory-backup.timer` runs daily SQLite backups into `data/backups`, retaining roughly 14 days. `inventory.levier.cc` routes through the existing wildcard Cloudflare Tunnel to nginx `/etc/nginx/sites-available/inventory`, then to port 8788.
