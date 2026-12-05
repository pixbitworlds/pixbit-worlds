# Market World discovery

“Long-tail” is a PIXBIT WORLDS discovery heuristic. CoinGecko provides the pool liquidity and trending rank. The classification belongs to PIXBIT WORLDS.

By default, a trending pool qualifies when its reported liquidity is strictly below $1 million USD. Pools with missing liquidity or liquidity equal to the cutoff are excluded from the long-tail filter. The default sort shows qualifying pools first and uses trending rank within each group.

To tune the cutoff, edit the `longTailLimit` constant in [pixel-art.ts](pixel-art.ts). Update the filter label and explanatory copy in [pool-map.tsx](pool-map.tsx) and the boundary expectations in [market-world.spec.ts](../../tests/market-world.spec.ts) to match. This setting applies to the pools in the current trending snapshot.

## Market to Art

- Artwork edits are stored in IndexedDB on the current browser and device. Each mint and canvas size has its own draft. Pixel Studio and Studio Pro retain their existing shared drafts.
- A shareable URL identifies a token world by its Solana mint. Edits stay with the local draft, and PNG export lets you share the artwork.
- Real-time multiplayer remains unimplemented. Shared editing requires a persistent service with access controls and abuse protection.
- Mobile browser emulation passed. Physical mobile device testing is pending.
