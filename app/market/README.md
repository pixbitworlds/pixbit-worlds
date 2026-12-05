# Market World discovery

“Long-tail” is a PIXBIT WORLDS discovery heuristic. CoinGecko provides the pool liquidity and trending rank. The classification belongs to PIXBIT WORLDS.

By default, a trending pool qualifies when its reported liquidity is strictly below $1 million USD. Pools with missing liquidity or liquidity equal to the cutoff are excluded from the long-tail filter. The default sort shows qualifying pools first and uses trending rank within each group.

To tune the cutoff, edit the `longTailLimit` constant in [pixel-art.ts](pixel-art.ts). Update the filter label and explanatory copy in [pool-map.tsx](pool-map.tsx) and the boundary expectations in [market-world.spec.ts](../../tests/market-world.spec.ts) to match. This setting applies to the pools in the current trending snapshot.
