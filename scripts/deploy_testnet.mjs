import fs from 'node:fs';
import path from 'node:path';
import { ethers } from '../../../node_modules/ethers/lib.esm/index.js';

const baseDir = path.resolve(import.meta.dirname, '..');
const envFile = path.join(baseDir, '.env.testnet');

const BASE_RPC = 'https://sepolia.base.org';
const LASNA_RPC = 'https://lasna-rpc.rnk.dev/';
const BASE_CALLBACK_PROXY = '0x476F44b11F5C942c58f4c8E3d0300E5710743585';
const BASE_LREACT_FAUCET = '0x2afaFD298b23b62760711756088F75B7409f5967';
const LASNA_SYSTEM_CONTRACT = '0x8888888888888888888888888888888888888888';

function loadOrCreateKey() {
  if (fs.existsSync(envFile)) {
    const txt = fs.readFileSync(envFile, 'utf8');
    const m = txt.match(/^TESTNET_PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
    if (m) return m[1];
  }
  const w = ethers.Wallet.createRandom();
  fs.writeFileSync(envFile, `TESTNET_PRIVATE_KEY=${w.privateKey}\nTESTNET_ADDRESS=${w.address}\n`, 'utf8');
  return w.privateKey;
}

async function waitForLasnaBalance(lasnaProvider, addr, minWei, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const bal = await lasnaProvider.getBalance(addr);
    if (bal >= minWei) return bal;
    await new Promise(r => setTimeout(r, 4000));
  }
  return await lasnaProvider.getBalance(addr);
}

