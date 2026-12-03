import fs from 'node:fs';
import path from 'node:path';
import { ethers } from '../../../node_modules/ethers/lib.esm/index.js';

const baseDir = path.resolve(import.meta.dirname, '..');
const pk = fs.readFileSync(path.join(baseDir, '.env.testnet'), 'utf8').match(/^TESTNET_PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m)[1];

const ORIGIN_CHAIN_ID = 11155111;
const SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const LASNA_RPC = 'https://lasna-rpc.rnk.dev/';
const LASNA_SYSTEM_CONTRACT = '0x8888888888888888888888888888888888888888';
const RECEIVER_ADDR = '0x6079cC83461a99b3ec087218769e1f68cdcAf3CA';

async function main() {
  const sep = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  const las = new ethers.JsonRpcProvider(LASNA_RPC);
  const wSep = new ethers.Wallet(pk, sep);
  const wLas = new ethers.Wallet(pk, las);

  console.log('LASNA_BAL:', ethers.formatEther(await las.getBalance(wLas.address)), 'SEPOLIA_BAL:', ethers.formatEther(await sep.getBalance(wSep.address)));

  // 1. Deploy upgraded OmniAlphaSentinel (with requestCallbackV_1_0) on Reactive Lasna
  const sentinelArt = JSON.parse(fs.readFileSync(path.join(baseDir, 'artifacts', 'OmniAlphaSentinel.json'), 'utf8'));
  console.log('1) Deploying upgraded OmniAlphaSentinel (requestCallbackV_1_0) on Reactive Lasna...');
  const Factory = new ethers.ContractFactory(sentinelArt.abi, sentinelArt.bytecode, wLas);
  const sentinel = await Factory.deploy(
    ORIGIN_CHAIN_ID,
    LASNA_SYSTEM_CONTRACT,
    RECEIVER_ADDR,
    RECEIVER_ADDR,
    { value: ethers.parseEther('0.25') }
  );
  const deployTx = sentinel.deploymentTransaction().hash;
  await sentinel.waitForDeployment();
  const sentinelAddr = await sentinel.getAddress();
  console.log(`NEW_LASNA_SENTINEL_ADDR=${sentinelAddr}`);
  console.log(`NEW_LASNA_DEPLOY_TX=${deployTx}`);

  // 2. Activate subscription
  const subTx = await sentinel.activateSubscription();
  await subTx.wait();
  console.log(`NEW_LASNA_SUBSCRIBE_TX=${subTx.hash}`);

  // 3. Emit fresh PoolTelemetry breach event on Ethereum Sepolia
  const receiver = new ethers.Contract(
    RECEIVER_ADDR,
    [
      'function publishTelemetry(address pool, uint256 reserveDropBps, uint256 washScore, uint256 il24hBps) external',
      'function poolStates(address) view returns (bool,uint8,uint256,uint256)',
      'event PositionProtected(address indexed pool,uint8 actionCode,uint256 reserveDropBps,uint256 washScore,uint256 il24hBps,uint256 latencySeconds)'
    ],
    wSep
  );

  const lasnaStartBlock = await las.getBlockNumber();
  const demoPool = '0x000000000000000000000000000000000000C001';
  console.log('3) Emitting live PoolTelemetry breach event on Ethereum Sepolia...');
  const originTx = await receiver.publishTelemetry(demoPool, 980, 91, 675);
  const originRcpt = await originTx.wait();
  console.log(`SEPOLIA_ORIGIN_TX=${originTx.hash} (block ${originRcpt.blockNumber})`);

  // 4. Wait up to 90s for Lasna react() and Sepolia PositionProtected callback
  let lasnaReactTx = null;
  let sepoliaCallbackTx = null;
  let latencySeconds = null;
  const start = Date.now();
  while (Date.now() - start < 90000) {
    if (!lasnaReactTx) {
      const lasLogs = await sentinel.queryFilter(sentinel.filters.SentinelEvaluated(demoPool), lasnaStartBlock, 'latest');
      if (lasLogs.length > 0) {
        lasnaReactTx = lasLogs[0].transactionHash;
        console.log(`LASNA_REACT_TX=${lasnaReactTx} (block ${lasLogs[0].blockNumber})`);
      }
    }
    if (!sepoliaCallbackTx) {
      const sepLogs = await receiver.queryFilter(receiver.filters.PositionProtected(demoPool), originRcpt.blockNumber, 'latest');
      if (sepLogs.length > 0) {
        sepoliaCallbackTx = sepLogs[0].transactionHash;
        latencySeconds = Number(sepLogs[0].args?.latencySeconds ?? 0);
        console.log(`SEPOLIA_CALLBACK_TX=${sepoliaCallbackTx} (block ${sepLogs[0].blockNumber}, latencySeconds=${latencySeconds}s)`);
      }
    }
    if (lasnaReactTx && sepoliaCallbackTx) break;
    await new Promise(r => setTimeout(r, 3000));
  }

  console.log('FINAL_POOL_STATE:', (await receiver.poolStates(demoPool)).toString());

  const depPath = path.join(baseDir, 'deployments.json');
  const existing = JSON.parse(fs.readFileSync(depPath, 'utf8'));
  existing.timestamp = new Date().toISOString();
  existing.ethereumSepolia.originTelemetryTx = originTx.hash;
  existing.ethereumSepolia.callbackProtectionTx = sepoliaCallbackTx;
  existing.ethereumSepolia.measuredLatencySeconds = latencySeconds;
  existing.reactiveLasna.omniAlphaSentinel = sentinelAddr;
  existing.reactiveLasna.deployTx = deployTx;
  existing.reactiveLasna.subscribeTx = subTx.hash;
  existing.reactiveLasna.reactTx = lasnaReactTx;
  fs.writeFileSync(depPath, JSON.stringify(existing, null, 2));
  console.log('SAVED UPDATED deployments.json');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
