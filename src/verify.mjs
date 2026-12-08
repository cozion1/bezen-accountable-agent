// Anyone can run this, with no keys: check the badge and print the on-chain decision log of agent 2001.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { connect, call } from './mcp.mjs';
const TOKEN_ID = Number(process.argv[2] ?? 2001);
await connect();
const agent = await call('agent_of', { network: 'testnet', token_id: TOKEN_ID });
const badge = await call('check_badge', { network: 'testnet', id: agent.token_address });
console.log(`Agent ${TOKEN_ID} (${agent.token_address}) status=${agent.status} owner=${agent.owner_account}`);
console.log(`Verified by Concordium badge valid: ${badge.badge_valid}  issues: ${JSON.stringify(badge.issues)}`);
const count = Number((await call('get_metadata', { network: 'testnet', token_id: TOKEN_ID, key: 'decision/count' }))?.value_text ?? 0);
console.log(`Decisions recorded on chain: ${count}`);
const key = (i) => `decision/${String(i).padStart(4, '0')}`;
for (let i = 1; i <= count; i++) {
  const m = await call('get_metadata', { network: 'testnet', token_id: TOKEN_ID, key: key(i) });
  console.log(' ', key(i), m?.value_text ?? '(missing)');
}

// Optional: check a local run record against the chain. The fingerprint "e:" on chain is the first 16 hex chars
// of SHA-256 over the full reading the agent kept locally, so nobody can edit that record after the fact unnoticed.
const runFile = process.argv[3];
if (runFile) {
  for (const e of JSON.parse(fs.readFileSync(runFile, 'utf8'))) {
    const fp = crypto.createHash('sha256').update(JSON.stringify({ n: e.n, id: e.id, reading: e.reading, at: e.at })).digest('hex').slice(0, 16);
    const chain = (await call('get_metadata', { network: 'testnet', token_id: TOKEN_ID, key: key(e.n) }))?.value_text ?? '';
    console.log(`${key(e.n)} local fingerprint ${fp} ${chain.includes(`e:${fp}`) ? 'MATCHES' : 'DOES NOT MATCH'} the chain`);
  }
}
