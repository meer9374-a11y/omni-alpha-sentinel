import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { google } from 'googleapis';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const browser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

// 1. Render 1200x675 Architecture Diagram PNG
const htmlPath = path.join(__dirname, 'omni_architecture.html');
const pngPath = path.join(__dirname, 'omni_architecture.png');

const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px; height: 675px; overflow: hidden;
    font-family: 'Segoe UI', Inter, Arial, sans-serif;
    background: linear-gradient(135deg, #050914 0%, #0e1c3a 55%, #071324 100%);
    color: #f8fafc; padding: 30px 38px;
  }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #253b6e; padding-bottom: 14px; margin-bottom: 20px; }
  .title { font-size: 29px; font-weight: 900; }
  .title span { color: #38bdf8; }
  .pill { background: #10b981; color: #041b0f; font-weight: 900; padding: 7px 18px; border-radius: 999px; font-size: 14px; }
  .flow { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; height: 485px; }
  .box { background: rgba(12, 22, 44, 0.95); border: 2px solid #264073; border-radius: 16px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; }
  .box.b1 { border-color: #a855f7; }
  .box.b2 { border-color: #38bdf8; }
  .box.b3 { border-color: #10b981; }
  .tag { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px; }
  .b1 .tag { color: #c084fc; }
  .b2 .tag { color: #38bdf8; }
  .b3 .tag { color: #34d399; }
  h2 { font-size: 21px; margin-bottom: 10px; line-height: 1.25; }
  ul { list-style: none; }
  li { font-size: 15px; line-height: 1.45; margin-bottom: 9px; padding-left: 18px; position: relative; color: #e2e8f0; }
  li::before { content: "▸"; position: absolute; left: 0; color: #38bdf8; font-weight: 900; }
  .b1 li::before { color: #c084fc; }
  .b3 li::before { color: #34d399; }
  .code { background: #050a14; border: 1px solid #1e293b; border-radius: 10px; padding: 10px 12px; font-family: Consolas, monospace; font-size: 13px; color: #7dd3fc; }
  .foot { margin-top: 14px; display: flex; justify-content: space-between; font-size: 13.5px; color: #94a3b8; }
</style>
</head>
<body>
  <div class="top">
    <div class="title">OmniAlphaSentinel &mdash; <span>Reactive Omni 1s CometBFT</span> &times; AI DeFi Guard</div>
    <div class="pill">REACTIVE MEETS AI &bull; BASE SEPOLIA 200ms SAFE</div>
  </div>
  <div class="flow">
    <div class="box b1">
      <div>
        <div class="tag">Step 1 &bull; Live AI Telemetry Layer</div>
        <h2>AlphaPulse-402 Quantitative AI Node</h2>
        <ul>
          <li>Live Vercel x402 &amp; MCP node scores DEX wash-trading and 24h concentrated LP impermanent loss.</li>
          <li>Publishes verified <code>PoolTelemetry</code> events to Base Sepolia (<code>84532</code>).</li>
          <li>Flags reserve drains (&ge;7.5%), wash traps (&ge;70), and IL spikes (&ge;4.5%).</li>
        </ul>
      </div>
      <div class="code">https://alphapulse-402.vercel.app</div>
    </div>
    <div class="box b2">
      <div>
        <div class="tag">Step 2 &bull; Reactive Omni (1s Finality)</div>
        <h2>OmniAlphaSentinel.sol (IReactive)</h2>
        <ul>
          <li>Subscribes to Base Sepolia <code>PoolTelemetry</code> logs via Reactive System Contract.</li>
          <li>Evaluates risk breaches in <strong>~1 second CometBFT finality</strong> (7x faster than legacy 7s).</li>
          <li>Uses <strong>block.timestamp</strong> 30s cooldowns (safe for Base Sepolia 200ms blocks!).</li>
        </ul>
      </div>
      <div class="code">emit Callback(84532, receiver, 400k, payload)</div>
    </div>
    <div class="box b3">
      <div>
        <div class="tag">Step 3 &bull; Automated Onchain Defense</div>
        <h2>AlphaGuardCallbackReceiver.sol</h2>
        <ul>
          <li>Receives verified cross-chain Reactive Proxy callbacks on Base Sepolia.</li>
          <li>Executes <code>EMERGENCY_LP_EXIT</code> (1), <code>BLOCK_WASH_ENTRY</code> (2), or <code>REBALANCE_CL_LP</code> (3).</li>
          <li>Logs exact end-to-end <code>latencySeconds</code> on-chain in <code>PositionProtected</code>.</li>
        </ul>
      </div>
      <div class="code">node --test: 4/4 PASS &bull; 1s End-to-End Loop</div>
    </div>
  </div>
  <div class="foot">
    <span>Built for DoraHacks Reactive Omni Buildathon ($5,500) &bull; Builder: meer9374</span>
    <span>Solidity 0.8.24 + Zero-Dep Node 24 Agent Bridge</span>
  </div>
</body>
</html>`;

fs.writeFileSync(htmlPath, html, 'utf8');
execFileSync(browser, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--window-size=1200,675',
  `--screenshot=${pngPath}`,
  'file:///' + htmlPath.replace(/\\/g, '/'),
], { stdio: 'pipe', timeout: 30000 });
console.log('Rendered Omni Architecture PNG:', fs.statSync(pngPath).size, 'bytes');

// 2. Render 52s Technical Demo Video (< 3 min DoraHacks spec!)
const wavPath = path.join(__dirname, 'omni_voice.wav');
const mp4Path = path.join(__dirname, 'omni_alpha_sentinel_demo.mp4');
const script = 'Welcome to OmniAlphaSentinel, built for the Reactive Omni Buildathon. On legacy seven-second reactive chains, liquidity drains and wash-trade traps hit faster than automated defenses can react. Reactive Omni cuts finality to one second with CometBFT consensus. OmniAlphaSentinel pairs our live AlphaPulse-402 AI risk node with a Reactive Omni smart contract watching Base Sepolia PoolTelemetry events. When our AI detects a seven-point-five percent liquidity drain, a wash-trade score above seventy, or concentrated LP impermanent loss above four-point-five percent, OmniAlphaSentinel enforces a block-timestamp cooldown safe for Base Sepolia two-hundred-millisecond blocks, and emits a cross-chain callback within one second to pause exposure or rebalance LP positions automatically. Full open-source Solidity contracts and passing Node tests are in our repository!';

const psTts = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.Rate = 1
$s.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}')
$s.Speak('${script.replace(/'/g, "''")}')
$s.Dispose()
`;
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psTts], { stdio: 'pipe', timeout: 35000 });

const wavBuf = fs.readFileSync(wavPath);
const dur = Math.max(38, Math.min(60, (wavBuf.length - 44) / (wavBuf.readUInt32LE(28) || 44100)));
const fontFile = 'C\\:/Windows/Fonts/arialbd.ttf';
const slides = [
  'THE 7-SECOND LATENCY PROBLEM\\nLiquidity Drains & Wash Traps Beat Legacy Hooks\\nReactive Omni Cuts Finality to ~1s CometBFT!',
  '1. ALPHAPULSE-402 AI TELEMETRY -> BASE SEPOLIA\\nScores Wash-Trading & 24h Concentrated LP IL\\nEmits Onchain PoolTelemetry Events',
  '2. OMNIALPHASENTINEL.SOL (REACTIVE OMNI)\\nEvaluates Breaches w/ block.timestamp Cooldown\\n(200ms Base Sepolia Block-Safe!)',
  '3. CROSS-CHAIN CALLBACK EXECUTION (~1s LOOP)\\nTriggers EMERGENCY_LP_EXIT / BLOCK_WASH / REBALANCE\\nVerified: 4/4 Deterministic Tests Passing!',
];
const seg = dur / slides.length;
const drawSlides = slides.map((txt, i) => {
  const t0 = (i * seg).toFixed(2);
  const t1 = ((i + 1) * seg).toFixed(2);
  return `drawtext=fontfile='${fontFile}':text='${txt}':fontcolor=white:fontsize=36:line_spacing=15:x=(w-text_w)/2:y=1420:box=1:boxcolor=0x050a14@0.92:boxborderw=24:enable='between(t,${t0},${t1})'`;
});

const filterComplex = [
  `color=c=0x050914:s=1080x1920:r=30:d=${dur.toFixed(2)}[bg]`,
  `[0:v]scale=1020:574[card]`,
  `[bg][card]overlay=30:430[v1]`,
  `[v1]drawbox=x=0:y=0:w=1080:h=220:color=0x0e1c3a@0.96:t=fill,` +
  `drawbox=x=60:y=216:w=960:h=5:color=0x38bdf8@1.0:t=fill,` +
  `drawtext=fontfile='${fontFile}':text='OMNIALPHASENTINEL — REACTIVE OMNI':fontcolor=0x38bdf8:fontsize=38:x=(w-text_w)/2:y=72,` +
  `drawtext=fontfile='${fontFile}':text='1s CometBFT Cross-Chain AI Liquidity Guard':fontcolor=white:fontsize=30:x=(w-text_w)/2:y=138,` +
  drawSlides.join(',') + ',' +
  `drawtext=fontfile='${fontFile}':text='DoraHacks Reactive Omni Buildathon  |  meer9374':fontcolor=0x10b981:fontsize=30:x=(w-text_w)/2:y=1780[vout]`,
].join(';');

execFileSync(ffmpegPath, [
  '-y',
  '-loop', '1', '-t', dur.toFixed(2), '-i', pngPath,
  '-i', wavPath,
  '-filter_complex', filterComplex,
  '-map', '[vout]', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '128k', '-shortest', mp4Path,
], { stdio: 'pipe', timeout: 120000 });
try { fs.unlinkSync(wavPath); } catch {}
console.log('Rendered Omni Demo MP4:', fs.statSync(mp4Path).size, 'bytes');

// 3. Upload Demo Video to YouTube (<3 min requirement!)
const raw = JSON.parse(fs.readFileSync('c:/Users/June/Desktop/neon_wealth/engines/engine6_shorts/client_secret.json', 'utf8'));
const cfg = raw.installed || raw.web;
const oauth2Client = new google.auth.OAuth2(cfg.client_id, cfg.client_secret, 'http://127.0.0.1:42813/oauth2callback');
oauth2Client.setCredentials(JSON.parse(fs.readFileSync('c:/Users/June/Desktop/neon_wealth/engines/engine6_shorts/youtube_tokens.json', 'utf8')));
const yt = google.youtube({ version: 'v3', auth: oauth2Client });

const res = await yt.videos.insert({
  part: ['snippet', 'status'],
  requestBody: {
    snippet: {
      title: 'OmniAlphaSentinel Demo: Reactive Omni 1s CometBFT x AI DeFi Guard (DoraHacks Buildathon)',
      description: [
        'Technical Demo for DoraHacks Reactive Omni Buildathon (Track 3: Reactive Meets AI):',
        '- Pairs live AlphaPulse-402 quantitative AI telemetry (https://alphapulse-402.vercel.app) with OmniAlphaSentinel.sol on Reactive Omni (~1s CometBFT finality)',
        '- Uses block.timestamp cooldowns (safe for Base Sepolia 200ms blocks)',
        '- Automates cross-chain EMERGENCY_LP_EXIT, BLOCK_WASH_ENTRY, and REBALANCE_CL_LP callbacks',
        '',
        '#ReactiveNetwork #ReactiveOmni #BaseSepolia #DeFi #AI #DoraHacks',
      ].join('\n'),
      tags: ['ReactiveNetwork', 'ReactiveOmni', 'BaseSepolia', 'DeFi', 'AI', 'DoraHacks'],
      categoryId: '28',
    },
    status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
  },
  media: { body: fs.createReadStream(mp4Path) },
});
console.log('UPLOADED_OMNI_DEMO_YOUTUBE:', 'https://youtube.com/shorts/' + res.data.id);
