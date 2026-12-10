# PIXBIT

Explore crypto markets through pixel art, discover Solana tokens, and turn a token's market snapshot into editable artwork.

## Run locally

Use Node.js 24 and npm.

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local`.
3. Set `COINGECKO_PRO_API_KEY` for live market data. The key stays on the server. Without it, market snapshots stay unavailable.
4. Optionally set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the read-only shared board. Leave `NEXT_PUBLIC_TURNSTILE_SITE_KEY` unset for this release.
5. Run `npm run dev` and open http://localhost:3000/market.

For a production build, run `npm run build`, then `npm start`.

## What we built from December 1, 2026

- **Before the hackathon:** Pixel Studio and Studio Pro supported drawing, layers, selection, transforms, local drafts, and PNG export.
- **Hackathon additions:** Pixel Market and Galaxy visualize market caps. Solana Long Tail and the Solana treemap surface trending pools and open mint-specific token worlds. Each world generates an editable template from its market snapshot and reuses Studio Pro. Optional shared boards display published state in read-only mode.
- **Release limits:** Artwork drafts stay in IndexedDB on the current browser and device. A token-world URL identifies the mint and opens the world independently of the sender's edits. Public collaborative placement remains gated. The app offers market discovery and artwork creation. Wallet and transaction flows are outside this release.

## How CoinGecko API is used

The server calls CoinGecko Pro with `COINGECKO_PRO_API_KEY`. The browser does not receive the key. The current calls are:

- `GET /api/v3/coins/markets` for the global USD market list used by Pixel Market and Galaxy.
- `GET /api/v3/global` for the global market summary.
- `GET /api/v3/onchain/networks/solana/trending_pools` for Solana trending DEX pools.
- `GET /api/v3/onchain/networks/solana/tokens/{mint}` for one token world's market snapshot.

Reported market cap sets tile or planet area. Tokens without a usable market cap stay discoverable and are not given a weight. Decorative scenery is not a price history. A successful response is fresh for 60 seconds and can be labeled stale for up to 15 minutes when a later request fails. [Powered by CoinGecko API](https://www.coingecko.com/en/api/)

## How Solana is used

Solana support is read-only market discovery. There is no wallet connection and no transaction. Pool and token data come from the CoinGecko on-chain endpoints above, powered by GeckoTerminal. A Solana mint identifies a token world and keeps its browser draft separate. Solana Long Tail highlights trending pools whose reported liquidity is below $1 million. [GeckoTerminal](https://www.geckoterminal.com)

## Screenshots

![Pixel Market desktop treemap with token details](docs/hackathon/images/pixel-market-desktop.png)

![Pixel Market mobile treemap](docs/hackathon/images/pixel-market-mobile.png)

## Release and QA

Use `npm run build` for the standard Turbopack production build, then `npm start`. The **114/114** Edge regression result belongs only to the older `524c1fd` checkpoint, after the Token World attribution test was updated. It is not a result for the current branch tip. That checkpoint was a local production build with live CoinGecko data, and TypeScript and ESLint also passed there. An alternate `next build --webpack` attempt at that checkpoint failed while prerendering `/_global-error`. The cause remains unverified. This README does not record a newer regression count.

Complimentary CoinGecko Analyst access ends **December 31, 2026**. Continued live data requires valid API access after expiry. [Official hackathon access terms](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/)

[Project description, architecture, deployment checklist and demo script](docs/hackathon/release.md)

## Brand roadmap

PIXBIT PRO is the professional pixel editor. The official slogan is “WE BUILD WORLDS, ONE PIXEL AT A TIME.”

The future domain is `pixbit.io`. After registration and owner approval, plan DNS and HTTPS, verify production URLs and authentication callbacks, and update canonical URLs and redirects.

Community: [X](https://x.com/pixbitio), [Telegram](https://t.me/pixbitio), [email](mailto:pixbitworlds@gmail.com).
