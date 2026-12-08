# BEZEN Reply Reader: an accountable sales-reply agent on Concordium

**Concordium Trusted Agents Hackathon (Encode Club), December 2026. Solo builder: Zion Cohen, BEZEN (Israel).**

## The problem

Sales teams now let AI agents answer prospects' email replies. A prospect writes back "Where did you get my email? This is spam", and an agent that only sorts replies into yes / no / question may answer that person automatically. Afterwards nobody can show:

- which agent made that decision,
- which human or company stands behind that agent,
- what the agent decided, and when, without storing the prospect's private email in some log.

## What this agent does

The BEZEN Reply Reader reads a prospect's reply before anyone answers it. For each reply it decides one of three things:

| Decision | Meaning |
|---|---|
| `auto` | The next message may be sent automatically. The agent drafts it. |
| `human` | A person must handle this reply (for example anger or suspicion). Nothing is sent. |
| `none` | Send nothing, remove the person from the list (for example "please remove me"). |

On Concordium, the agent becomes accountable in four ways:

1. **It has a verified identity.** The agent is registered in the Concordium Agent Registry (CIS-8004, token 2001). Its public Agent Card carries a valid **Verified by Concordium** badge, so anyone can check which Concordium account owns it. Every Concordium account is backed by an identity issued by an identity provider. Here the provider is the testnet test provider.
2. **It records every decision before it acts.** Each decision is written to the agent's own record in the registry, as on-chain metadata (`decision/0001`, `decision/0002`, ...). The reply text never goes on chain. Each entry holds only the decision, a fingerprint of the reply, and a fingerprint of the agent's full local reading.
3. **Its owner can stop it.** Before every reply, the agent checks in the registry that it is still Active. If the owner revokes it, the agent refuses to act. This is demonstrated end to end on a separate demo agent (token 2002), so that the main agent stays active.
4. **Anyone can check it, with no keys.** `npm run verify` checks the badge and prints the on-chain decision log. It can also prove that the agent's local records were not edited afterwards.

## Check it yourself (one click each)

