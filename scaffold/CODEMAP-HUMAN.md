# Code map

```
server.js                 # HTTP API, static files, SQLite persistence
public/index.html         # Inventory interface and forms
public/app.js             # Interface state and API calls
public/style.css          # Responsive layout
public/sw.js              # Offline app-shell cache
public/manifest.webmanifest, public/icon.svg  # PWA metadata
test/server.test.js      # API and persistence integration test
```

```mermaid
flowchart LR
  Browser -->|authenticated API requests| Server[server.js]
  Server --> DB[(data/food.db)]
  Browser -->|static shell| Cache[Service worker cache]
```

Inventory and grocery list state lives in SQLite. The optional access token is supplied to the server through its environment and held by the browser in session storage.
