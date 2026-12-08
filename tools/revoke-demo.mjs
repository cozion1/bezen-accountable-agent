// The owner's stop switch, end to end, on a throwaway demo agent (the main agent 2001 stays active):
//   1. the demo agent handles one reply,  2. the owner revokes it in the Agent Registry,
//   3. the same agent is started again and refuses to act.
// Usage: node tools/revoke-demo.mjs <demo_token_id>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { connect, call } from '../src/mcp.mjs';
import { sendUpdate, ACCOUNT } from '../src/chain.mjs';
const TOKEN = Number(process.argv[2]);
if (!TOKEN || TOKEN === 2001) throw new Error('Pass a throwaway demo token id, not the main agent.');
fs.writeFileSync('demo-reply.json', JSON.stringify([{ id: 'lead-07', text: 'Can you send me the details by email?' }]));
const run = () => execFileSync('node', ['src/agent.mjs', 'demo-reply.json'], { env: { ...process.env, AGENT_TOKEN_ID: String(TOKEN) }, encoding: 'utf8' });
await connect();
console.log(`--- 1. Demo agent ${TOKEN} is ${(await call('is_active', { network: 'testnet', token_id: TOKEN })).status}. It reads a reply:`);
console.log(run());
const rv = await sendUpdate(await call('build_revoke', { network: 'testnet', token_id: TOKEN, sender: ACCOUNT, reason: 'owner stopped the agent (demo)' }));
console.log(`--- 2. The owner revoked agent ${TOKEN} in the registry. tx ${rv.hash} ok=${rv.ok}`);
console.log(`--- 3. Status is now ${(await call('is_active', { network: 'testnet', token_id: TOKEN })).status}. The agent is started again:`);
console.log(run());
fs.unlinkSync('demo-reply.json');
