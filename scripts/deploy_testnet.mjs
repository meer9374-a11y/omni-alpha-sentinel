import fs from 'node:fs';
import path from 'node:path';
import { ethers } from '../../../node_modules/ethers/lib.esm/index.js';

const baseDir = path.resolve(import.meta.dirname, '..');
const envFile = path.join(baseDir, '.env.testnet');

const ORIGIN_CHAIN_ID = 11155111; // Ethereum Sepolia
const SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const LASNA_RPC = 'https://lasna-rpc.rnk.dev/';
const SEPOLIA_CALLBACK_PROXY = '0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4';
const SEPOLIA_LREACT_FAUCET = '0x9b9BB25f1A81078C544C829c5EB7822d747Cf434';
const LASNA_SYSTEM_CONTRACT = '0x8888888888888888888888888888888888888888';

function loadKey() {
  const txt = fs.readFileSync(envFile, 'utf8');
  const m = txt.match(/^TESTNET_PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!m) throw new Error('TESTNET_PRIVATE_KEY missing in .env.testnet');
  return m[1];
}

async function waitForLasnaBalance(lasnaProvider, addr, minWei, timeoutMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const bal = await lasnaProvider.getBalance(addr);
    if (bal >= minWei) return bal;
    await new Promise(r => setTimeout(r, 4000));
  }
  return await lasnaProvider.getBalance(addr);
}

async function main() {
  const pk = loadKey();
  const originProvider = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  const lasnaProvider = new ethers.JsonRpcProvider(LASNA_RPC);
  const originWallet = new ethers.Wallet(pk, originProvider);
  const lasnaWallet = new ethers.Wallet(pk, lasnaProvider);

  const [originBal, lasnaBal] = await Promise.all([
    originProvider.getBalance(originWallet.address),
    lasnaProvider.getBalance(lasnaWallet.address)
  ]);

  console.log(`DEPLOYER_ADDRESS=${originWallet.address}`);
  console.log(`ETHEREUM_SEPOLIA_ETH=${ethers.formatEther(originBal)}`);
  console.log(`REACTIVE_LASNA_LREACT=${ethers.formatEther(lasnaBal)}`);

  if (process.argv.includes('--status')) return;
  if (originBal < ethers.parseEther('0.02')) {
    throw new Error('Need >= 0.02 Ethereum Sepolia ETH');
  }

  const receiverArt = JSON.parse(fs.readFileSync(path.join(baseDir, 'artifacts', 'AlphaGuardCallbackReceiver.json'), 'utf8'));
  const sentinelArt = JSON.parse(fs.readFileSync(path.join(baseDir, 'artifacts', 'OmniAlphaSentinel.json'), 'utf8'));

  // 1. Deploy AlphaGuardCallbackReceiver on Ethereum Sepolia (with 0.005 ETH for callback gas)
  console.log('1) Deploying AlphaGuardCallbackReceiver on Ethereum Sepolia...');
  const ReceiverFactory = new ethers.ContractFactory(receiverArt.abi, receiverArt.bytecode, originWallet);
  const receiver = await ReceiverFactory.deploy(SEPOLIA_CALLBACK_PROXY, { value: ethers.parseEther('0.005') });
  const receiverDeployTx = receiver.deploymentTransaction().hash;
  await receiver.waitForDeployment();
  const receiverAddr = await receiver.getAddress();
  console.log(`SEPOLIA_RECEIVER_ADDR=${receiverAddr}`);
  console.log(`SEPOLIA_RECEIVER_TX=${receiverDeployTx}`);

  // 2. Acquire lREACT on Reactive Lasna via Ethereum Sepolia Faucet Contract (0.015 ETH -> 1.5 lREACT)
  let curLasnaBal = await lasnaProvider.getBalance(lasnaWallet.address);
  let faucetTxHash = null;
  if (curLasnaBal < ethers.parseEther('0.5')) {
    console.log('2) Requesting lREACT via Sepolia Faucet Contract (0.015 ETH -> 1.5 lREACT)...');
    const faucet = new ethers.Contract(SEPOLIA_LREACT_FAUCET, ['function request(address receiver) payable'], originWallet);
    const fTx = await faucet.request(lasnaWallet.address, { value: ethers.parseEther('0.015') });
    await fTx.wait();
    faucetTxHash = fTx.hash;
    console.log(`FAUCET_TX=${faucetTxHash}`);
    curLasnaBal = await waitForLasnaBalance(lasnaProvider, lasnaWallet.address, ethers.parseEther('0.5'));
    console.log(`LASNA_BAL_AFTER_FAUCET=${ethers.formatEther(curLasnaBal)}`);
  }

  if (curLasnaBal < ethers.parseEther('0.3')) {
    throw new Error('lREACT balance did not arrive on Lasna within timeout');
  }

  // 3. Deploy OmniAlphaSentinel on Reactive Lasna (with 0.4 lREACT funding)
  console.log('3) Deploying OmniAlphaSentinel on Reactive Lasna...');
  const SentinelFactory = new ethers.ContractFactory(sentinelArt.abi, sentinelArt.bytecode, lasnaWallet);
  const sentinel = await SentinelFactory.deploy(
    ORIGIN_CHAIN_ID,
    LASNA_SYSTEM_CONTRACT,
    receiverAddr,
    receiverAddr,
    { value: ethers.parseEther('0.4') }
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

  // 5. Emit origin PoolTelemetry risk event on Ethereum Sepolia to trigger full cross-chain loop
  console.log('5) Emitting origin PoolTelemetry breach event on Ethereum Sepolia...');
  const demoPool = '0x4200000000000000000000000000000000000006';
  const originTx = await receiver.publishTelemetry(demoPool, 920, 84, 610);
  const originReceipt = await originTx.wait();
  const originBlock = await originProvider.getBlock(originReceipt.blockNumber);
  console.log(`SEPOLIA_ORIGIN_EVENT_TX=${originTx.hash} (block ${originReceipt.blockNumber}, ts ${originBlock.timestamp})`);

  // 6. Wait up to 90s for PositionProtected callback event on Ethereum Sepolia
  console.log('6) Waiting for Reactive Omni cross-chain callback on Ethereum Sepolia...');
  let callbackTxHash = null;
  let measuredLatencySec = null;
  const startWait = Date.now();
  while (Date.now() - startWait < 90000) {
    const logs = await receiver.queryFilter(receiver.filters.PositionProtected(demoPool), originReceipt.blockNumber, 'latest');
    if (logs.length > 0) {
      callbackTxHash = logs[0].transactionHash;
      measuredLatencySec = Number(logs[0].args?.latencySeconds ?? 0);
      console.log(`SEPOLIA_CALLBACK_TX=${callbackTxHash} (latencySeconds=${measuredLatencySec}s)`);
      break;
    }
    await new Promise(r => setTimeout(r, 4000));
  }

  const summary = {
    timestamp: new Date().toISOString(),
    deployer: originWallet.address,
    ethereumSepolia: {
      chainId: ORIGIN_CHAIN_ID,
      callbackProxy: SEPOLIA_CALLBACK_PROXY,
      alphaGuardCallbackReceiver: receiverAddr,
      deployTx: receiverDeployTx,
      faucetTx: faucetTxHash,
      originTelemetryTx: originTx.hash,
      callbackProtectionTx: callbackTxHash,
      measuredLatencySeconds: measuredLatencySec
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
