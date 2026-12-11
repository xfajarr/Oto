# Mobile development

How to run, change and ship the Oto Android app. For the API contract see [API.md](API.md), for the visual
language see [DESIGN.md](DESIGN.md), for the AI models behind the backend see [MODELS.md](MODELS.md).

## What you need

- macOS or Linux, Node 20+, [pnpm](https://pnpm.io)
- Android Studio with the Android SDK and platform tools (`adb`). The SDK is expected at
  `~/Library/Android/sdk` unless `ANDROID_HOME` says otherwise.
- An Android phone with USB debugging on (a Seeker, or any Android phone), or an emulator
- A Solana wallet app on the phone (Seed Vault on Seeker, or Phantom / Solflare) to connect and buy

Oto runs in a **development build**, not Expo Go: Seeker Connect, Skia and the audio modules are native.

## First run

```bash
./dev.sh install                    # pnpm install for app and server
cp app/.env.example app/.env.local  # then set EXPO_PUBLIC_API_URL (see "Which backend")
./dev.sh build                      # builds and installs the dev client APK, once
./dev.sh                            # backend + Metro, connects the phone, opens the app
```

`./dev.sh build` is only needed again when native code changes: a new native package, a change to `app.json`
plugins, permissions or the app id. JavaScript changes reload over Metro.

## Which backend the app talks to

The app reads one variable, `EXPO_PUBLIC_API_URL`, at bundle time. Change it, then restart Metro (`r` is not enough).

| `EXPO_PUBLIC_API_URL` in `app/.env.local` | Use it when | Start with |
| --- | --- | --- |
| `http://localhost:8799` | Changing the server too | `./dev.sh` (backend + Metro) |
| `https://oto-api.pangotrade.xyz` | Only changing the app | `./dev.sh mobile` then `./dev.sh phone` |
| empty | No keys, offline demo | `./dev.sh mobile`; screens use the samples in `app/lib/fixtures.ts` |

`localhost` works on a USB phone because `./dev.sh phone` runs `adb reverse` for ports 8081 and 8799. On an
emulator or over Wi-Fi use your laptop's LAN IP instead (the backend listens on `0.0.0.0`).

Release builds read `app/.env.production`, which points at the deployed API.

Other optional variables:

- `EXPO_PUBLIC_RPC_URL`: Solana RPC the wallet uses to send transactions (default: public mainnet).
- `EXPO_PUBLIC_DEBUG_DELAY_MS`: adds latency to every API call to check loading states. Leave unset.

## Daily loop

```bash
./dev.sh            # everything; Ctrl+C stops all of it
```

In the Metro terminal: `r` reloads, `j` opens the debugger, `m` toggles the dev menu. If the phone was unplugged,
`./dev.sh phone` reconnects it and reopens the app.

Before committing:

```bash
cd app
pnpm exec tsc --noEmit
pnpm lint:check
pnpm test
```

## Where things live

```
app/app/                 Screens (expo-router: the file path is the route)
  (tabs)/index.tsx       Home: balance, TL;DR digest, Breaking, Morning Radio entry
  (tabs)/discover.tsx    Asset list
  (tabs)/news.tsx        News feed
  (tabs)/profile.tsx     Wallet, voices, about
  asset/[id].tsx         Asset detail: chart (Live to ALL), Otto's take, facts
  buy/[id].tsx           Buy with USDC via Jupiter
  radio.tsx              Morning Radio player
  call.tsx               Call Otto (voice Q&A)
  voices.tsx             Pick Otto's voice
  onboarding.tsx         First-run screens
app/components/          UI: ds.tsx and ui.tsx are the design-system pieces; PriceChart, Otter, Sheet, ...
app/lib/                 Data and logic, no UI
  api.ts                 Every backend call as a react-query hook (useAssets, usePrices, useDigest, callTurn, ...)
  fixtures.ts            Sample data used when no API URL is set
  jupiter.ts             Quote + swap transaction (Jupiter lite API, called from the phone)
  take.ts                "Otto's take" wording and chart ranges
  voice*.ts, voices.ts   On-device voice choice and server voices
app/constants/           theme.ts (colors, fonts), app-config.ts (cluster, wallet identity)
app/plugins/             Expo config plugin for release signing
```

Conventions:

- Data comes in through a hook in `lib/api.ts`, never a bare `fetch` in a screen. Add the route to
  `fixtures.ts` too so the sample mode keeps working.
- Colors and fonts come from `constants/theme.ts`. Only pressable elements get the 3D lip.
- No buy, sell or hold language anywhere in the app. Otto explains; the user decides.
- Storage keys are prefixed `oto.` (`oto.onboarded`, `oto.voice`, `oto.radioVoice`, `oto.activity`).

## Wallet and buying

The wallet connects through Seeker Connect (Mobile Wallet Adapter). `components/seeker-wallet-provider.tsx` keeps
the authorization in React state; `useSeekerWallet()` gives the account and signs and sends transactions.

Buying: `lib/jupiter.ts` gets a USDC quote, builds the swap transaction for the user's key, and the wallet signs
and sends it. Everything is **mainnet** (xStocks only exist there), so a test buy spends real USDC and needs a
little SOL for fees.

Holdings are read by the server (`GET /v1/portfolio/:wallet`), so the phone makes no RPC calls for balances.

## Voice

- **Morning Radio and Call** play MP3s the server makes with Cloudflare Workers AI voices. The user picks the
  voice on the Voices screen; the choice is stored as `oto.radioVoice`.
- **On-device** voice (expo-speech) is the offline fallback, and the voice the sample mode uses.
- **Call** records with expo-audio (needs the microphone permission), uploads the clip to `POST /v1/call`, then
  plays Otto's answer. See [MODELS.md](MODELS.md) for what happens on the server.

## Release APK

```bash
scripts/release-apk.sh v1.0.0   # tag must match "version" in app/app.json
```

Needs a clean working tree, `app/.env.production` with the `https://` API URL, and the upload keystore named by
`OTO_UPLOAD_STORE_FILE`, `OTO_UPLOAD_STORE_PASSWORD`, `OTO_UPLOAD_KEY_ALIAS` and `OTO_UPLOAD_KEY_PASSWORD` in
`~/.gradle/gradle.properties`. It refuses a debug-signed APK and publishes it as a GitHub release.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `SDK location not found` during build | `export ANDROID_HOME=~/Library/Android/sdk` (dev.sh sets it for you) |
| App shows sample data | `EXPO_PUBLIC_API_URL` is empty or Metro was not restarted after changing it |
| "Request failed" errors, or Call says it needs the Oto server | Backend not running, or `adb reverse` lost after replugging: `./dev.sh phone` |
| `Element type is invalid ... WrappedScreenComponent` | A screen file has no default export (or is empty) |
| Native module missing / crash on start after adding a package | Rebuild the dev client: `./dev.sh build` |
| Port 8081 or 8799 already in use | A previous run is still alive: `lsof -ti tcp:8081 \| xargs kill` |
| Wallet does not open | No wallet app on the phone, or it does not support Mobile Wallet Adapter |
| Gear button over the top-right corner | Expo dev tools; it is not in release builds |
