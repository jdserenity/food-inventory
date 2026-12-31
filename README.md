# Inventory

Personal food inventory and grocery list. Requires Node.js 22.13 or newer.

```sh
npm start
npm test
```

Open http://localhost:8788. Data is stored in `data/food.db`; back up that database (including any SQLite WAL files while running).

For a VPS, set `ACCESS_TOKEN` to a long random secret and run behind HTTPS. The server binds to `127.0.0.1` by default; `HOST`, `PORT`, and `DB_PATH` are configurable. The browser asks for the token and keeps it for the current tab session. The API accepts `Authorization: Bearer <token>`; see `server.js` for routes. The app shell can load offline, but inventory and grocery changes require the server.

Management integration and recipes are not implemented yet.

VPS: `food-inventory.service` listens on `127.0.0.1:8788`; `food-inventory-backup.timer` backs up the SQLite database daily. Configuration is in `/etc/food-inventory/server.env`.
