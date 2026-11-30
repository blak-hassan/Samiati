# OpenRouter free AI for local testing

Set these variables in the development Convex deployment:

```dotenv
SAMIATI_TEXT_PROVIDER=openrouter
OPENROUTER_API_KEY=<set privately in Convex Dashboard>
SAMIATI_OPENROUTER_MODEL=openrouter/free
```

`openrouter/free` selects an available free model. Alternatively use a specific
model ID ending in `:free`. The server rejects paid model IDs and never falls
back to OpenAI, Hugging Face, or a paid OpenRouter route. Free routing may
change models between requests; language quality and latency can vary.

Existing managed-generation authentication, account allowlist, language policy,
rate controls, and daily reservation budget remain required. The reservation
budget is an admission control even when inference is free; see
`docs/openai-development.md` for the existing settings. Legacy AI endpoints,
voice, and recurring Discover workers have separate configuration.

The key belongs in Convex, never in a `NEXT_PUBLIC_` variable. Deploy with
`npx convex dev --once`. Sign in to the allowed account, open Discover, select
a story, and use Ask Samiati. Saved stories require sign-in as well.

To populate an empty development feed once, run these in order:

```powershell
npx convex run discover/process:fetchAndStore
npx convex run discover/process:processRawItems
npx convex run discover/process:clusterItems
npx convex run discover/enrich:enrichClusters
npx convex run discover/enrich:computeTrendScores
```

The current enrichment step derives briefs from publisher descriptions and
does not call an AI provider. These commands do not enable recurring workers.
Free model requests remain subject to OpenRouter's daily and per-minute limits;
HTTP 429 is returned safely without automatic retry.

Official references:
- https://openrouter.ai/openrouter/free
- https://openrouter.ai/docs/api-reference/limits
- https://openrouter.ai/docs/api-reference/chat-completion
