# Signal data workflow

The Signal page ships with a dated snapshot of the five leading models on OpenRouter's daily public rankings and a calculator using published standard text rates. The initial chart transcribes rounded figures from the source. Subsequent authenticated refreshes use the source's integer token counts and model identifiers.

Run `node tools/refresh-signal.mjs ../signal-history` from the repository root with Node 20+ and an OpenRouter API key supplied through the runner's `OPENROUTER_API_KEY` environment variable. The key stays in the runner. The fixed HTTPS endpoint returns the most recent completed UTC day requested. A successful run atomically replaces the chart in the local Signal page. Failed retrieval or validation leaves the prior page in place. Review the diff before publishing.

The optional history directory receives a dated, content-addressed JSON snapshot. To produce a deterministic Swarm data brief, run `node tools/signal-brief.mjs previous-snapshot.json current-snapshot.json` for two consecutive days. The brief ranks absolute changes among models present on both dates. The full snapshots retain the other rows and source timestamps.

Rankings describe traffic through OpenRouter. Credit OpenRouter and retain its CC BY 4.0 attribution when republishing. Check [dataset documentation](https://openrouter.ai/docs/api/api-reference/datasets/daily-token-totals-for-top-50-models) for account quotas. Pricing is maintained separately from usage. Review the provider's current terms, rates, units and context thresholds before editing a calculator row. The calculator excludes tool calls, cache charges and discounts.

Run `node --test tools/signal.test.mjs` to verify ranking validation and daily comparisons. No scheduler is enabled by the prototype.
