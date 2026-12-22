# NHD frontend

Static HTML, CSS, JavaScript and jQuery only. Open the site through an HTTP server; index.html opens Job Runners. Each page shares navigation through js/app.js and css/app.css. Page-specific styles and behavior live in matching files (for example, css/ruleEngine.css and js/ruleEngine.js); HTML files contain markup and external asset references only.

## Run locally in VS Code

No Node.js is required. Start Docker Desktop (Linux containers), open this folder in VS Code, and start the processor on port 8081 and stocksdata on port 8082 on Windows. In the VS Code terminal run:

```powershell
docker compose -f compose.local.yaml up -d
```

Open http://localhost:5500. Nginx serves the files directly from this folder, so HTML, CSS, and JavaScript edits only need a browser refresh. The first run downloads nginx:alpine if necessary. The local proxy uses host.docker.internal to reach the Windows backends and preserves their /re/ and /core/ss/ paths. Keep js/config.js and production default.conf unchanged. No frontend build is required.

Stop the local server with:

```powershell
docker compose -f compose.local.yaml down
```

Optional alternative if Node.js is already installed: run `node js/dev-server.cjs` instead. Do not run both servers on port 5500 simultaneously. Python HTTP server and Live Server alone do not provide the API proxy.

## API configuration

Edit js/config.js once for all three pages. The recommended deployment uses the default relative /re/api/v1 URL and a same-origin reverse proxy. Users do not configure API URLs in the UI. This avoids environment-specific hosts in individual pages and avoids cross-origin requests.

The Docker image includes default.conf. Set its processor upstream hostname and **service port** to match your deployment before building. The supplied port 8081 matches the processor application's port; Kubernetes Service ports may differ. For local Nginx, use an upstream such as host.docker.internal:8081 when the processor runs on the Docker host.

For different deployments, mount js/config.js at /usr/share/nginx/html/js/config.js and an environment-specific Nginx config at /etc/nginx/conf.d/default.conf. js/config.js is served without caching. Configuration is public: never place secrets in it.

Use the local development server above to avoid environment-specific frontend URL changes and cross-origin requests.

Rules use GET /rule (all), GET /rule?name=... (lookup), POST /rule (create), and PUT /rule (update with ID in the body), matching ReController. The list refreshes after saving.

Stock Stats uses POST /core/ss/api/v1/stock-stats/date with JSON {date, page, size} on nhd-core and fetches all pages from {content, totalElements}. js/config.js sets a separate apiBaseUrls.stockStats base URL; apiBaseUrl continues to apply to processor endpoints. Nginx forwards /core/ss/ to core-service.nse.svc.cluster.local:8080. Confirm the hostname and Kubernetes Service port for your deployment. The local development server forwards this route to localhost:8080.

jQuery 3.7.1 is loaded from code.jquery.com as in the original pages; internet access is required for that script.


JobRunner rows include Run with optional fromDate and comma-separated tickers. Run calls GET /re/runJob/jobRunner with jobName from the saved row. Blank optional values are omitted so the backend uses its defaults. The controller does not include a /jobController URL prefix. The execution endpoint is configured as runJobRunner in js/config.js.

JobRunner execution runs in a processor background worker. The run endpoint returns HTTP 202 after accepting the job, or HTTP 409 if another JobRunner is active. The JobRunner page polls GET /re/runJob/jobRunner/status to show the current or most recent run after a refresh. The worker and its status are local to the processor instance and reset when it restarts.

Local Docker DNS uses IPv4-only runtime resolution (resolver 127.0.0.11 ipv6=off) for host.docker.internal, avoiding unreachable IPv6 backend addresses. proxy_pass includes $request_uri to preserve the complete path and query string. Production DNS configuration is unchanged. The _ query parameter on Run requests is jQuery cache-busting and is ignored by the controller.

Stock Price: open stockPrice.html from the shared navigation. It supports date filtering, local ticker search, sorting, and column visibility. js/stockPrice.js reads POST /core/ss/api/v1/stock-prices/date using {date, page, size}, fetching all pages using totalElements before displaying results. This existing POST endpoint is a read operation; no backend changes are required. Styling is in css/stockPrice.css and service configuration is in js/config.js.

StrategyRunner.html lists pf.strategy_runner through GET /pf/api/v1/strategy-runner. Select loads pf.strategy_portfolio via GET /pf/api/v1/strategy-portfolios?strategyRunnerId=<id> in the lower table. Run nhd-portfolio on port 8083 locally. The /pf/ proxy is configured in both Nginx configs; reload your standalone container with `docker exec nhd-frontend nginx -s reload`. Production portfolio upstream host/service port must match the deployment. The page uses external js/StrategyRunner.js and css/StrategyRunner.css, with runner search, refresh, selection highlighting, and cancellation of stale portfolio requests.

Strategy Runners support New, Edit, and Run. Create POSTs /pf/api/v1/strategy-runner; update PUTs /pf/api/v1/strategy-runner/{id}. Run fetches the saved runner and POSTs its fields (plus the optional run-only endDate) to /re/runJob/strategyRunner. Monthly values are 1–31; weekly values are Sunday=1 through Saturday=7. Execution is synchronous with a one-hour proxy read timeout and no upstream retries. The form and Run buttons are disabled during execution. A lost connection does not prove execution stopped; inspect processor logs before retrying.

The Stock Chart on StrategyRunner.html reads all selected price, volume, and indicator fields from /core/ss/api/v1/stock-stats/ticker. OHLC, LTP, VWAP and indicators share the same stock_stats history request; the chart does not query stock_price.
