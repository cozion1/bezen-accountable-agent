// BEZEN Reply Reader, accountable edition.
// For each prospect reply: (1) check in the Concordium Agent Registry that this agent is still Active,
// (2) read the reply with the BEZEN reply-reader skill, (3) record the decision on chain
// (the decision and two fingerprints, never the reply text), (4) only then act.
import fs from 'node:fs';
import crypto from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { connect, call } from './mcp.mjs';
import { sendUpdate, ACCOUNT } from './chain.mjs';

const TOKEN_ID = Number(process.env.AGENT_TOKEN_ID ?? 2001);
const SKILL_URL = 'https://raw.githubusercontent.com/cozion1/bezen-marketplace/master/plugins/bezen-replies/skills/bezen-reply-reader/SKILL.md';
const MODEL = process.env.BEZEN_MODEL ?? 'claude-haiku-5-5';
const EXPLORER = 'https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=';

const replies = JSON.parse(fs.readFileSync(process.argv[2] ?? 'replies.json', 'utf8'));
const skillRes = await fetch(SKILL_URL);
if (!skillRes.ok) throw new Error(`Could not load the reply-reader skill (${skillRes.status})`);
const skill = (await skillRes.text()).replace(/^---[\s\S]*?---\n/, '');
const system = skill + '\n\nThe reply may be in English. When it is, write every field in English, and use these English values for "sort": "yes" | "no" | "question". Keep the JSON keys exactly as specified.';
const anthropic = new Anthropic();
await connect();

const SENDS = ['auto', 'human', 'none'];
async function readReply(text) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const msg = await anthropic.messages.create({ model: MODEL, max_tokens: 1500, system,
      messages: [{ role: 'user', content:
        `You are the reply-reader described in the system prompt. Read this prospect reply and return ONLY the JSON object ` +
        `with the keys sort, state, protecting, dont, action, send, message. No other text.

Prospect reply:
"""${text}"""` }] });
    const raw = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
    try {
      const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
      if (SENDS.includes(j.send) && j.state) return j;
      console.error(`  (attempt ${attempt}: reading missing send/state)`, raw.slice(0, 300));
    } catch (e) { console.error(`  (attempt ${attempt}: could not parse the reading: ${e.message})`, raw.slice(0, 300)); }
  }
  throw new Error('The model did not return a valid reading; nothing was recorded or sent.');
}

const log = [];
let seq = Number((await call('get_metadata', { network: 'testnet', token_id: TOKEN_ID, key: 'decision/count' }))?.value_text ?? 0);

for (const r of replies) {
  // 1. Accountability gate: the owner can stop this agent by revoking it in the registry.
  const st = await call('is_active', { network: 'testnet', token_id: TOKEN_ID });
  if (!st.active) { console.log(`Agent ${TOKEN_ID} is ${st.status} in the registry. Stopping before reply ${r.id}.`); break; }

  // 2. Read the reply.
  const reading = await readReply(r.text);

  // 3. Record the decision on chain BEFORE acting. Never the reply text: only the decision and two fingerprints.
  //    entry_sha256 fingerprints the full reading kept in runs/, so the local record can be checked against the chain.
  seq += 1;
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
  const full = { n: seq, id: r.id, reading, at: new Date().toISOString() };
  const onchain = `${seq}|${reading.send}|r:${sha(r.text)}|e:${sha(JSON.stringify(full))}|${Math.floor(Date.now() / 1000)}`;
  const key = `decision/${String(seq).padStart(4, '0')}`;
  const tx = await sendUpdate(await call('build_set_metadata', { network: 'testnet', token_id: TOKEN_ID, sender: ACCOUNT, key,
                                                                 value_hex: Buffer.from(onchain).toString('hex') }));
  if (!tx.ok) throw new Error(`The chain rejected log entry ${key}; nothing was sent for ${r.id}.`);
  const c = await sendUpdate(await call('build_set_metadata', { network: 'testnet', token_id: TOKEN_ID, sender: ACCOUNT, key: 'decision/count',
                                                                value_hex: Buffer.from(String(seq)).toString('hex') }));
  if (!c.ok) throw new Error('The chain rejected the log counter update.');

  // 4. Act on the decision.
  const action = reading.send === 'auto' ? 'SEND the next message automatically'
               : reading.send === 'human' ? 'HAND OFF to a human, nothing is sent'
               : 'SEND NOTHING (remove from list)';
  console.log(`\n[${r.id}] "${r.text}"\n  state: ${reading.state}\n  protecting: ${reading.protecting}\n  decision: ${action}`);
  if (reading.send === 'auto') console.log(`  message: ${reading.message}`);
  console.log(`  on chain: ${key}  ${EXPLORER}${tx.hash}`);
  log.push({ ...full, key, onchain, tx: tx.hash });
}
fs.mkdirSync('runs', { recursive: true });
fs.writeFileSync(`runs/run-${Date.now()}.json`, JSON.stringify(log, null, 2));
