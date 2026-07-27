# Orbit Catch

A small onchain arcade game on Base. Choose one of four orbital sectors and
try to catch the signal selected by the contract. Each wallet gets five plays
per UTC day.

## Setup

1. Deploy `contracts/OrbitCatch.sol` on Base Mainnet.
2. Add the deployed address to `src/config/contract.ts`.
3. Replace `bc_replace_me` in `src/config/wagmi.ts`.
4. Add the Base App verification meta tag to `index.html`.
5. Run `npm install` and `npm run build`.

No token, prize, wager, or application fee. Players only pay Base network gas.
