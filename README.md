<div align="center">

# Oto

**Calm news and simple buying for tokenized stocks on Solana.**

Own a slice of Nvidia, Apple or gold from $1. Otto the otter reads you the news,
and you can call him to ask what happened. No charts to stare at all day, no buy or sell signals.

Built for the **Solana Seeker** · Data by **CoinGecko** · Swaps by **Jupiter**

<sub>Long Tail Hackathon (CoinGecko × Superteam) · Seeker Mobile Apps track</sub>

</div>

<p align="center">
  <img src="docs/screenshots/readme/home.png" width="180" alt="Home" />
  <img src="docs/screenshots/readme/asset.png" width="180" alt="Asset detail with live price" />
  <img src="docs/screenshots/readme/radio.png" width="180" alt="Morning Radio" />
  <img src="docs/screenshots/readme/call.png" width="180" alt="Call Otto" />
</p>

---

## Download

Get the latest APK from [Releases](https://github.com/xfajarr/Oto/releases/latest/download/oto.apk) (Android 8+, arm64
and armv7).

## Why

Tokenized stocks (Backed **xStocks**, Ondo **USDY**) let anyone hold US stocks and T-bills on Solana, 24/7, from a few
dollars. But the apps around them are built for traders: dense charts, order books, red and green everywhere.

Beginners mostly want three things:

1. **Know what happened** to the things they own, in plain words.
2. **Buy a small amount** without learning a trading terminal.
3. **Not be pushed** into decisions.

Oto (音, "sound" in Japanese) is that app. It reads the news to you, explains every number, and never tells you
to buy or sell.

## Features

| | |
|---|---|
| **Tokenized assets** | Every Solana xStock CoinGecko tracks (stocks, ETFs, gold, silver, T-bills) plus Ondo USDY, with search and filters. |
| **Morning Radio** | A one-minute spoken brief: breaking moves, the top 3 headlines, each of your assets, and on weekends what moved onchain while Wall Street was closed. Read by Otto in an AI voice you pick. |
| **Call Otto** | A hands-free voice call. Ask "what happened with Nvidia?" and Otto answers from today's prices and news, in two short sentences. |
| **TL;DR + Breaking** | An AI summary of the last 24 hours, checked against the source headlines, plus rule-based breaking alerts (3% in 1h or 7% in 24h). |
| **Plain-English asset pages** | Price with a live badge, chart from 1D to all time, "Otto's take", tap-to-explain facts, the real stock price and whether the US market is open. |
| **News** | Headlines with each outlet's picture, an Otto summary on top, and a player that reads any headline in Otto's voice. Articles open inside the app. |
| **Buy from $1** | USDC to xStock through Jupiter, signed in your Seeker wallet. From $2 to $250 Oto pays the network fee, so USDC alone is enough. Presets or a slide-to-pick ruler, a receipt-style preview, and clear success and failure screens. |
| **Portfolio** | Balance with today's change in dollars and percent and the past week as a line. Holdings are read from your wallet and valued with live prices. |

> Oto shares news and data. It is not financial advice and never suggests buying, selling or holding.

## How CoinGecko API is used

CoinGecko is the primary data source for every price, chart, statistic and headline in the app. All calls go through
the Oto backend with the CoinGecko Pro key, are cached, and are shown with CoinGecko attribution.

| Endpoint | What it powers |
|---|---|
| `GET /coins/markets?category=xstocks-ecosystem` | Discovers every xStock (refreshed every 6h) |
| `GET /coins/list?include_platform=true` | Maps each coin to its Solana mint, so only Solana xStocks are listed |
| `GET /coins/markets?ids=…` | Asset list: price, 24h change, logo, market cap, 24h volume (60s cache) |
| `GET /simple/price` | One price snapshot for all assets, with `last_updated_at` (20s cache) |
| `GET /coins/{id}/market_chart` | Charts for 1D, 1W, 1M, 3M, 1Y and all time |
| `GET /onchain/simple/networks/solana/token_price/{mints}` | Live onchain price on the asset page (10s), with pool reserves |
| WebSocket `OnchainSimpleTokenPrice` | Pushes each onchain price update to the asset page while someone is watching it; polling is the fallback |
| `GET /onchain/networks/solana/tokens/{mint}/pools` + `/pools/{pool}/ohlcv/{tf}` | Weekend brief candles and a chart fallback |
| `GET /onchain/networks/solana/tokens/{mint}/info` | "People holding" (holder count) |
| `GET /news` | Headlines per asset and for the market; they feed the TL;DR, Morning Radio and Call answers |

**Accuracy notes**

- xStocks are Token-2022 tokens with a *scaled UI amount*. Onchain prices are per raw token, so they are divided by the
  token's multiplier (for example Netflix is 10×) before display.
