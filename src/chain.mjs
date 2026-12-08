// Signs and submits transactions with the agent owner's testnet account.
// Keys are derived from SEED_PHRASE (env or .env). Nothing secret is printed.
import fs from 'node:fs';
import { ConcordiumHdWallet, AccountAddress, ContractAddress, ReceiveName, Parameter, CcdAmount, Energy,
  TransactionExpiry, Transaction, buildBasicAccountSigner, TransactionHash } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

export const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl());
const envFile = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const fromEnv = (k) => process.env[k] ?? envFile.match(new RegExp(`${k}="?([^"\\n]+)"?`))?.[1];

export const ACCOUNT = fromEnv('CONCORDIUM_ACCOUNT');
const IP_INDEX = Number(fromEnv('CONCORDIUM_IP_INDEX') ?? 0);

let signer;
function getSigner() {
  if (!signer) {
    const seed = fromEnv('SEED_PHRASE');
    if (!seed) throw new Error('SEED_PHRASE is not set (see tools/create-testnet-account.mjs)');
    const w = ConcordiumHdWallet.fromSeedPhrase(seed, 'Testnet');
    signer = buildBasicAccountSigner(w.getAccountSigningKey(IP_INDEX, 0, 0).toString('hex'));
  }
  return signer;
}

const header = async () => {
  const sender = AccountAddress.fromBase58(ACCOUNT);
  return { sender, nonce: (await client.getNextAccountNonce(sender)).nonce,
           expiry: TransactionExpiry.fromDate(new Date(Date.now() + 300_000)) };
};

/** Sign and submit a sign-ready payload returned by the Agent Registry MCP server. */
export async function sendUpdate(p) {
  const tx = Transaction.updateContract({
    amount: CcdAmount.zero(),
    address: ContractAddress.create(p.contract_address.index, p.contract_address.subindex),
    receiveName: ReceiveName.fromString(p.receive_name),
    message: Parameter.fromHexString(p.parameter_hex),
  }, Energy.create(p.suggested_energy ?? 30000)).addMetadata(await header()).build();
  const hash = await client.sendTransaction(await Transaction.signAndFinalize(tx, getSigner()));
  const res = await client.waitForTransactionFinalization(hash);
  return { hash: TransactionHash.toHexString(hash), ok: !res.summary.rejectReason };
}
