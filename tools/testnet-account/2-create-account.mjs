import fs from 'node:fs';
import { ConcordiumHdWallet, AttributesKeys, createCredentialPayloadNoSeed, signCredentialTransaction,
  serializeCredentialDeploymentPayload, getAccountAddress, TransactionExpiry } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
const PROXY = 'https://wallet-proxy.testnet.concordium.com';
const seed = fs.readFileSync('.env','utf8').match(/SEED_PHRASE="([^"]+)"/)[1];
const { ipIdentity } = JSON.parse(fs.readFileSync('state/ip.json'));
const codeUri = fs.readFileSync('state/code_uri.txt','utf8').trim();
let idObj;
for (let i=0;i<30;i++){ const r = await (await fetch(codeUri)).json(); if (r.status==='done'){ idObj=r.token.identityObject.value; break;} if (r.status==='error') throw new Error(r.detail); console.log('waiting', r.status); await new Promise(s=>setTimeout(s,5000)); }
fs.writeFileSync('state/identity.json', JSON.stringify(idObj));
console.log('identity ok');
const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl());
const global = await client.getCryptographicParameters();
const idp = (await (await fetch(PROXY+'/v1/ip_info')).json()).find(i=>i.ipInfo.ipIdentity===ipIdentity);
const w = ConcordiumHdWallet.fromSeedPhrase(seed, 'Testnet');
const attributeRandomness = {};
for (const k of Object.keys(AttributesKeys).filter(k=>isNaN(Number(k)))) attributeRandomness[k] = w.getAttributeCommitmentRandomness(ipIdentity,0,0,k).toString('hex');
const pub = w.getAccountPublicKey(ipIdentity,0,0).toString('hex');
const cdt = createCredentialPayloadNoSeed({
  revealedAttributes: [], idObject: idObj, globalContext: global, credNumber: 0,
  ipInfo: idp.ipInfo, arsInfos: idp.arsInfos, attributeRandomness,
  credentialPublicKeys: { keys: { 0: { schemeId: 'Ed25519', verifyKey: pub } }, threshold: 1 },
  idCredSec: w.getIdCredSec(ipIdentity,0).toString('hex'), prfKey: w.getPrfKey(ipIdentity,0).toString('hex'),
  sigRetrievelRandomness: w.getSignatureBlindingRandomness(ipIdentity,0).toString('hex'),
}, TransactionExpiry.fromDate(new Date(Date.now()+360000)));
const sig = await signCredentialTransaction(cdt, w.getAccountSigningKey(ipIdentity,0,0).toString('hex'));
const hash = await client.sendCredentialDeploymentTransaction(serializeCredentialDeploymentPayload([sig], cdt), cdt.expiry);
const addr = getAccountAddress(cdt.unsignedCdi.credId);
fs.writeFileSync('state/account.json', JSON.stringify({ address: addr.address, deployTx: hash.toString?.() ?? String(hash) }));
console.log('ACCOUNT', addr.address, 'tx', hash.toString?.() ?? hash);
