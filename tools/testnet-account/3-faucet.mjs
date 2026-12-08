import fs from 'node:fs';
import { AccountAddress } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
const { address } = JSON.parse(fs.readFileSync('state/account.json'));
const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl());
const A = AccountAddress.fromBase58(address);
let info;
for (let i=0;i<40;i++){ try { info = await client.getAccountInfo(A); break; } catch { await new Promise(s=>setTimeout(s,3000)); } }
if (!info) { console.log('account not on chain yet'); process.exit(1); }
console.log('on chain; balance', info.accountAmount.toString());
const r = await fetch(`https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/${address}`, { method: 'PUT' });
console.log('faucet', r.status, (await r.text()).slice(0,300));
for (let i=0;i<30;i++){ await new Promise(s=>setTimeout(s,4000)); const b=(await client.getAccountInfo(A)).accountAmount; if (b.microCcdAmount>0n){ console.log('balance now', b.toString()); break; } }
