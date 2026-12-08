// Step 1: create (or reuse) a seed phrase, build an identity request for the Concordium testnet IP, send it.
import fs from 'node:fs';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { ConcordiumHdWallet, createIdentityRequestWithKeys } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

const PROXY = 'https://wallet-proxy.testnet.concordium.com';
export const REDIRECT = 'http://localhost:8787/confirm-identity';
let seed;
if (fs.existsSync('.env')) seed = fs.readFileSync('.env', 'utf8').match(/SEED_PHRASE="([^"]+)"/)?.[1];
if (!seed) { seed = generateMnemonic(wordlist, 256); fs.writeFileSync('.env', `SEED_PHRASE="${seed}"\n`); console.log('new seed saved to .env (not printed)'); }

const idps = await (await fetch(PROXY + '/v1/ip_info')).json();
console.log('IPs:', idps.map(i => `${i.ipInfo.ipIdentity}:${i.ipInfo.ipDescription.name}`).join(' | '));
const idp = idps.find(i => /concordium testnet ip/i.test(i.ipInfo.ipDescription.name)) ?? idps[0];
console.log('using', idp.ipInfo.ipDescription.name, idp.metadata.issuanceStart);

const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl());
const global = await client.getCryptographicParameters();
const w = ConcordiumHdWallet.fromSeedPhrase(seed, 'Testnet');
const ipIdx = idp.ipInfo.ipIdentity;
const req = createIdentityRequestWithKeys({
  arsInfos: idp.arsInfos,
  arThreshold: Math.min(Object.keys(idp.arsInfos).length - 1, 255),
  ipInfo: idp.ipInfo, globalContext: global,
  idCredSec: w.getIdCredSec(ipIdx, 0).toString('hex'),
  prfKey: w.getPrfKey(ipIdx, 0).toString('hex'),
  blindingRandomness: w.getSignatureBlindingRandomness(ipIdx, 0).toString('hex'),
});
fs.writeFileSync('state/ip.json', JSON.stringify({ ipIdentity: ipIdx, name: idp.ipInfo.ipDescription.name }));
const params = new URLSearchParams({ scope: 'identity', response_type: 'code', redirect_uri: REDIRECT, state: JSON.stringify({ idObjectRequest: req }) });
const res = await fetch(`${idp.metadata.issuanceStart}?${params}`, { redirect: 'manual' });
console.log('status', res.status);
const loc = res.headers.get('location');
fs.writeFileSync('state/redirect.txt', loc ?? '');
console.log('location', loc ? loc.slice(0, 200) : '(none)');
if (!loc) console.log((await res.text()).slice(0, 800));
