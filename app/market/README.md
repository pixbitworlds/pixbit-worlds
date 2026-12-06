# Market World discovery

“Long-tail” is a PIXBIT WORLDS discovery heuristic. CoinGecko provides the pool liquidity and trending rank. The classification belongs to PIXBIT WORLDS.

By default, a trending pool qualifies when its reported liquidity is strictly below $1 million USD. Pools with missing liquidity or liquidity equal to the cutoff are excluded from the long-tail filter. The default sort shows qualifying pools first and uses trending rank within each group.

To tune the cutoff, edit the `longTailLimit` constant in [pixel-art.ts](pixel-art.ts). Update the filter label and explanatory copy in [pool-map.tsx](pool-map.tsx) and the boundary expectations in [market-world.spec.ts](../../tests/market-world.spec.ts) to match. This setting applies to the pools in the current trending snapshot.

## Market Mode

The treemap uses the existing Solana trending-pools snapshot. A tile represents one base-token mint and uses the first matching pool by CoinGecko trending rank with a positive, finite `market_cap_usd`. The map uses proportional areas and stable mint tie-breaking. Sorting changes directory order. Filtering changes the set of weighted tokens. Missing, zero, and invalid market caps stay in unweighted discovery. FDV is excluded. The pool directory provides full-size controls for tokens with tiny tiles and for additional pools of the same mint.

Set `PLAYWRIGHT_LIVE_MARKET=1` when running the regression suite against a working CoinGecko feed to include the live browser cases. Geometry and normalization tests run independently of live API access.

## PIXBIT Galaxy

`/market` opens Pixel Market. Its treemap uses positive market caps for card area. Every shown coin is available in the directory, and the pixel landscapes are decorative. `/market?scope=galaxy` opens Global Galaxy. Both views use the same cached CoinGecko Pro `/coins/markets` page of up to 200 USD market records and offer 10, 25, or 50 coins, defaulting to 10. Galaxy search covers the cached snapshot. Selecting a coin ranked below the first 50 uses the final display slot. The route shares the existing 60-second cache, 15-minute stale fallback, request timeout, and upstream rate-limit handling.

`/market?scope=solana` uses the existing Solana pool snapshot, filters to Long Tail pools, and plots one entry per base mint. `/market?scope=treemap` opens the existing pool treemap. Global coin data and Solana pool data are kept separate.

Galaxy lays out eligible coins once for the snapshot. Radius is proportional to the square root of market cap, and deterministic placement keeps the disks apart. Missing or invalid caps are available through search and the unplotted list. Orbit guides and paths are decorative. Only supported Solana mint links open token worlds. The canvas redraws on changes or while Auto Orbit is active, and pauses when the document is hidden.

## Market to Art

- Artwork edits are stored in IndexedDB on the current browser and device. Each mint and canvas size has its own draft. Pixel Studio and Studio Pro retain their existing shared drafts.
- A shareable URL identifies a token world by its Solana mint. Edits stay with the local draft, and PNG export lets you share the artwork.
- Real-time multiplayer remains unimplemented. Shared editing requires a persistent service with access controls and abuse protection.
- Mobile browser emulation passed. Physical mobile device testing is pending.
