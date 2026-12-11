# AI models

Which models Oto uses, what each one does, and how to change them. All AI runs in the Cloudflare Worker
(`server/`); the phone never holds a model key.

## At a glance

| Feature | Model | Where it is set |
| --- | --- | --- |
| TL;DR digest (news to 3 bullets) | Your LLM (`LLM_MODEL`, default `glm-5.3-flash`) | `LLM_*` secrets |
| Call Otto replies | Same LLM, or `CALL_MODEL` if set | `CALL_MODEL` secret |
| Call speech-to-text | `@cf/openai/whisper-large-v3-turbo` (Workers AI) | `CALL_STT_MODEL` in `server/src/lib.ts` |
| Morning Radio and Call voices | `@cf/deepgram/aura-2-en` (Workers AI): Iris, Hermes, Thalia | `VOICES` in `server/src/lib.ts` |
| Fallback summary (no LLM key) | `@cf/meta/llama-4-scout-17b-16e-instruct` (Workers AI) | `SUMMARY_AI_MODEL` in `server/src/lib.ts` |
| Offline voice | The phone's own TTS (expo-speech) | `app/lib/voice.ts` |

The Morning Radio script itself is **not** written by a model: `buildBrief` in `server/src/lib.ts` builds it from
prices, news and the digest with fixed wording, so numbers are always exact. Only the digest bullets inside it come
from the LLM.

## How the chat model is picked

`pickProvider` (`server/src/lib.ts`) takes the first one that is configured:

1. **Any OpenAI-compatible endpoint**: `LLM_BASE_URL` + `LLM_API_KEY`, model `LLM_MODEL`. This is what production
   uses (GLM through a router).
2. **DeepInfra**: `DEEPINFRA_API_KEY`, model `SUMMARY_MODEL` (default Llama 3.1 8B Turbo). Also unlocks the Kokoro
   voices (Heart, Echo).
3. **OpenAI**: `OPENAI_API_KEY`, model `SUMMARY_MODEL` (default `gpt-4o-mini`).
4. **None of the above**: the digest uses Workers AI Llama 4 Scout (free tier), and if that fails too, a
   rule-based digest of the top headlines. Call uses Workers AI Llama 4 Scout.

The response's `source` field says which path ran: `GET /v1/digest` returns `"source": "llm"` or `"rules"`.

## Changing a model

All of these are Worker secrets (`wrangler secret put NAME` in `server/`) or lines in `server/.env` for local dev.

```bash
# Use a different model on the same endpoint
pnpm exec wrangler secret put LLM_MODEL          # e.g. glm-5.3-flash

# Point at another OpenAI-compatible provider (OpenRouter, Together, Groq, a self-hosted vLLM, ...)
pnpm exec wrangler secret put LLM_BASE_URL       # base URL that ends before /chat/completions
pnpm exec wrangler secret put LLM_API_KEY

# A faster model only for Call (lower latency on a live call)
pnpm exec wrangler secret put CALL_MODEL         # a model id on the same endpoint, or: workers-ai
```

Secrets apply right away; no redeploy is needed. Cached results still show for up to 30 minutes (digest and brief
are cached per asset set), so test with a new `?ids=` or wait.

To upload everything from the local env file at once: `pnpm exec wrangler secret bulk .env`.

## What a model must handle

Before switching, check the model can do these, because the code relies on them:

- **Digest**: returns strict JSON `{ "bullets": [{ "text", "newsIds" }] }` at temperature 0.2, max 500 tokens.
  `validateDigest` rejects the whole answer if it has more than 3 bullets, a bullet over 20 words, an unknown
  news id, or a number that is not in the input; the rule-based digest is shown instead.
- **Call**: short spoken answers (system prompt `CALL_SYSTEM`: at most 2 sentences, under 40 words), max 160
  tokens, temperature 0.4, the last 6 turns of history. `cleanReply` strips markdown and keeps 3 sentences.
- **Guardrails** live in the prompt: facts only from today's context, never buy / sell / hold advice, never price
  predictions. A model that ignores system prompts is not a fit; the server tests in `server/test` check the
  prompt and the cleaning, not the model.

## Latency and cost

Measured on the deployed Worker:

| Request | Typical time |
| --- | --- |
| Call, typed question | ~4 s |
| Call, voice question (Whisper + LLM + Aura-2 audio) | ~9 s |
| Digest, uncached | ~4 s (then cached 30 min) |

Workers AI (Whisper, Aura-2, Llama 4 Scout) bills against the Cloudflare account's Workers AI allowance. Voice MP3s
are cached by text and voice, so the same brief is only synthesized once. AI routes are rate limited to 30 requests
per minute per IP (`RL_AI` in `wrangler.toml`).

## Adding a voice

Add an entry to `VOICES` in `server/src/lib.ts`:

```ts
{ id: 'aura2:luna', label: 'Luna', provider: 'workers-ai', description: 'Aura-2 voice (Cloudflare Workers AI)', speaker: 'luna' },
```

`speaker` must be an Aura-2 English speaker name. It appears in `GET /v1/voices` and on the app's Voices screen
with a preview; no app change is needed.
