# PIXBIT

Explore crypto markets through pixel art, discover Solana tokens, and turn a token's market snapshot into editable artwork.

## Run locally

Use Node.js 24 and npm. Run `npm ci`, copy `.env.example` to `.env.local`, then set `COINGECKO_PRO_API_KEY` locally and run `npm run dev`. Open http://localhost:3000/market. The CoinGecko key is server-side only. The optional Supabase URL and publishable key enable the shared read-only board. Leave Turnstile unset for this release.

## What we built from December 1, 2026

- **Before the hackathon:** Pixel Studio and Studio Pro supported drawing, layers, selection, transforms, local drafts, and PNG export.
- **Hackathon additions:** Pixel Market and Galaxy visualize market caps. Solana Long Tail and the Solana treemap surface trending pools and open mint-specific token worlds. Each world generates an editable template from its market snapshot and reuses Studio Pro. Optional shared boards display published state in read-only mode.
- **Release limits:** Artwork drafts stay in IndexedDB on the current browser and device. A token-world URL identifies the mint and opens the world independently of the sender's edits. Public collaborative placement remains gated. The app offers market discovery and artwork creation. Wallet and transaction flows are outside this release.

## How CoinGecko API is used

CoinGecko Pro supplies global USD markets, Solana trending pools and token details. Market cap determines tile or planet area. Tokens with missing caps remain discoverable separately. Decorative scenery conveys no historical price series. Server-side requests are cached and can fall back to a labeled stale snapshot during upstream failures. [Powered by CoinGecko API](https://www.coingecko.com/en/api/)

## How Solana is used

The app reads Solana on-chain DEX pool and token data through CoinGecko's on-chain endpoints, powered by GeckoTerminal. A Solana mint identifies each world and separates its local drafts. The Long Tail filter uses reported liquidity below $1 million as a PIXBIT discovery heuristic. [GeckoTerminal](https://www.geckoterminal.com)

## Screenshots

![Pixel Market desktop treemap with token details](docs/hackathon/images/pixel-market-desktop.png)

![Pixel Market mobile treemap](docs/hackathon/images/pixel-market-mobile.png)

## Release and QA

Use `npm run build` for the standard Turbopack production build, then `npm start`. Release validation on the `524c1fd` checkpoint with the Token World attribution test updated passed **114/114** Edge regressions against the local production build with live CoinGecko data. TypeScript and ESLint also passed. An alternate `next build --webpack` attempt failed while prerendering `/_global-error`. The cause remains unverified.

Complimentary CoinGecko Analyst access ends **December 31, 2026**. Continued live data requires valid API access after expiry. [Official hackathon access terms](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/)

[Project description, architecture, deployment checklist and demo script](docs/hackathon/release.md)

## Brand roadmap

PIXBIT PRO is the professional pixel editor. The official slogan is “WE BUILD WORLDS, ONE PIXEL AT A TIME.”

The future domain is `pixbit.io`. After registration and owner approval, plan DNS and HTTPS, verify production URLs and authentication callbacks, and update canonical URLs and redirects.

Community: [X](https://x.com/pixbitio), [Telegram](https://t.me/pixbitio), [email](mailto:pixbitworlds@gmail.com).