- The onchain tick is only used when the pools are deep (at least $250k) and it agrees with CoinGecko's aggregated
  price within 2%. Otherwise the app shows the aggregated price. The **Live** badge appears only when the price is
  less than 30 seconds old.
- If CoinGecko is briefly unavailable, the backend serves the last known good data from Cloudflare KV instead of an
  error.

## How Solana Mobile is used

- **Built for the Seeker.** The app started from the Solana Mobile Expo kit and targets Android and the Solana dApp
  Store.
- **Seeker Connect.** Connecting signs you in with Sign In With Solana, one prompt in the wallet. Keys never leave
  the wallet.
- **Gasless buys.** From $2 to $250 the server asks Jupiter Swap V2 for an order with Oto as fee payer. The wallet signs
  as the taker, and the server adds the payer's signature only when the message is byte-identical to the one it built.
  Daily caps (10 free buys per wallet, 200 in all) protect the payer. Smaller buys hand Jupiter's swap transaction to
  `signAndSendTransactions` and pay their own fee.
- **Mobile-first features.** Voice brief and voice calls with the microphone, haptics throughout, a QR code to add
  funds, and deep links.

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Seeker / Android app (Expo)"]
    UI[Screens] --> RQ[react-query]
    UI --> W[Seeker Connect wallet]
  end
  RQ -->|HTTPS| API
  W -->|sign swap| SOL[(Solana)]
  UI -->|quote + swap tx| JUP[Jupiter Swap API]
  API -->|gasless order, co-sign| JUP2[Jupiter Swap V2]

  subgraph CF["Cloudflare"]
    API[Worker API · Hono] --> C[Cache API]
    API --> KV[(KV: last known good)]
    API --> AI[Workers AI: Aura-2 TTS, Whisper]
    API --> RL[Rate limiting]
    CRON[Cron every minute] --> KV
  end

  API --> CG[CoinGecko Pro API]
  API --> JP[Jupiter Price v3: multipliers, stock price]
  API --> RPC[Solana RPC: wallet balances]
  API --> LLM[LLM router: TL;DR + Call]
