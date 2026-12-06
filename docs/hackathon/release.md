# Long Tail Consumer Apps submission

## Project description

PIXBIT WORLDS gives crypto-curious users a visual way to explore markets and discover Solana assets. Browse a market-cap-weighted treemap or a pixel-art galaxy, then use Solana Long Tail to find trending pools with lower liquidity. Open a token world by mint, customize a market-inspired template in Studio Pro, and export a PNG. The hackathon work connects live CoinGecko and Solana market discovery to the existing pixel editor. Studio drafts remain local and shared boards are read-only.

## Architecture

- **Data:** Next.js server routes fetch CoinGecko Pro `/coins/markets`, `/onchain/networks/solana/trending_pools`, and `/onchain/networks/solana/tokens/{mint}`. A server-only key, request timeouts, rate-limit handling, a 60-second snapshot cache, and a 15-minute stale fallback protect market requests. The cache is process-local.
- **Market:** Pixel Market and Galaxy use the global feed. Solana Long Tail and Solana Treemap use separate pool data. The market-cap layouts use available positive market cap values. FDV is excluded from weighting.
- **Worlds:** Next.js resolves token-world routes by Solana mint. Studio Pro edits the generated template and stores its draft in browser IndexedDB, keyed separately from the regular editor. PNG export shares the finished art.
- **Shared boards:** Supabase snapshots and Realtime support read-only viewing. Public placement stays disabled. See the [mandatory write-path release gates](../../supabase/README.md).

## Deployment checklist

Local release validation passed **114/114** Edge regressions on the Turbopack production build with live CoinGecko data. The five targeted Token World and shared-board tests passed. A separate browser check confirmed a live token price and disabled placement without sending signup or placement requests. The hosted smoke test remains pending.

- [ ] Verify attribution on the deployed site. Pixel Market and Global Galaxy link to CoinGecko API. Solana Long Tail, Solana Treemap and token worlds link to GeckoTerminal. [Official attribution guide](https://brand.coingecko.com/resources/attribution-guide)
- [ ] After approval, use a Node.js host that supports server-rendered Next.js. Install from the lockfile with `npm ci`, build with `npm run build` and serve with `npm start`. The alternate webpack build failed at `/_global-error`. Use the verified Turbopack path.
- [ ] Set the CoinGecko Pro key in the host's server environment. Add the existing public Supabase URL and publishable key only if the read-only board is included. Leave Turnstile unset, verify placement stays disabled, and avoid database changes.
- [ ] Smoke-test the public URL on desktop and mobile. Check live market data, attribution placement, token-world navigation, local drawing, PNG export, and disabled placement. Confirm no credential appears in client bundles or page responses.
- [ ] Verify the public GitHub URL and review published history and assets for secrets. Submit the live URL, repository URL, and a video link that works without sign-in.
- [ ] Confirm API access beyond December 31, 2026 before promising ongoing live data. Without valid access, the fallback is temporary and the market experience can become unavailable.

## Demo script (2 minutes 30 seconds)

| Time | Screen and narration |
| --- | --- |
| 0:00–0:25 | **Pixel Market.** “PIXBIT WORLDS turns market discovery into a creative activity. Tile area follows reported market cap. Select a coin to see its price and daily change.” |
| 0:25–0:45 | **Galaxy.** “The same CoinGecko data becomes a pixel galaxy. Search for a coin or browse 10, 25, or 50 at a time.” |
| 0:45–1:15 | **Solana Long Tail.** “This view uses trending Solana DEX pools from CoinGecko's on-chain API. We surface pools under our liquidity cutoff and identify worlds by mint address.” |
| 1:15–2:00 | **Token world.** “Open a world, then use the existing Studio Pro tools to change its market-inspired template. The draft is saved in this browser. Export a PNG to share the result.” |
| 2:00–2:30 | **Shared board and wrap.** “Anyone with the world link can open that token's world. Shared boards are read-only in this release. The hackathon work connects Solana discovery to a creative experience you can try without a wallet.” |
