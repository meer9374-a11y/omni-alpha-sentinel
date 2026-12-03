# OmniAlphaSentinel — Reactive Omni (1s CometBFT) × AI Liquidity & Wash-Trade Guard

**DoraHacks Reactive Omni Buildathon (`$5,500 USD` Pool — Track 3: Reactive Meets AI & Track 1: Every Second Counts)**

## Problem
On legacy ~7-second reactive networks, liquidity drains, DEX wash-trade traps, and concentrated LP impermanent-loss spikes execute faster than cross-chain defensive callbacks can land. **Reactive Omni's ~1-second CometBFT finality** unlocks sub-second automated DeFi defense when paired with live AI risk intelligence.

## Architecture
1. **AI Telemetry Layer (`AlphaPulse-402`):** Live production x402 / Remote MCP quantitative AI node (`https://alphapulse-402.vercel.app`) scores DEX wash-trade probability and 24h concentrated-liquidity impermanent loss in real time.
2. **Reactive Omni Sentinel (`contracts/OmniAlphaSentinel.sol`):** Subscribes to Base Sepolia `PoolTelemetry` events and runs deterministic threshold checks (`reserveDropBps >= 750`, `washScore >= 70`, `il24hBps >= 450`) using **`block.timestamp` cooldowns** (strictly compliant with Base Sepolia's 200ms block cadence—never block counts).
3. **Destination Callback Receiver (`contracts/AlphaGuardCallbackReceiver.sol`):** Executes cross-chain protective actions (`EMERGENCY_LP_EXIT`, `BLOCK_WASH_ENTRY`, `REBALANCE_CL_LP`) on Base Sepolia with ~1s end-to-end latency.

## Local Verification (Zero External Dependencies, Node 22+)
```bash
node --test agent/test_omni_sentinel.mjs
```
