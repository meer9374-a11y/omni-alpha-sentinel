import fs from 'node:fs';
import path from 'node:path';
import { ethers } from '../../../node_modules/ethers/lib.esm/index.js';

const baseDir = path.resolve(import.meta.dirname, '..');
const pk = fs.readFileSync(path.join(baseDir, '.env.testnet'), 'utf8').match(/^TESTNET_PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m)[1];

const SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const LASNA_RPC = 'https://lasna-rpc.rnk.dev/';
const SEPOLIA_CALLBACK_PROXY = '0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4';
const RECEIVER_ADDR = '0x6079cC83461a99b3ec087218769e1f68cdcAf3CA';
const SENTINEL_ADDR = '0x6079cC83461a99b3ec087218769e1f68cdcAf3CA';

async function main() {
  const sep = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  const las = new ethers.JsonRpcProvider(LASNA_RPC);
  const wSep = new ethers.Wallet(pk, sep);

  // 1. Deposit 0.008 ETH into Sepolia Callback Proxy reserves for our receiver contract
  const proxy = new ethers.Contract(
    SEPOLIA_CALLBACK_PROXY,
    ['function depositTo(address _contract) payable', 'function reserves(address) view returns (uint256)'],
    wSep
  );
  console.log('1) Depositing 0.008 ETH into Sepolia Callback Proxy reserves...');
  const depTx = await proxy.depositTo(RECEIVER_ADDR, { value: ethers.parseEther('0.008') });
  await depTx.wait();
  console.log(`PROXY_DEPOSIT_TX=${depTx.hash} | reserves=${ethers.formatEther(await proxy.reserves(RECEIVER_ADDR))} ETH`);

  // 2. Emit fresh PoolTelemetry breach event for pool2
  const receiver = new ethers.Contract(
    RECEIVER_ADDR,
    [
      'function publishTelemetry(address pool, uint256 reserveDropBps, uint256 washScore, uint256 il24hBps) external',
      'function poolStates(address) view returns (bool,uint8,uint256,uint256)',
      'event PositionProtected(address indexed pool,uint8 actionCode,uint256 reserveDropBps,uint256 washScore,uint256 il24hBps,uint256 latencySeconds)'
    ],
    wSep
  );
  const sentinel = new ethers.Contract(
    SENTINEL_ADDR,
    [
      'function totalCallbacksEmitted() view returns (uint256)',
      'event SentinelEvaluated(address indexed pool,uint256 reserveDropBps,uint256 washScore,uint256 il24hBps,bool triggered,uint256 observedAt)'
    ],
    las
  );

  const lasnaStartBlock = await las.getBlockNumber();
  const demoPool2 = '0x000000000000000000000000000000000000A1FA';
  console.log('2) Emitting live PoolTelemetry breach event on Ethereum Sepolia...');
  const originTx = await receiver.publishTelemetry(demoPool2, 950, 88, 640);
  const originRcpt = await originTx.wait();
  const originBlock = await sep.getBlock(originRcpt.blockNumber);
  console.log(`SEPOLIA_ORIGIN_TX_2=${originTx.hash} (block ${originRcpt.blockNumber}, ts ${originBlock.timestamp})`);

  // 3. Wait up to 90s for both Lasna react() log and Sepolia PositionProtected callback log
  let lasnaReactTx = null;
  let sepoliaCallbackTx = null;
  let latencySeconds = null;
  const start = Date.now();
  while (Date.now() - start < 90000) {
    if (!lasnaReactTx) {
      const lasLogs = await sentinel.queryFilter(sentinel.filters.SentinelEvaluated(demoPool2), lasnaStartBlock, 'latest');
      if (lasLogs.length > 0) {
        lasnaReactTx = lasLogs[0].transactionHash;
        console.log(`LASNA_REACT_TX=${lasnaReactTx} (block ${lasLogs[0].blockNumber})`);
      }
    }
    if (!sepoliaCallbackTx) {
      const sepLogs = await receiver.queryFilter(receiver.filters.PositionProtected(demoPool2), originRcpt.blockNumber, 'latest');
      if (sepLogs.length > 0) {
        sepoliaCallbackTx = sepLogs[0].transactionHash;
        latencySeconds = Number(sepLogs[0].args?.latencySeconds ?? 0);
        console.log(`SEPOLIA_CALLBACK_TX=${sepoliaCallbackTx} (block ${sepLogs[0].blockNumber}, latencySeconds=${latencySeconds}s)`);
      }
    }
    if (lasnaReactTx && sepoliaCallbackTx) break;
    await new Promise(r => setTimeout(r, 3000));
  }

  console.log('FINAL_POOL_STATE:', (await receiver.poolStates(demoPool2)).toString());
  console.log('FINAL_LASNA_CALLBACKS:', (await sentinel.totalCallbacksEmitted()).toString());

  const depPath = path.join(baseDir, 'deployments.json');
  const existing = JSON.parse(fs.readFileSync(depPath, 'utf8'));
  existing.ethereumSepolia.proxyDepositTx = depTx.hash;
  existing.ethereumSepolia.originTelemetryTx = originTx.hash;
  existing.ethereumSepolia.callbackProtectionTx = sepoliaCallbackTx;
  existing.ethereumSepolia.measuredLatencySeconds = latencySeconds;
  existing.reactiveLasna.reactTx = lasnaReactTx;
  fs.writeFileSync(depPath, JSON.stringify(existing, null, 2));
  console.log('UPDATED deployments.json');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
