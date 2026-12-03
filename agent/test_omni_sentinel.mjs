import test from 'node:test';
import assert from 'node:assert/strict';
import { ReactiveOmniSimulator } from './omni_ai_bridge.mjs';

const POOL = '0x4200000000000000000000000000000000000006';

test('healthy pool does not emit callback', () => {
  const sim = new ReactiveOmniSimulator();
  const res = sim.processTelemetry({
    pool: POOL,
    reserveDropBps: 120,
    washScore: 22,
    il24hBps: 90,
    observedAt: 1764700000,
  });
  assert.equal(res.triggered, false);
  assert.equal(res.reason, 'HEALTHY_POOL');
});

test('reserve drain >= 750 bps triggers EMERGENCY_LP_EXIT with ~1s Reactive Omni finality', () => {
  const sim = new ReactiveOmniSimulator();
  const res = sim.processTelemetry({
    pool: POOL,
    reserveDropBps: 920,
    washScore: 18,
    il24hBps: 100,
    observedAt: 1764700010,
    callbackBlockTimestamp: 1764700011,
  });
  assert.equal(res.triggered, true);
  assert.equal(res.actionCode, 1);
  assert.equal(res.actionName, 'EMERGENCY_LP_EXIT');
  assert.equal(res.state.paused, true);
  assert.equal(res.latencySeconds, 1);
});

test('timestamp-based 30s cooldown prevents spam under Base Sepolia 200ms block bursts', () => {
  const sim = new ReactiveOmniSimulator();
  const t0 = 1764700100;
  const r1 = sim.processTelemetry({ pool: POOL, reserveDropBps: 0, washScore: 84, il24hBps: 100, observedAt: t0 });
  const r2 = sim.processTelemetry({ pool: POOL, reserveDropBps: 0, washScore: 88, il24hBps: 100, observedAt: t0 + 5 });
  const r3 = sim.processTelemetry({ pool: POOL, reserveDropBps: 0, washScore: 88, il24hBps: 100, observedAt: t0 + 30 });
  assert.equal(r1.triggered, true);
  assert.equal(r1.actionName, 'BLOCK_WASH_ENTRY');
  assert.equal(r2.triggered, false);
  assert.equal(r2.reason, 'TIMESTAMP_COOLDOWN_ACTIVE');
  assert.equal(r3.triggered, true);
  assert.equal(r3.state.protectionCount, 2);
});

test('high concentrated LP IL (>=450 bps) triggers REBALANCE_CL_LP without hard pause', () => {
  const sim = new ReactiveOmniSimulator();
  const res = sim.processTelemetry({
    pool: POOL,
    reserveDropBps: 50,
    washScore: 20,
    il24hBps: 610,
    observedAt: 1764700500,
  });
  assert.equal(res.triggered, true);
  assert.equal(res.actionCode, 3);
  assert.equal(res.actionName, 'REBALANCE_CL_LP');
  assert.equal(res.state.paused, false);
});
