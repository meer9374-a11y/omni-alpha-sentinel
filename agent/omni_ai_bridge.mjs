#!/usr/bin/env node
/**
 * OmniAlphaSentinel — Reactive Omni + AI Agent Bridge (Zero External npm Dependencies)
 * Connects live AlphaPulse-402 AI Wash-Trade & LP IL Guard signals to Reactive Omni 1s CometBFT contracts.
 */

export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const DEFAULT_THRESHOLDS = {
  cooldownSeconds: 30,
  minReserveDropBps: 750,
  maxWashScore: 70,
  maxIl24hBps: 450,
};

export class ReactiveOmniSimulator {
  constructor(thresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
    this.lastTriggeredAt = new Map();
    this.poolStates = new Map();
    this.events = [];
  }

  /**
   * Mirrors OmniAlphaSentinel.react() + AlphaGuardCallbackReceiver.executeProtection()
   * strictly using block.timestamp (safe for Base Sepolia 200ms blocks).
   */
  processTelemetry({ pool, reserveDropBps, washScore, il24hBps, observedAt, callbackBlockTimestamp }) {
    const riskBreach =
      reserveDropBps >= this.thresholds.minReserveDropBps ||
      washScore >= this.thresholds.maxWashScore ||
      il24hBps >= this.thresholds.maxIl24hBps;

    const lastTs = this.lastTriggeredAt.get(pool) ?? 0;
    const cooldownClear = lastTs === 0 || observedAt >= lastTs + this.thresholds.cooldownSeconds;

    if (!riskBreach || !cooldownClear) {
      const rec = {
        pool,
        triggered: false,
        reason: !riskBreach ? 'HEALTHY_POOL' : 'TIMESTAMP_COOLDOWN_ACTIVE',
        observedAt,
      };
      this.events.push(rec);
      return rec;
    }

    this.lastTriggeredAt.set(pool, observedAt);
    const actionCode =
      reserveDropBps >= this.thresholds.minReserveDropBps
        ? 1 // EMERGENCY_LP_EXIT
        : washScore >= this.thresholds.maxWashScore
          ? 2 // BLOCK_WASH_ENTRY
          : 3; // REBALANCE_CL_LP

    const prev = this.poolStates.get(pool) || { paused: false, lastActionCode: 0, lastProtectedAt: 0, protectionCount: 0 };
    const execTs = callbackBlockTimestamp ?? observedAt + 1; // ~1s Reactive Omni CometBFT finality
    const nextState = {
      paused: actionCode === 1 || actionCode === 2,
      lastActionCode: actionCode,
      lastProtectedAt: execTs,
      protectionCount: prev.protectionCount + 1,
    };
    this.poolStates.set(pool, nextState);

    const rec = {
      pool,
      triggered: true,
      actionCode,
      actionName: actionCode === 1 ? 'EMERGENCY_LP_EXIT' : actionCode === 2 ? 'BLOCK_WASH_ENTRY' : 'REBALANCE_CL_LP',
      latencySeconds: Math.max(0, execTs - observedAt),
      state: nextState,
    };
    this.events.push(rec);
    return rec;
  }
}

export async function fetchAlphaPulseTelemetry(baseUrl = 'https://alphapulse-402.vercel.app') {
  const [washRes, ilRes] = await Promise.all([
    fetch(`${baseUrl}/api/v1/wash-trade-detector?demo=true`).then((r) => r.json()),
    fetch(`${baseUrl}/api/v1/lp-impermanent-loss-guard?demo=true`).then((r) => r.json()),
  ]);
  const organicScore = Number(washRes?.data?.organicVolumeScore ?? 75);
  const washScore = Math.max(0, Math.min(100, Math.round(100 - organicScore)));
  const ilPct = Number(ilRes?.data?.effectiveClIl24hPct ?? 1.2);
  const il24hBps = Math.max(0, Math.round(ilPct * 100));
  return { washScore, il24hBps, rawWash: washRes?.data, rawIl: ilRes?.data };
}
