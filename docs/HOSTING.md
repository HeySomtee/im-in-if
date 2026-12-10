# Release on Render

The owner chose Render for the hosted app. The owner approved Standard plus a 2 GB persistent disk on December 10. The Render account connection is verified; the intended workspace and deployment still need verification. This guide describes the prepared deployment; STATUS owns what has actually been run.

## Architecture and cost

`render.yaml` selects one Docker web service on the Standard alias (1 CPU, 2 GB RAM), with a 2 GB persistent disk at `/var/data`. Render's [current plan mapping](https://render.com/articles/set-up-self-hosted-github-actions-runners-on-render#3-choose-a-compute-plan) lists $25/month for this compute tier; [disk pricing](https://render.com/pricing) adds $0.25/GB/month, so the prepared 2 GB disk makes the base $25.50/month before bandwidth, other usage and tax. Confirm the dashboard total before creation. No Render resource has been created by the preparation work.

Keep the existing SQLite database on this disk rather than introducing a PostgreSQL/Neon migration during the release. This is a single-instance invited testnet demo. Do not enable horizontal scaling. The same container can supervise the three private Fiber nodes; only the web port is exposed. Node RPC/P2P stay on loopback. Render's [persistent disks](https://render.com/docs/disks) preserve state across deploys and prevent simultaneous disk-owning instances; deploys can interrupt access briefly.

The [Dockerfile](../Dockerfile) installs pinned Node 24.14.0 and checksum-verifies the official Fiber v0.11.0-rc1 Linux binary. Its allowlisted build context excludes `.env`, databases, node stores, screenshots and runner credentials. It runs as the unprivileged `node` user, with a private mode0700 home SSH directory for Render-managed shell access. Model keys are runtime environment secrets and never build arguments.

## First deployment

1. Connect Render to the private GitHub repository and apply the reviewed `main` Blueprint. Keep automatic deploys off until the release is checked. Review the plan and charges before confirming.
2. Supply OPENAI_API_KEY, ANTHROPIC_API_KEY and MARKET_DATA_PRIMARY_API_KEY through Render's secret environment controls. CoinPaprika needs no key. Never put values in the Blueprint or a PR.
3. Render supplies RENDER_EXTERNAL_HOSTNAME; otherwise set IF_PUBLIC_ORIGIN to the exact HTTPS origin, without a path. IF_DATA_DIR is `/var/data/exchange`; FIBER_CONFIG is `/var/data/fiber/app-config.json`. Production refuses missing origin or relative data paths.
4. The first boot leaves IF_MANAGED_FIBER=0 while the private data is restored. The interface truthfully reports missing Fiber configuration. This bootstrap state is not a completed payment deployment.
5. Use `/healthz` for Render health checks. It checks the database without creating accounts or calling model/payment providers. Test the public HTTPS origin, asset loading and Secure cookies from a clean browser before inviting participants.

## Move the existing testnet nodes once

Never run a Fiber identity on both the PC and Render. Never restore stale channel state over newer payments. Before migration, stop new approvals/payments and wait for every invoice/send to have a known terminal state. Stop the web application so no late account, approval or receipt writes can occur, then take the final consistent application backup:

```sh
node scripts/backup.ts /PRIVATE/NEW-BACKUP.db
```

This opens the existing IF_DATA_DIR database, writes an exclusive mode0600 backup and runs SQLite quick_check. It refuses to overwrite an existing file. Keep the complete original and record its date/revision privately.

Then stop all three Fiber nodes cleanly while the web app stays stopped. Preserve each full `nodes/shop`, `nodes/recipient`, `nodes/protocol` directory (including encrypted keys and store), the exact current app config and its password. Transfer the stopped state only through the account's authenticated [Render SSH/SCP access](https://render.com/docs/ssh). Restore the application DB as `/var/data/exchange/board.db` and the complete nodes under `/var/data/fiber/nodes/`. Restrict permissions to the runtime user; operator logs and keys must not be served by the web app.

Remove optional active `fiber.listening_addrs` and `rpc.ws_listening_addr` settings from the restored node YAML; managed startup rejects them because they could append another listener. Managed nodes explicitly enable synchronous store writes for durable channel updates. Store FIBER_SECRET_KEY_PASSWORD in Render's secret environment. Set IF_MANAGED_FIBER=1 only after the restore is complete. The entrypoint refuses missing state (including an empty CURRENT marker or missing or empty MANIFEST), unexpected node IDs/ports or a missing password. These presence checks cannot detect a stale-but-valid backup; the operator must verify its provenance and terminal payment state. It checks exact pinned version, testnet chain and node identities before starting the app, and reconnects the existing private peer topology without funding channels or sending payments. One process exiting shuts down the group; SIGTERM stops all children.

On Render, inspect existing native and cWBTC receipts read-only, verify the expected three channel identities and balances, then test an ordinary invited non-monetary exchange through restart. New payments still need their own explicit authorization. If migration cannot verify the existing node states, keep payments disabled and diagnose; do not create replacement identities or retry old payouts. Actual Windows-to-Render node-store migration remains unverified until performed.

## Participant access and recovery

Anyone can browse. Hosted mutations require a one-use, expiring operator invitation. Start the app, then issue a private batch from the service shell:

```sh
node scripts/participants.ts issue /var/data/PRIVATE-INVITES.json 5
```

The command writes codes to a new private mode0600 file, never stdout. Deliver individual codes privately to the intended people; do not record them in the demo or commit them. The app stores only hashes. Default expiry is 7 days. A code belongs to one account after claim; retry by that account succeeds, reuse by another fails. Existing participants sign in with their saved recovery key or linked wallet; admission follows the recovered account.

Revoke the batch with `node scripts/participants.ts revoke /var/data/PRIVATE-INVITES.json`. Revoked accounts cannot mutate even after recovery or presenting another code. Local mode stays usable without invitations. Hosted session creation, rotations, reads/writes and invalid claims are bounded; these are single-instance demo limits, not an internet-scale identity service.

## Operating boundary

Sessions use HttpOnly/Secure/SameSite=Strict cookies. Requests validate the canonical host and origin; proxy headers cannot select a signing domain. CSP, HSTS and other response headers are applied in hosted mode. Browser CSP compatibility and actual installed JoyID/UTXO Global prompts must be verified on the public origin; ephemeral signing tests do not prove an installed wallet.

Fiber custody stays with the operator. The release uses already funded testnet channels. Participant invitations and account signatures do not fund a node, expose keys or authorize payments. External-wallet channel funding and a general custodial deposit/withdrawal product are not implemented. Use only synthetic/demo obligations and testnet funds for this release.

Back up the SQLite database and complete stopped Fiber state as separate private artifacts. Render disk snapshots are useful, but an older channel backup must never replace newer state after payments. Keep rollback code-compatible with the existing database; don't roll payment state backward. Preserve receipt hashes and reconcile uncertain outcomes before any retry.

## Verification before the single owner E2E

The prepared Linux image must pass fresh dependencies, typecheck/tests/build, invitation/recovery, persistent room state after restart, consistent backup and public-origin checks. The public deployment additionally needs real TLS, Render storage/redeploy verification, migrated-node identity/receipt inspection and installed-wallet prompts. Only after those gates are ready should the owner receive the consolidated end-to-end correction pass.
