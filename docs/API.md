# Oto API contract (server <-> app)

The app never talks to CoinGecko directly: the key stays on the server (Seeker track rule).
Base URL comes from `EXPO_PUBLIC_API_URL`. All responses are JSON, all prices in USD.
Every response that carries CoinGecko data includes `"attribution": "Data by CoinGecko"`.

## Types

```ts
type AssetKind = 'stock' | 'etf' | 'gold' | 'bond'
interface Asset {
  id: string            // CoinGecko id (RWA or coin id), stable key used everywhere
  symbol: string        // e.g. "NVDAx"
  name: string          // e.g. "Nvidia"
  kind: AssetKind
  blurb: string         // 2-4 words, e.g. "AI chips"
  mint: string          // Solana mint address (mainnet), verified from CoinGecko platform data
  decimals: number
  issuer: string        // e.g. "Backed (xStocks)", "Ondo"
  tradingHours: '24/7' | '24/5'
  priceUsd: number
  change24hPct: number
}
interface AssetDetail extends Asset {
  sparkline7d: number[]          // ~7 days of prices, oldest first
  referencePriceUsd: number | null // price of the real-world asset if available
  premiumPct: number | null      // (priceUsd / referencePriceUsd - 1) * 100
  explainer: string[]            // 2 short plain-English lines: what you actually own
}
interface NewsItem { id: string; assetId: string | null; title: string; source: string; url: string; publishedAt: string }
interface WeekendMove { assetId: string; symbol: string; fridayCloseUsd: number; nowUsd: number; changePct: number }
interface Holding { assetId: string; amount: number; valueUsd: number }
```

## Endpoints

| Method | Path | Returns |
|---|---|---|
| GET | `/v1/assets` | `{ assets: Asset[], attribution }` curated list (8-12 assets) |
| GET | `/v1/assets/:id` | `{ asset: AssetDetail, attribution }` |
| GET | `/v1/news?ids=a,b` | `{ items: NewsItem[], attribution }` ids omitted = all markets |
| GET | `/v1/brief?ids=a,b` | `{ date, slot, segments: { label, assetId: string \| null, lines: string[] }[], attribution }` (`slot` = UTC hour, `floor(epoch ms / 3600000)`) |
| GET | `/v1/brief/line?ids=a,b&slot=<slot>&i=<n>&voice=<id>` | `audio/mpeg` of line `n` (0-based, across segments) of that brief. 404 if `slot` is not the current or previous hour, or `n` is out of range |
| GET | `/v1/news/line?ids=a,b&id=<story id>&voice=<id>` | `audio/mpeg` of one headline ("<title>. From <outlet>."), found by its id (the article URL) in `/v1/news` for those ids or in any list the server served in the last day. 404 `no_such_story` otherwise; never speaks text from the request |
| GET | `/v1/audio/:hash` | `audio/mpeg` of a clip the server already synthesized (Call replies); never synthesizes, 404 when not cached |
| GET | `/v1/portfolio/:wallet` | `{ totalUsd, holdings: Holding[], usdc, sol, slot, skr: { amount, priceUsd }, attribution }` (SKR = Seeker token, not in `totalUsd`) |

`/v1/brief` text is built from the data with templates, no LLM: every number in it must come from
the same responses above. Keep each line under ~20 words; the app plays each line from `/v1/brief/line`
(server TTS) and falls back to on-device speech.

Errors: `{ error: string }` with a 4xx/5xx status. Cache: prices 60 s, news 10 min, brief 10 min.