```

**App** (`app/`): Expo SDK 58, React Native 0.88, expo-router, react-query, Reanimated 4, Skia charts
(react-native-livechart), expo-audio, Seeker Connect.

**Backend** (`server/`): Cloudflare Worker with Hono.

- **Cloudflare services:** Workers AI (Aura-2 voices, Whisper speech-to-text), Cache API, KV, Cron Triggers, the
  Rate Limiting binding, and a Durable Object that holds one CoinGecko WebSocket and fans live prices out to phones.
- **Rate limits:** 120 requests per minute per IP on all routes, and 30 per minute for requests that pay for AI (Call, or
  an LLM or speech cache miss).

### API

Live at **https://oto-api.pangotrade.xyz** (try [`/health`](https://oto-api.pangotrade.xyz/health)).

| Route | Description |
|---|---|
| `GET /v1/assets` · `/v1/assets/:id` | Asset list and detail (stats, multiplier, stock reference, market open) |
| `GET /v1/assets/:id/chart?tf=1D\|1W\|1M\|3M\|1Y\|ALL` | Chart points and range change |
| `GET /v1/prices?ids=` | Live prices with `updatedAt` and `source` |
| `GET /v1/news?ids=` · `/v1/digest?ids=` | Headlines, AI TL;DR and breaking moves |
| `GET /v1/news/line?ids=&id=&voice=` | One headline in Otto's voice, found by its id in news the server served |
| `GET /v1/brief?ids=` · `/v1/brief/line?ids=&slot=&i=&voice=` | Morning Radio script and one voiced line of it |
| `GET /v1/voices` · `/v1/voices/:id/preview` · `/v1/audio/:hash` | Voice list, previews and Call reply audio |
| `POST /v1/call` | Call Otto: audio or text in, transcript, reply and audio URL out |
| `GET /v1/portfolio/:wallet` | Holdings (UI-scaled), USDC and SOL, valued with live prices |
| `GET /v1/stream` | WebSocket of live onchain prices for the assets a phone is watching |
| `GET /v1/buy/sponsor` · `POST /v1/buy/order` · `POST /v1/buy/execute` | Gasless buys: payer and limits, a Jupiter order with Oto as fee payer, then co-sign and send |

## Run it locally

Requirements: Node 20+, pnpm, Android Studio (SDK + platform tools), an Android phone or emulator, and a Cloudflare
account for Workers AI.

### Quick start: `dev.sh`

After the one-time setup below (keys in `server/.env`, `EXPO_PUBLIC_API_URL` in `app/.env.local`, dev client
installed with `./dev.sh build`), one command runs everything:

```bash
./dev.sh            # backend + Metro, connects the USB phone and opens the app
```

| Command | What it does |
| --- | --- |
| `./dev.sh` | Backend on `:8799` (log lines prefixed `[api]`), Metro on `:8081`, then `adb reverse` and opens the app |
| `./dev.sh backend` | Backend only (`wrangler dev`, cron trigger enabled) |
| `./dev.sh mobile` | Metro only |
| `./dev.sh phone` | Re-connect the USB phone (`adb reverse`) and open the app |
| `./dev.sh install` | `pnpm install` for app and server |
| `./dev.sh build` | Build and install the Android dev client (first time only) |
| `./dev.sh test` | Server and app tests |

Ctrl+C stops everything it started. A port that is already in use is skipped, so it never starts a second copy.
The script checks that the env files exist but never reads or prints them.

### 1. Backend

```bash
cd server
pnpm install
cp .env.example .env   # fill in the keys below
pnpm exec wrangler dev --port 8799
```

| Variable | Needed for |
|---|---|
| `COINGECKO_API_KEY` | All market data (CoinGecko Pro) |
| `SOLANA_RPC_URL` | Wallet balances (use a keyed RPC such as Helius) |
| `JUPITER_API_KEY` | Token multipliers, underlying stock prices, holdings fallback |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | AI TL;DR and Call replies (any OpenAI-compatible endpoint) |
| `CALL_MODEL` | Optional faster model just for Call, or `workers-ai` |

Without an LLM key, the TL;DR falls back to rule-based headlines and Call uses Workers AI.

### 2. App

```bash
cd app
pnpm install
cp .env.example .env.local   # set EXPO_PUBLIC_API_URL=http://localhost:8799
pnpm exec expo run:android        # first time: builds the dev client
# afterwards: pnpm exec expo start --dev-client
adb reverse tcp:8081 tcp:8081 && adb reverse tcp:8799 tcp:8799
```

Without `EXPO_PUBLIC_API_URL` the app runs on bundled sample data.

### 3. Deploy the backend

Merging to `main` deploys it, through Cloudflare Workers Builds (Worker `oto-api` > Settings > Builds):

| Setting | Value |
|---|---|
| Git repository / branch | `xfajarr/Oto` / `main` |
| Root directory | `server` |
| Build command | `pnpm exec tsc --noEmit && pnpm test` (dependencies install first, with the pnpm in `packageManager`) |
| Deploy command | `npx wrangler deploy` |
| Build watch paths | include `server/*` |
| Builds for non-production branches | off (`preview_urls = false`) |

A failing typecheck or test stops the deploy. Build logs are under the Worker's Deployments tab, and
"Retry build" there redeploys without a code change.

By hand, and for secrets (deploys never change them):

```bash
cd server
pnpm exec wrangler deploy        # serves on the custom domain in wrangler.toml
pnpm exec wrangler secret bulk .env   # uploads every key from .env without printing them
```

### 4. Release an APK

From a clean checkout, with the deployed worker URL in `app/.env.production` (`EXPO_PUBLIC_API_URL=https://…`) and the
upload key named by the `OTO_UPLOAD_*` properties in `~/.gradle/gradle.properties`:

```bash
scripts/release-apk.sh v1.0.0   # the tag must match "version" in app/app.json
```

It builds the signed APK (arm64 and armv7), refuses a debug-signed one, and attaches it to a new GitHub release as
`oto.apk`. Keep it a full release: `releases/latest` skips pre-releases, so the Download link would break.

### Tests

```bash
cd server && pnpm test   # prices, multipliers, market hours, digest validation, brief wording, call guardrails
cd app && pnpm test      # data layer, Otto's take, voice selection
```

## Project structure

```
app/        Expo app (screens in app/app, UI in app/components, data hooks in app/lib)
server/     Cloudflare Worker API (src/index.ts routes, src/lib.ts pure helpers, src/assets.ts universe)
docs/       API contract, design notes, screenshots
```

More detail: [mobile development](docs/MOBILE.md) and [AI models](docs/MODELS.md).

## Credits

- Market data and news by [CoinGecko](https://www.coingecko.com/en/api)
- Swaps and price data by [Jupiter](https://jup.ag)
- Tokenized stocks by [Backed xStocks](https://xstocks.com) and [Ondo](https://ondo.finance)
- Built on the [Solana Mobile](https://solanamobile.com) Expo kit

## Disclaimer

Oto is a hackathon project. Prices can be delayed or differ from the underlying stock. Tokenized stocks are tracker
certificates, not the shares themselves, and may not be available in every region. Nothing in the app is financial
advice.
