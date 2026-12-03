import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const solc = require('../node_modules/solc');

const baseDir = path.resolve(import.meta.dirname, '..');
const contractsDir = path.join(baseDir, 'contracts');
const outDir = path.join(baseDir, 'artifacts');
fs.mkdirSync(outDir, { recursive: true });

const sources = {};
for (const file of ['AlphaGuardCallbackReceiver.sol', 'OmniAlphaSentinel.sol']) {
  sources[file] = { content: fs.readFileSync(path.join(contractsDir, file), 'utf8') };
}

const input = {
  language: 'Solidity',
  sources,
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } }
  }
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
if (output.errors) {
  let hasError = false;
  for (const e of output.errors) {
    console.log(e.formattedMessage);
    if (e.severity === 'error') hasError = true;
  }
  if (hasError) process.exit(1);
}

for (const [file, contracts] of Object.entries(output.contracts)) {
  for (const [name, data] of Object.entries(contracts)) {
    if (!data.evm?.bytecode?.object) continue;
    const artifact = {
      contractName: name,
      sourceFile: file,
      abi: data.abi,
      bytecode: '0x' + data.evm.bytecode.object
    };
    fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(artifact, null, 2));
    console.log(`COMPILED ${name}: bytecode=${artifact.bytecode.length} chars, abi=${artifact.abi.length} items`);
  }
}
