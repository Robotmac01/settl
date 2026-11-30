# Settl

Stablecoin invoices and pay links with optional escrow on QIE. Hackathon track: Commerce & Real World.

## Setup
```bash
npm install
cp .env.example .env        # add PRIVATE_KEY of a funded deployer wallet
npm test                    # run contract tests first
npm run deploy:testnet      # then deploy:mainnet; writes frontend/src/deployment.json
```
Verify the source on the QIE explorer (mainnet.qie.digital), then:

Accounts and invoice history use Supabase:
1. Create a Supabase project, then run `supabase/schema.sql` in the SQL editor.
2. Copy the project URL and anon key into `frontend/.env.local` (see `.env.example`).
3. Email/password signup is enabled. Email confirmation is currently disabled so new users can sign in without confirmation emails. To verify email addresses, configure custom SMTP in Supabase Auth and enable email confirmation.

```bash
cd frontend
npm install
cp .env.example .env.local  # Supabase keys + VITE_STABLE_* from docs.qie.digital
npm run dev                 # deploy with Vercel: root directory = frontend, add the same env vars
```

## Notes
- Mainnet: chain 1990, RPC https://rpc2mainnet.qie.digital/ (see https://docs.qie.digital/getting-started-with-qie-blockchain/4.-access-mainnet-or-testnet.md).
- Contract: `contracts/SettlInvoice.sol`. `token = address(0)` is native QIE.
- Mainnet contract: `0x11594727da615ef628e6f0a71f3f86824bcf4d6b`.
- Live app: https://settl-gold.vercel.app
- Routes are hash-based (`#/pay/1`), so no Vercel rewrites are needed.

## Mainnet deployment

1. Copy `.env.example` to `.env`.
2. Set `PRIVATE_KEY` to a dedicated deployer wallet funded with QIE for gas.
3. Run `npm run deploy:mainnet`.
4. Keep the private key in `.env`; never commit or paste it into the repository or chat.
5. Verify the deployed contract in the [QIE Mainnet explorer](https://mainnet.qie.digital/).

The deploy script refuses to run unless it is connected to chain 1990 and the deployer wallet has a positive balance.