- **Badge check** (Concordium's own service): https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9XqBaPzbydZm2Wkpg3 , expected result `"badge_valid": true`
- **The agent's registration transaction** on CCDScan: https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=f9d4a4f1d11536573f7424c39c378be5ca5131acccd5a3c6b5dfa6318cbdd3a8
- **A recorded hand-off to a human** (the "this is spam" reply, `decision/0002`): https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=8bd3d13efc62381e3ef63fb5b14a19c13a4f24443a6600298a748799668309fb
- **The owner revoking the demo agent 2002**: https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=d9555799e5b4637017dd184737c9c0d6352a5bc3d321bd21328b53b15e1893d8
- **The owner account**: https://testnet.ccdscan.io/?dcount=1&dentity=account&daddress=3ibMtMrsA39E75eiTSMyTVXiUfdEpFBAvsnDG2PdY3jAHDtpv1

## Concordium components used

| Concordium component | What the agent does with it | Why the agent needs it |
|---|---|---|
| **Agent Registry (CIS-8004)** | The agent is registered as token 2001 (address `JyP9XqBaPzbydZm2Wkpg3`). Its Agent Card URL and the card's SHA-256 are pinned on chain. | Gives the agent a persistent identity that is not just a name in a config file. |
| **Verified by Concordium badge** | The Agent Card carries the badge extension. Concordium's badge check passes all 15 checks. | Another agent or a buyer can confirm, before trusting the agent, which accountable account stands behind it. |
| **Registry metadata as a decision log** | Every decision is written as `decision/NNNN` on the agent's own token, before the agent acts. | The record is tied to the agent's identity and cannot be edited afterwards. No private text is stored on chain. This supports EU AI Act Article 12 record keeping. |
| **Registry status as a stop switch** | The agent calls `is_active` before every reply and stops if it has been revoked. | The owner can stop the agent from the registry, without access to the server where the agent runs. |
| **Agent Registry MCP server** (hosted) | All registry reads and all sign-ready payloads come from `agent-registry-mcp.concordium.com/mcp`. The agent signs them locally. | The same MCP interface lets other agents look up this agent and its badge. |
| **Concordium ID** (testnet identity provider) | The owner account was created from an identity issued by the testnet identity provider, with a script and no browser wallet (`tools/testnet-account/`). | Every account that owns an agent is backed by an identity. |

## The run recorded on chain

Six example replies (`replies.json`), read by the agent on 8 December 2026 and recorded on agent 2001:

| # | Reply | Agent's reading | Decision |
|---|---|---|---|
| 1 | "Sounds interesting, but not right now. Maybe after the holidays." | Avoiding commitment. The lead is still alive. | `auto`: a small step with no commitment |
| 2 | "Where did you get my email address? This is spam." | Anger or suspicion | `human`: nothing sent |
| 3 | "Please remove me from your list." | Removal request | `none`: removed, nothing sent |
| 4 | "When can we talk? I want to see how it works with our support inbox." | Real interest | `human`: a person sets up the call and checks the fit first |
| 5 | "We already work with another vendor for this, thanks." | Already committed to a vendor | `auto`: one short message that leaves the door open |
| 6 | "I need to check with my partner first." | Someone else decides | `auto`: offers a summary to forward to the partner |

The full readings are in `runs/main-agent-2001.json`. `node src/verify.mjs 2001 runs/main-agent-2001.json` shows that each one matches its fingerprint on chain.

## How it works

```
reply ──► is the agent still Active in the registry? ── no ──► stop, do nothing
              │ yes
              ▼
        read the reply (BEZEN reply-reader skill, Claude Haiku 5.5)
              │
              ▼
        write decision/NNNN on token 2001:  n | auto/human/none | reply fingerprint | reading fingerprint | time
              │   (if the chain rejects the entry, the agent stops: nothing is sent without a record)
              ▼
        act: send the drafted message / hand off to a human / send nothing
```

The reading itself uses the public BEZEN reply-reader skill:
https://github.com/cozion1/bezen-marketplace/blob/master/plugins/bezen-replies/skills/bezen-reply-reader/SKILL.md

## Run it

Node 20 or newer.

```
npm install

# 1. Read-only check, no keys needed:
npm run verify                                       # badge + on-chain decision log of agent 2001
node src/verify.mjs 2001 runs/main-agent-2001.json   # also check the local records against the chain

# 2. Run the agent (needs the owner's testnet account and an Anthropic API key):
export ANTHROPIC_API_KEY=...
export SEED_PHRASE="..."          # owner account, created with tools/testnet-account/
export CONCORDIUM_ACCOUNT=...     # its address
export AGENT_TOKEN_ID=...         # your registered agent
node src/agent.mjs replies.json

# 3. The stop switch, on a throwaway agent you own:
node tools/revoke-demo.mjs <demo_token_id>
```

`tools/testnet-account/` creates a testnet identity and account with a script, with no browser wallet: an identity request to the testnet identity provider, the provider's test form, credential deployment, then the faucet. We needed this because the browser wallet asks the user to write down 24 recovery words and type them back, and our builder works with one hand.

## Path to production (mainnet)

1. **Owner identity:** the owner account would come from a real identity provider, or the company's LEI identity through Global FinReg, instead of the testnet test provider. The badge then points to a real, accountable owner.
2. **Keys:** the signing key would move from a local seed file to a wallets-as-a-service provider (for example Dfns) or a hardware-backed signer. Only the agent's server could request signatures.
3. **Fees:** each decision record costs a small CCD fee. With sponsored transactions, the company pays these fees, and the people running the sales tool never see a fee prompt.
4. **Volume:** a team that handles thousands of replies a day would record decisions in batches (one fingerprint over many decisions), and keep the per-decision records off chain behind that fingerprint.
5. **Who uses it:** BEZEN already offers the reply reader as a Claude Code plugin and as an MCP tool for sales automations. The accountable version would be offered to teams that must show regulators or customers how their AI agents made decisions.

## Limits (honest)

- This runs on testnet. The owner identity comes from the testnet test provider, with fictional attributes.
- Six example replies, one run. The reading depends on a language model and may differ between runs.
- During the run, the model's answer for one reply was cut off and had to be retried. If both attempts fail, the agent records nothing and sends nothing.
- Registry metadata keys named `log/...` on token 2001 are left over from development. Some of those writes were rejected because the value was too long. The clean decision log is `decision/...`.
- The demo does not send email. "Send" means the message the agent drafted and would send.

## Files

- `src/agent.mjs`: the agent (registry check, reading, on-chain record, action)
- `src/chain.mjs`: signs and submits the registry payloads with the owner account
- `src/mcp.mjs`: a minimal client for Concordium's hosted Agent Registry MCP server
- `src/verify.mjs`: the keyless public check
- `tools/revoke-demo.mjs`: the stop switch demo
- `tools/testnet-account/`: creates a testnet identity and account without a browser wallet
- `agent-card.json`: the Agent Card, served byte for byte. Its SHA-256 is pinned on chain.
- `runs/`: the agent's local records for the main run and the demo agent

MIT License.
