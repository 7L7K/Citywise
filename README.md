# Citywise

Citywise builds a personal view of the community where you live. An adaptive introduction helps Claude understand your circumstances and interests. For You presents discoveries with evidence, dates, involved organizations and a useful next action. Map, Timeline and People offer complementary ways to explore those same records.

The signature experience follows one development from different perspectives. A local food business, resident and youth coach can discover different implications of the same Detroit stadium project. Previously researched Detroit records remain available while a fresh investigation runs through Claude and Tavily.

## Run locally

Use Python 3.11 or later, [uv](https://docs.astral.sh/uv/), and Node.js 20.19 or later. Live research needs an Anthropic API key and a Tavily API key with available credits.

From the project root, install the Python dependencies and create your private configuration.

```sh
uv sync
cp -n .env.example .env
```

Edit `.env` locally and set `ANTHROPIC_API_KEY` and `TAVILY_API_KEY`. The inherited example also lists optional `NEBIUS_API_KEY`, `AGENT_MODEL` and `AGENT_EFFORT` variables for the original research console. Citywise does not need a Nebius key. Its adaptive introduction and discovery endpoints use `CITY_MODEL`, defaulting to `claude-sonnet-5-5`. You can add `CITY_MODEL` to your private `.env` when using another supported model.

Build the frontend once.

```sh
cd web
npm ci
npm run build
cd ..
```

Start the local application from the project root.

```sh
uv run uvicorn app.server:app --host 127.0.0.1 --port 8747
```

Open [Citywise](http://127.0.0.1:8747). Restart the server after building a new frontend. The original streaming agent console remains at [/console](http://127.0.0.1:8747/console).

### Starting from a built ZIP

Extract the archive, open a terminal in the extracted project root, run `uv sync`, and create `.env` as described above. If the archive contains `web/dist/index.html`, the frontend is already built and Node.js is unnecessary for launching it. Use the same `uv run uvicorn` command. A source archive without `web/dist` needs the frontend build step first.

### Explore without provider calls

```sh
CITYWISE_OFFLINE=1 uv run uvicorn app.server:app --host 127.0.0.1 --port 8747
```

Offline mode disables the configured Claude and Tavily credentials. Detroit's previously researched records, local city lookup and local Detroit map geometry remain available. Adaptive questions use a local fallback. Fresh research requires live providers. Map tiles outside Detroit and external evidence links still require internet access.

### Develop the frontend

Run the Python server on port 8747, then use another terminal.

```sh
cd web
npm run dev
```

Vite prints the frontend URL and proxies `/api` to the local Python server. Use the exact localhost URL printed by Vite.

## Verification

The automated backend tests use mocked provider responses and make no paid API calls.

```sh
uv run python -m unittest discover -s tests -v
cd web
npm test
npm run build
```

Live research consumes the configured provider credits. One Citywise profile request makes at most one Claude request. An investigation starts with a research plan, two advanced searches, advanced extraction of up to five pages, and a synthesis. When a record exposes a consequential gap, Claude can choose one follow-up search and read up to three new pages. The original findings remain visible if it fails. The maximum per investigation is four Claude requests and ten Tavily credits at the current credit rates. Automatic provider retries are disabled. The original console exposes a separate research agent with its own configurable turn budget.

## Evidence and limitations

Each live investigation emits real progress events as Claude plans searches, Tavily searches and reads sources, and Claude evaluates discoveries. Previously researched Detroit records are labeled separately. A closed application, future commitment or unresolved requirement must retain that status. A registration link does not establish eligibility, acceptance or an available contract.

The product distinguishes sourced facts, possible relevance, unresolved questions and next actions. Relationship claims carry source links. AI synthesis can still misinterpret a document, so read the evidence and confirm requirements, deadlines and availability with the responsible organization before acting. Civic information is presented factually and without candidate recommendations.

Detroit has a deeper previously researched catalogue. Other locations are investigated dynamically. Geography coverage varies by place. Pins indicate approximate named areas or venue locations from geographic reference data. Unknown or ambiguous locations remain accessible through the briefing, Timeline and People views without a fabricated pin. City coordinates are reference centers and do not define service districts or eligibility boundaries.

Saving a record stores it in the browser. It does not schedule background monitoring. The inherited monitor API runs a check when explicitly invoked and has no scheduler in this local build.

## Data and privacy

City selection uses locally bundled US Census and GeoNames data. City lookup and approximate named-place resolution do not send the user's location query to an external geocoder. Online basemap tiles are requested from OpenStreetMap and can reveal the map area being viewed to that provider.

When live providers are enabled, the introduction and research context are sent to Anthropic. Tavily receives targeted search queries and source URLs. Avoid entering sensitive personal information or a precise home address. Research prompts direct Claude to keep personal identifiers and private facts out of search queries.

Profiles, saved records and draft inquiries are stored in this browser's local storage, separately for each city. The local Python server stores research context, answers and sources in `data/app.db`. Clearing browser data does not clear that server database. Keep the `data` directory private. Copies of the public source and distributable archives should exclude `.env`, databases, logs and personal research output.

The server is intended for a single-user local session on `127.0.0.1`. It has no user authentication, access isolation or public deployment budget controls. Do not expose its provider-backed endpoints and research history through a public host or tunnel without implementing those controls.

## Public source preparation

Keep `.env.example` empty of credentials and retain `.gitignore`. Review staged files and run a dedicated secret scanner before publishing. Exclude local databases, private research traces, dependency folders and test artifacts from an archive. A built release archive can deliberately include `web/dist`, although builds remain ignored in source control.

A reproducible local source scan can use [detect-secrets](https://github.com/Yelp/detect-secrets). The scanner should run without secret verification so it never attempts to validate a suspected credential with a provider.

```sh
uvx --from detect-secrets==1.5.0 detect-secrets scan --all-files --no-verify --exclude-files '(^|/)(node_modules|dist|data|__pycache__|\.venv)/|(^|/)\.env(?!\.example$)($|\.)' . > /tmp/citywise-secrets.json
```

Review the scanner's findings before sharing its output. Scan the final extracted release archive separately, including its built JavaScript, with private files absent. A clean pattern scan is useful evidence and does not guarantee the absence of every kind of secret.

## Sources and attribution

- Built on the MIT-licensed [Tavily Agent Starter](https://github.com/lakshyaag-tavily/tavily-hackathon-starter). The original license is retained in [LICENSE](LICENSE), and the research foundation is described in [FOUNDATION.md](FOUNDATION.md).
- US place data comes from the [US Census Bureau 2024 Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2024.html).
- Global cities and selected named places come from [GeoNames](https://www.geonames.org/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Dataset provenance and limitations are documented in [app/geo_data/README.md](app/geo_data/README.md).
- Detroit streets, parks, boundary and water geometry sources are listed in [web/public/map/README.md](web/public/map/README.md). Online map tiles are attributed to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- Each researched discovery links to its supporting government, program or organizer records. Recheck time-sensitive records against those sources.
- City scenes are original AI-generated illustrations used for atmosphere. They do not establish venue appearance, boundaries or location. Frontend license notices accompany [the build](web/public/THIRD_PARTY_NOTICES.txt).
