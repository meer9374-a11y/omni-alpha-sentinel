# OmniAlpha Sentinel — Reactive Omni + AI DeFi Protection

**Built for the Reactive Omni Buildathon (`Reactive Meets AI` Track)**

`OmniAlpha Sentinel` is a cross-chain DeFi guardian that pairs **Reactive Omni (`requestCallbackV_1_0`, ~1-second CometBFT finality on Reactive Lasna)** with **AlphaPulse-402 AI telemetry** to automatically detect liquidity drains, wash-trading bursts, and concentrated LP impermanent loss, and execute on-chain protective callbacks (`EMERGENCY_LP_EXIT`, `BLOCK_WASH_ENTRY`, `REBALANCE_CL_LP`) without centralized keeper bots.

![OmniAlpha Sentinel Architecture](./omni_architecture.png)

## Live Testnet Deployments (Verified On-Chain)

| Component | Network | Chain ID | Address |
| --- | --- | --- | --- |
| `AlphaGuardCallbackReceiver` (Origin + Callback Receiver) | **Ethereum Sepolia** | `11155111` | `0x6079cC83461a99b3ec087218769e1f68cdcAf3CA` |
| `OmniAlphaSentinel` (Reactive Omni `requestCallbackV_1_0`) | **Reactive Lasna** | `5318007` | `0x2f803F383427B90C871FF356D7343d2e0a30E25d` |
| System Contract (Reactive Omni v1.0) | **Reactive Lasna** | `5318007` | `0x8888888888888888888888888888888888888888` |
| Callback Proxy | **Ethereum Sepolia** | `11155111` | `0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4` |

## Full Cross-Chain Loop Transaction Hashes (Verified End-to-End)

1. **Reactive Subscription Activated (Reactive Lasna):**
   - `0x3e28ceeb6d30e5211646805cf86a49089b89e3eed99d5437336bc34d6b53598e`
   - Explorer: https://lasna.reactscan.net/tx/0x3e28ceeb6d30e5211646805cf86a49089b89e3eed99d5437336bc34d6b53598e
2. **Origin Risk Event (`PoolTelemetry` on Ethereum Sepolia, block `12263696`):**
   - `0x5b4a3572079666c9a46cbdd9a76e896d76c3e72e95221a38ec933b1ddd13d1dd`
   - Explorer: https://sepolia.etherscan.io/tx/0x5b4a3572079666c9a46cbdd9a76e896d76c3e72e95221a38ec933b1ddd13d1dd
3. **Reactive Omni Execution (`react()` -> `SYSTEM.requestCallbackV_1_0` on Reactive Lasna, block `9862155`):**
   - `0x73d11f7b83fb3e5a774558b819ee355f2c08d05461a8f4b5be443fce7d4dca30`
   - Explorer: https://lasna.reactscan.net/tx/0x73d11f7b83fb3e5a774558b819ee355f2c08d05461a8f4b5be443fce7d4dca30
4. **Destination Protective Callback (`executeProtection` -> `PositionProtected` on Ethereum Sepolia, block `12263698`):**
   - `0xd301517cf57f653389f04dca6f653a1652584c25b583a1486abb17778b39401e`
   - Explorer: https://sepolia.etherscan.io/tx/0xd301517cf57f653389f04dca6f653a1652584c25b583a1486abb17778b39401e
   - **Measured On-Chain Full-Loop Latency:** `36s` (2 Sepolia blocks: `12263696 -> 12263698`), resulting state `poolStates[pool].paused = true`, `lastActionCode = 1 (EMERGENCY_LP_EXIT)`.

## Demo Video
- Direct MP4: https://raw.githubusercontent.com/meer9374-a11y/omni-alpha-sentinel/main/omni_alpha_sentinel_demo.mp4

## Key Design Highlights
- **Native Reactive Omni v1.0 Integration:** Uses `ISystemContract.requestCallbackV_1_0(CallbackConfiguration_V_1_0)` on `0x8888888888888888888888888888888888888888` instead of deprecated event-based callbacks.
- **Timestamp-Based Cooldowns (Sub-Second Chain Safe):** Uses `block.timestamp` rather than block counts, making cooldown enforcement safe across both 12s L1 chains and 200ms L2 chains (Base Sepolia / Unichain Sepolia).
- **AI Risk Oracle Bridge (`agent/omni_ai_bridge.mjs`):** Integrates live x402 AI telemetry (`https://alphapulse-402.vercel.app`) to score wash-trading, reserve drops, and 24h LP IL before publishing deterministic on-chain triggers.

## Quick Start & Tests
```bash
# Run unit tests (4/4 passing)
node --test agent/test_omni_sentinel.mjs

# Compile Solidity contracts (solc 0.8.24)
node scripts/compile.mjs
```
