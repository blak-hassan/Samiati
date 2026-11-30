# OpenAI development connection

Managed chat (including Discover's Ask Samiati handoff) uses the server-only
transport in `convex/lib/textInference.ts`. Choose a provider explicitly in the
development Convex deployment, not in browser environment variables:

```dotenv
SAMIATI_TEXT_PROVIDER=openai
OPENAI_API_KEY=<set privately in Convex Dashboard>
SAMIATI_OPENAI_MODEL=gpt-4.1-mini
```

The transport supports the GPT-4.1 family (including mini, nano and their
2025-04-14 snapshots). Other model families need a reviewed parameter adapter.
It uses OpenAI Chat Completions with `store: false`, bounded output, a 20-second
deadline, and no automatic retry or provider fallback. Hugging Face remains
available with `SAMIATI_TEXT_PROVIDER=huggingface` and the existing
`HUGGINGFACE_API_KEY` / `SAMIATI_CHAT_MODEL` settings.

Existing managed-generation controls still apply:

```dotenv
SAMIATI_ENABLE_TEXT_AI=true
SAMIATI_AI_ALLOWED_CLERK_IDS=<your signed-in Clerk user ID>
SAMIATI_TEXT_LANGUAGE_CODES=sw,ki,luo
SAMIATI_AI_DAILY_BUDGET_MICROUSD=1000000
SAMIATI_AI_RESERVATION_MICROUSD=100000
```

These example limits reserve $0.10 per attempt against a $1 daily application
budget. They are application admission controls, not an OpenAI billing cap.
Language codes enable testing; they do not certify model language quality.
Legacy AI and recurring Discover worker switches are separate.

Run `npx convex dev --once` to publish backend changes to development.
Use the existing Convex URL and Clerk credentials in `.env.local`; an empty
`NEXT_PUBLIC_CONVEX_URL` in `.env.development.local` overrides that URL and
causes Discover's disconnected screen. Restart `npm run dev` after changing
local environment files.

Test while signed in to the allowed account: open `/dashboard/discover`, search
for a story, open its original source, use Ask Samiati, then save the story.
The feed needs ingested publisher content independently of the AI connection.
An HTTP 429 from OpenAI can indicate rate or quota restrictions; check the
OpenAI project's usage and billing. A disabled Convex project must be restored
in its dashboard before live queries and actions can work.

Never put the key in a `NEXT_PUBLIC_` variable, a source file, or a commit.

References: https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create
and https://developers.openai.com/api/docs/models/gpt-4.1-mini