## Buying (app only)
Jupiter swap API (`https://lite-api.jup.ag/swap/v1/quote` then `/swap`), USDC
(`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) -> asset mint, signed and sent through Seeker Connect / MWA. Mainnet.

## Server notes
- `referencePriceUsd` / `premiumPct` are always `null`: CoinGecko exposes only aggregated onchain tokenized prices (`/rwas/{id}` `tokenized_market_data` is explicitly "not the underlying asset's spot market"), so no real-world stock price is available.
- `tradingHours` is `'24/7'` for every asset (tokens transfer and trade onchain 24/7); `'24/5'` is never returned.
- Prices, 24h change and `sparkline7d` (hourly, ~168 points) come from one CoinGecko `/coins/markets?sparkline=true` call. Assets without a price are omitted from `/v1/assets`.
- News: `/news?coin_id=<id>&type=news`. Observed 2026-12-07: nvidia-xstock and gold-xstock both returned their own items (exchange announcements, PANews, Tree News). If none of the requested ids has coverage, general news is returned with `assetId: null`. `ids` omitted = general news.
- Weekend tape: top pool from `/onchain/networks/solana/tokens/{mint}/pools`, hourly OHLCV (`token=<mint>`, `currency=usd`). `fridayCloseUsd` = close of the last hourly candle ending at or before Fri 20:00 UTC (null/omitted if none within 72h, e.g. illiquid pool); `nowUsd` = current CoinGecko price. `ids` omitted = all assets. The brief includes the Weekend Tape segment on Sat-Tue only.
- Brief: `ids` omitted = first 3 curated assets. Per-asset headline only when that asset has its own news; otherwise one general headline in the intro.
- Portfolio: reads both Token and Token-2022 programs (xStocks mints are Token-2022; USDY and USDC are classic SPL, checked on-chain). Amounts are RPC `uiAmount` (xStocks mints use the scaledUiAmount extension, so this includes the issuer multiplier). The public mainnet RPC blocks some IPs; set `SOLANA_RPC_URL` to a private RPC for production.

## Additions (v2, 2026-12-08)

- `Asset.logoUrl: string | null` — the asset's real logo from CoinGecko (`image.large` / `image.small` of the coin), never a generated image.
- `GET /v1/assets/:id/chart?tf=1D|1W|1M|3M|1Y|ALL` → `{ tf, points: { time: number /* unix seconds */, value: number }[], changePct: number, attribution }`
  - Real market data only (CoinGecko `market_chart` / `market_chart/range` for the coin id, or onchain pool OHLCV as fallback). Oldest first.
  - Aim for 60–300 points per range (downsample if needed). `changePct` = last vs first point of the range.
  - `ALL` = since the token's first available data point. Cache: 1D 60 s, others 10 min.
- `AssetDetail.stats: { marketCapUsd: number | null, volume24hUsd: number | null, holders: number | null }` — from CoinGecko where available, else null.

## Server notes (v2)
- `logoUrl` = `image` from CoinGecko `/coins/markets` (the coin's large logo); present for all 10 assets.
- Chart: `/coins/{id}/market_chart` (days=1/7/30/90/365/max, `prices` in ms converted to unix seconds). Onchain pool OHLCV is only a fallback when market_chart is empty (not triggered for any asset in testing). Downsampled by even stride to <=300 points. nvidia-xstock observed 2026-12-08: 1D 288 pts (5-min), 1W 169, 1M/3M/1Y/ALL 300. For xStocks `ALL` starts 2025-06-27 for NVDAx, i.e. the token's launch window (about 17 months).
- `stats.holders` comes from the onchain token info endpoint, which CoinGecko labels Beta; it is null if the call fails. `marketCapUsd` / `volume24hUsd` come from `/coins/markets` and are null if CoinGecko has none.
- News `publishedAt` is CoinGecko's `posted_at` (ISO 8601 UTC), passed through `toIso` which also converts unix seconds/ms; an unparseable value becomes `""` (never "now"). Live check: 10/10 general items had real timestamps. If the app shows "just now", the bug is client-side.

## Additions (v3, 2026-12-08): digest, breaking, radio audio

Optional server env (in server/.env, never committed): `OPENAI_API_KEY`. Everything below must work without it (deterministic fallback), and get better with it.

- `GET /v1/digest?ids=a,b` → `{ generatedAt, windowHours: 24, source: 'llm' | 'rules', bullets: { text: string, newsIds: string[] }[], breaking: Breaking[], attribution }`
  - Input = news from the last 24 h for the ids (or general market news if no ids) + their CoinGecko market data.
  - With OPENAI_API_KEY: summarize ONLY the supplied headlines into 3 plain-English bullets (≤ 20 words each), each bullet citing the newsIds it came from; prompt must forbid adding facts, numbers or advice not present in the input. Model from env `OPENAI_SUMMARY_MODEL` (default `gpt-4o-mini`). Validate the model output (JSON shape, every newsId exists); on any failure use the rules fallback.
  - Rules fallback: up to 3 bullets = the most recent distinct headlines (one per asset first), text = the headline itself, trimmed.
  - Cache 30 min per ids set.
- `Breaking = { assetId: string, symbol: string, kind: 'move', changePct: number, windowHours: 1 | 24, headline: NewsItem | null }`
  - Objective rule, no keyword guessing: an asset is breaking if |change over the last 1 h| ≥ 3% (from the 1D chart points) or |change24hPct| ≥ 7%. Attach that asset's newest headline from the last 24 h if any. Sorted by |changePct| desc, max 3.

## Server notes (v3)
- Digest: bullets cached 30 min per ids set (`source` 'llm' only if `OPENAI_API_KEY` is set and output validates, else 'rules'); `breaking` is recomputed on every request from the cached 1D chart (60 s) and markets data. If the requested assets have no headline in the last 24 h, the digest falls back to general market news (those bullets are not asset-specific). CoinGecko has little fresh news for xStocks (e.g. tesla-xstock newest item was Nov 2025), so `breaking[].headline` is usually null.
- LLM path uses OpenAI Responses API (`POST /v1/responses`, `text.format` json_schema strict, `store:false`) with `OPENAI_SUMMARY_MODEL` (default `gpt-4o-mini`). Output is rejected (-> rules) on bad shape, unknown newsId, >20 words, or a number not present in the supplied headlines/market lines.
- OpenAI TTS (`gpt-4o-mini-tts`) is no longer reachable: speech is Workers AI Aura-2 (default) or DeepInfra Kokoro. WARNING from OpenAI docs: `gpt-4o-mini-tts` and `gpt-4o-mini` (the default summary model) are deprecated and shut down 2027-01-06 / 2027-01-14; the migration target for TTS is the Realtime API (`gpt-realtime-2.1-mini`), not this endpoint. OpenAI usage policy also requires telling users the voice is AI-generated.

## Server notes (v3, provider update; supersedes the OpenAI-only notes above)
- Provider switch (`pickProvider` in `server/src/lib.ts`): an OpenAI-compatible router (`LLM_BASE_URL` + `LLM_API_KEY`) first, then `DEEPINFRA_API_KEY`, then `OPENAI_API_KEY`, then Workers AI, then the rules digest. All use the OpenAI-style `{base}/chat/completions` in JSON mode.
- DeepInfra (default): base `https://api.deepinfra.com/v1/openai`; summary model `meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo` (present in DeepInfra's public `/v1/openai/models` list, $0.02 in / $0.04 out per 1M tokens), override `SUMMARY_MODEL`; TTS `hexgrad/Kokoro-82M` (about $0.99 per 1M characters), voice `af_heart` (listed in the model's voice presets), override `KOKORO_VOICE`. Docs: https://deepinfra.com/hexgrad/Kokoro-82M/api (OpenAI tab: `POST /v1/openai/audio/speech`), https://deepinfra.com/docs/openai_api, https://docs.deepinfra.com/chat/structured-outputs.md.
- OpenAI (secondary, digest only): `gpt-4o-mini`. Its TTS (`gpt-4o-mini-tts`) is not used. Docs: https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create and the chat completions reference. Both OpenAI models are deprecated (2027-01-06 / 2027-01-14).
- JSON mode (`response_format: {type: 'json_object'}`) is used instead of `json_schema` because it is supported by more models; the schema is described in the prompt and the output is validated strictly in code.
- The TTS cache key includes model, voice and text. Not verified live: no DeepInfra/OpenAI key was available to the server at test time (digest = rules, audio = 404); both provider paths are tested with mocked fetch only.

## Server notes (v3, relevance + RPC)
- Digest relevance: items are ranked by `rankRelevant` (lib.ts): asset-tagged items and headlines matching curated names/tickers, tokenized stocks/RWA, stock market, Fed/rates/inflation, Wall Street, gold, Treasuries etc. come first (newest first); generic items are only added to reach 3 bullets. Generic news fetch is now 20 items. The LLM gets the same ranked list (top 15) and is told the audience holds tokenized US stocks, gold and T-bills. Matching is keyword-based on the title, so crypto headlines that mention "stocks" can still pass.
- `/v1/portfolio/:wallet` is blocked by the public Solana RPC from the Worker runtime (and from some IPs). The app reads holdings on-device now; if the endpoint is ever used in production, set `SOLANA_RPC_URL` to a private RPC (e.g. Helius).

## Server notes (brief v4: spoken script)
- `/v1/brief` segment order: Intro, Breaking (only if `/v1/digest` returns breaking for the same ids), Headlines (the same 3 bullets `/v1/digest` returns for the same ids), one segment per asset (label = symbol), Weekend Tape (Sat-Tue), Outro. `ids` omitted = first 3 curated assets, intro says "with today's 3 top picks"; explicit ids say "for your N holdings".
- Speech formatting (`lib.ts`): amounts >= 100 dollars are spoken as "about 133 dollars", below that "4 dollars and 20 cents"; changes as "down 10.3 percent"; first mention of an asset is "Nvidia's token, NVDAx,", later just "Nvidia". Headlines are cleaned (all-caps source prefixes and "(TICKER)" removed, emoji/URLs dropped, "$58M" -> "58 million dollars", "%" -> "percent", long all-caps words -> normal case, cut at 20 words) but facts are verbatim. Asset headlines older than 2 days get "from last week" / "from November" / "from November 2025".
- Because the Headlines segment reuses the digest, it inherits the digest's 30 min cache. When fewer than 3 relevant headlines exist, the third can still be generic crypto news (top-up rule), and rules-digest bullets are cut at 20 words so the last one can end abruptly.

## Additions (v5, 2026-12-08): selectable Radio voices

User-approved voice list (order = display order):
| id | label | provider | model / voice |
|---|---|---|---|
| `aura2:iris` (default) | Iris | Cloudflare Workers AI | `@cf/deepgram/aura-2-en`, speaker `iris` |
| `aura2:hermes` | Hermes | Cloudflare Workers AI | `@cf/deepgram/aura-2-en`, speaker `hermes` |
| `aura2:thalia` | Thalia | Cloudflare Workers AI | `@cf/deepgram/aura-2-en`, speaker `thalia` |
| `kokoro:af_heart` | Heart | DeepInfra (Kokoro-82M) | voice `af_heart` |
| `kokoro:am_echo` | Echo | DeepInfra (Kokoro-82M) | voice `am_echo` |
| `device` | On-device (offline) | the phone | expo-speech, best installed voice |

- `GET /v1/voices` → `{ voices: { id, label, provider, description, available: boolean }[], defaultId }`. `available` = the provider is configured (Workers AI binding present; DeepInfra key present). `device` is always available and is not synthesized by the server.
- `GET /v1/brief/line?…&voice=<id>` → `audio/mpeg`. Unknown/unavailable voice → 404 `voice_unavailable`; provider error or quota exhausted → 503 `tts_failed` (the app then falls back to on-device speech). Cache per (voice, text hash) 24 h.
- `GET /v1/voices/:id/preview` → `audio/mpeg` of a fixed short line ("Hi, I'm Otto! Good morning. Here's a quick look at your markets today."), cached 30 days.
- Workers AI is reached through the `AI` binding (wrangler.toml `[ai] binding = "AI"`); free plan = 10,000 neurons/day shared, so caching matters.

## Server notes (v5: voices)
- Voice ids/availability live in `server/src/lib.ts` (`VOICES`). Aura voices need the `AI` binding (`[ai] binding = "AI"`, `remote = true`); Kokoro voices need `DEEPINFRA_API_KEY`; `device` is never synthesized by the server (404 `voice_unavailable` on audio/preview).
- Errors: unknown/unavailable voice -> 404 `voice_unavailable`; provider error or quota exhausted -> 503 `tts_failed`. The old `tts_unavailable` 404 and 502 are gone. Default voice `aura2:iris`.
- Aura-2 limit is 2000 characters per request (Deepgram docs); the brief text is packed by whole segments into chunks of at most 1900 characters, one `AI.run` per chunk, MP3 bytes concatenated. A normal brief (about 1.4k characters) is one call.
- Neuron-saving: MP3 cached per (voice, text hash) for 24 h (previews 30 days); synthesis only on a cache miss; no calls for unavailable voices; sequential chunks stop on the first failure; responses carry `x-tts-cache: HIT|MISS`. Brief text includes rounded prices/percentages, so a price move that changes a spoken number creates a new cache entry.
- Digest summary order: DeepInfra, OpenAI, then Workers AI `@cf/meta/llama-3.1-8b-instruct` (listed as JSON-mode capable in the Workers AI docs; `response_format: json_schema`), then the rules fallback. Same strict validation. When the free neuron quota is exhausted the digest silently falls back to rules.
- Free plan = 10,000 neurons/day shared by TTS and the digest summary; once exhausted, audio returns 503 `tts_failed` until 00:00 UTC.

## Cost limits (2026-12-11)
- No route speaks caller text: Radio lines come from `/v1/brief/line` (server-written lines only), previews speak a fixed line, Call replies are synthesized by `POST /v1/call` and replayed by hash. `/v1/tts`, `/v1/brief/audio` and `/v1/weekend-tape` are removed.
- `ids` is normalized everywhere: known universe ids only, deduped, sorted, at most 10. Every cache key is built from that list.
- News is stored in KV (`news:v1`) by the cron every 15 minutes (minute 7, 22, 37, 52): the general list plus the 10 curated assets, with article pictures reused from the last round. Requests read it (per data center cache `news2:<id>`, 10 min) and call CoinGecko only for other assets or when the store is over 30 minutes old; onchain prices are cached per mint (10 s). CoinGecko calls are bounded by the universe size, not by how many id sets callers send.
- `RL_AI` (30/min per IP) is spent once per request, only when the request pays for AI: every `POST /v1/call`, and a digest/brief build or a TTS synthesis on a cache miss. Cache hits only count against `RL_API` (120/min).
- `/v1/portfolio/:wallet?fresh=1` reads the chain at most every 5 s per wallet.
- KV writes (free plan 1,000/day): the cron writes last-known-good markets/prices/multipliers every 15 min (288/day), the universe is written when it is refetched (every 6 h), the default brief and the hour mark once an hour (48/day), and pre-voiced lines only when KV lacks that clip (about 150-480/day). About 500 typical, under 850 worst case.
