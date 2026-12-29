# Environment

## Devcontainer and Docker

- **A "Rebuild Container Without Cache" does not refresh `node_modules`** — they are named volumes, only seeded when created empty. After anything touching the dependency tree, `docker compose down -v` first. Postgres data survives (`.pgdata` is a bind mount).
- **Only what `.devcontainer/docker-compose.yml` mounts under `/home/node` survives a rebuild.** Claude Code's state is bind-mounted from `.docker/.claude` (gitignored) onto `~/.claude`, and `CLAUDE_CONFIG_DIR` points there so `.claude.json` lives inside it too: sessions, memory, login and settings survive a rebuild and a `down -v`.
- The Dockerfile holds two paths: the devcontainer (`base` → `deps` → `dev-attached`, ends in `tail -f /dev/null`, processes started by hand) and the API's Render image (`deps-api-prod`, `build-api`, `serve-api`). The Angular app deploys to Pages from CI, not Docker.

## Configuration

- One `.env` at the repo root, never committed (`.env.example` is the template). Read by Docker Compose and by the API — `env.validation.ts` calls dotenv itself, walking up for `pnpm-workspace.yaml`, because the config registers run at import time.
- The Angular app reads none of it: it uses the build-time `API_URL` constant in `apps/web/angular.json`'s `define` (typed in `src/typings.d.ts`), kept in step with `API_PROTOCOL`/`API_DOMAIN`/`API_PORT`/`API_PREFIX` by hand.
- `API_BASE_URL` (`definition/api.constant.ts`) rewrites `API_URL`'s hostname to the one serving the page in debug builds, keeping scheme/port/prefix — otherwise Safari drops the session cookie as third-party. `API_CORS_ALLOWED_DOMAINS` and `API_COOKIE_DOMAIN` have to match the origin actually used.
- CORS (`main.ts`) accepts **any** origin outside production, since the app is browsed from `localhost`, `MarcBook-Air.local` and whatever LAN IP the Mac has. The mkcert certificate only carries those two names — browsing by IP needs it reissued with that IP as a SAN.

## Routing and Pages

Routes live in the path, not the hash (`SingleEntryLocationStrategy` extends `PathLocationStrategy` and turns every `pushState` into `replaceState`), under the `<base href="/">` of `index.html`. GitHub Pages has no rewrites, so `deploy.yml` copies `index.html` to `404.html` and `preview:pwa` symlinks it — `ng serve` falls back to `index.html` on its own, so only `preview:pwa` reproduces a deep-link reload as Pages serves it. `util/legacy-hash-url.ts`, called in `main.ts` before bootstrap, turns an old `#/route` link into `/route`.

## Service worker and first paint

- **It is registered wherever `APP_DEBUG` is `false`** (production and `preview:pwa`), never under `ng serve`. Not `isDevMode()`: `preview` builds unoptimized, so that is `true` there and the worker would never install.
- **`preview:pwa` and `ng serve` share the `:4200` origin.** The first load of `ng serve` after a preview still paints the preview from the cache; the dev server has no `ngsw.json`, that 404 makes the worker remove itself, and the next reload is the current code.
- `src/ngsw-config.json` has three groups. `app` is what the first paint needs, the font files in use included: a new family or weight goes there. `on-demand` is `lazy` because one failed file in a `prefetch` group makes the worker refuse new pages until it restarts; `PrepareOfflineUseCase` downloads Stockfish in the background, on the first visit once the worker controls the page (a fetch before that would not be stored).
- Fonts are `font-display: optional`: one that is not at hand in time is left for the next opening instead of swapping mid-screen. The four of the first screen are preloaded in `index.html`.
- `inlineCritical` is off in production: it loaded `styles.css` late and left the `[data-theme]` rules out of the inlined part.
- The chosen theme is copied to `localStorage` (`THEME_STORAGE_KEY`) for the inline script of `index.html`, which repeats the key by hand. IndexedDB is still the source.
- The splash is dark in both themes, on `--color-primary-dark`: the same tone as the header, `theme-color` and the manifest, so the top of the screen never changes colour. `main.scss` paints `body` with it from the first paint until the splash is gone, and `public/startup/` holds it for the moment before; change them all together.
- Before the page exists, an installed iOS app shows the `apple-touch-startup-image` of `index.html` that matches the screen, or plain white: iOS ignores the manifest colours there. Each file of `public/startup/` is a flat image named after its exact pixel size, portrait only, so a new iPhone size needs a file and a link. iOS keeps the image from when the icon was added, so a change only shows after removing the app and adding it again.
- `PrepareSplashUseCase` holds the bootstrap until the stored settings and the common texts are in, 800 ms at most. A session that has not answered in `ApiPolicy.sessionPatienceMs` counts as `unreachable` and the app opens with what is local; a late answer is still taken.

## HTTP details

The three session calls opt out of cancellation, or the router's first navigation would cut off the boot-time session probe. In-flight reads and writes are counted separately on the SDK and painted by `SyncIndicatorComponent`, the header cloud whose chevrons go down while reading and up while writing.

## WebSocket

`ApiSocketService` (`service/api-socket.service.ts`) owns the only Socket.IO connection, as `ApiSdkService` owns HTTP: nothing else imports `socket.io-client`, which it loads with `import()` once a session exists. The server listens on `<API_PREFIX>/socket.io`, under the access cookie's `Path`, so the handshake carries the session; `SocketGateway` checks it there as HTTP does (signed cookie, JWT, existing user), joins the socket to `user:<uuid>` and disconnects it with `session:expired` when the token runs out. The Socket.IO CORS and origin check reuse `BootstrapHelper`'s HTTP policy. `start:safari`'s TLS terminator (`local-ssl-proxy`, `ws: true`) already forwards the `Upgrade`. One Render instance keeps the in-memory adapter; more would need the Redis one.