async function main() {
  const pk = loadOrCreateKey();
  const baseProvider = new ethers.JsonRpcProvider(BASE_RPC);
  const lasnaProvider = new ethers.JsonRpcProvider(LASNA_RPC);
  const baseWallet = new ethers.Wallet(pk, baseProvider);
  const lasnaWallet = new ethers.Wallet(pk, lasnaProvider);

  const [baseBal, lasnaBal] = await Promise.all([
    baseProvider.getBalance(baseWallet.address),
    lasnaProvider.getBalance(lasnaWallet.address)
  ]);

  console.log(`DEPLOYER_ADDRESS=${baseWallet.address}`);
  console.log(`BASE_SEPOLIA_ETH=${ethers.formatEther(baseBal)}`);
  console.log(`REACTIVE_LASNA_LREACT=${ethers.formatEther(lasnaBal)}`);

  if (process.argv.includes('--status')) return;

  if (baseBal < ethers.parseEther('0.015')) {
    console.log('NEED_BASE_SEPOLIA_ETH: Please fund deployer with >= 0.02 Base Sepolia ETH from a faucet.');
    process.exit(2);
  }

  const receiverArt = JSON.parse(fs.readFileSync(path.join(baseDir, 'artifacts', 'AlphaGuardCallbackReceiver.json'), 'utf8'));
  const sentinelArt = JSON.parse(fs.readFileSync(path.join(baseDir, 'artifacts', 'OmniAlphaSentinel.json'), 'utf8'));

  // 1. Deploy AlphaGuardCallbackReceiver on Base Sepolia (with 0.002 ETH for callback gas)
  console.log('1) Deploying AlphaGuardCallbackReceiver on Base Sepolia...');
  const ReceiverFactory = new ethers.ContractFactory(receiverArt.abi, receiverArt.bytecode, baseWallet);
  const receiver = await ReceiverFactory.deploy(BASE_CALLBACK_PROXY, { value: ethers.parseEther('0.002') });
  const receiverDeployTx = receiver.deploymentTransaction().hash;
  await receiver.waitForDeployment();
  const receiverAddr = await receiver.getAddress();
  console.log(`BASE_RECEIVER_ADDR=${receiverAddr}`);
  console.log(`BASE_RECEIVER_TX=${receiverDeployTx}`);

  // 2. Acquire lREACT on Reactive Lasna via Base Sepolia Faucet Contract if needed
  let curLasnaBal = await lasnaProvider.getBalance(lasnaWallet.address);
  let faucetTxHash = null;
  if (curLasnaBal < ethers.parseEther('0.4')) {
    console.log('2) Requesting lREACT via Base Sepolia Faucet Contract (0.01 ETH -> 1.0 lREACT)...');
    const faucet = new ethers.Contract(BASE_LREACT_FAUCET, ['function request(address receiver) payable'], baseWallet);
    const fTx = await faucet.request(lasnaWallet.address, { value: ethers.parseEther('0.01') });
    await fTx.wait();
    faucetTxHash = fTx.hash;
    console.log(`FAUCET_TX=${faucetTxHash}`);
    curLasnaBal = await waitForLasnaBalance(lasnaProvider, lasnaWallet.address, ethers.parseEther('0.4'));
    console.log(`LASNA_BAL_AFTER_FAUCET=${ethers.formatEther(curLasnaBal)}`);
  }

  if (curLasnaBal < ethers.parseEther('0.2')) {
    console.log('LASNA_LREACT_PENDING: lREACT not yet arrived on Lasna.');
    process.exit(3);
  }

  // 3. Deploy OmniAlphaSentinel on Reactive Lasna (with 0.3 lREACT funding)
  console.log('3) Deploying OmniAlphaSentinel on Reactive Lasna...');
  const SentinelFactory = new ethers.ContractFactory(sentinelArt.abi, sentinelArt.bytecode, lasnaWallet);
  const sentinel = await SentinelFactory.deploy(
    LASNA_SYSTEM_CONTRACT,
    receiverAddr,
    receiverAddr,
    { value: ethers.parseEther('0.3') }
  );
  const sentinelDeployTx = sentinel.deploymentTransaction().hash;
  await sentinel.waitForDeployment();
  const sentinelAddr = await sentinel.getAddress();
  console.log(`LASNA_SENTINEL_ADDR=${sentinelAddr}`);
  console.log(`LASNA_SENTINEL_TX=${sentinelDeployTx}`);

  // 4. Activate subscription on Reactive Lasna
  console.log('4) Activating Reactive Lasna subscription...');
  const subTx = await sentinel.activateSubscription();
  await subTx.wait();
  console.log(`LASNA_SUBSCRIBE_TX=${subTx.hash}`);

  // 5. Emit origin PoolTelemetry risk event on Base Sepolia to trigger full cross-chain loop
  console.log('5) Emitting origin PoolTelemetry breach event on Base Sepolia...');
  const demoPool = '0x4200000000000000000000000000000000000006'; // WETH pool demo identifier
  const originTx = await receiver.publishTelemetry(demoPool, 920, 84, 610);
  const originReceipt = await originTx.wait();
  console.log(`BASE_ORIGIN_EVENT_TX=${originTx.hash} (block ${originReceipt.blockNumber})`);

  // 6. Wait up to 45s for PositionProtected callback event on Base Sepolia
  console.log('6) Waiting for Reactive Omni cross-chain callback on Base Sepolia...');
  let callbackTxHash = null;
  const startWait = Date.now();
  while (Date.now() - startWait < 45000) {
    const logs = await receiver.queryFilter(receiver.filters.PositionProtected(demoPool), originReceipt.blockNumber, 'latest');
    if (logs.length > 0) {
      callbackTxHash = logs[0].transactionHash;
      console.log(`BASE_CALLBACK_TX=${callbackTxHash}`);
      break;
    }
    await new Promise(r => setTimeout(r, 3000));
  }

  const summary = {
    timestamp: new Date().toISOString(),
    deployer: baseWallet.address,
    baseSepolia: {
      chainId: 84532,
      callbackProxy: BASE_CALLBACK_PROXY,
      alphaGuardCallbackReceiver: receiverAddr,
      deployTx: receiverDeployTx,
      faucetTx: faucetTxHash,
      originTelemetryTx: originTx.hash,
      callbackProtectionTx: callbackTxHash
    },
    reactiveLasna: {
      chainId: 5318007,
      systemContract: LASNA_SYSTEM_CONTRACT,
      omniAlphaSentinel: sentinelAddr,
      deployTx: sentinelDeployTx,
      subscribeTx: subTx.hash
    }
  };
  fs.writeFileSync(path.join(baseDir, 'deployments.json'), JSON.stringify(summary, null, 2));
  console.log('SAVED deployments.json');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
