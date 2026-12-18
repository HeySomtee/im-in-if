# Release on Render

## Publish or restore the product demo

The [public player](https://im-in-if-8lka.onrender.com/demo/) needs no account or wallet. Vite copies the player, captions, thumbnails and sanitized receipts from `public/demo`. The two MP4s live on the existing disk outside the build. The [route](../src/server/demo.ts) maps each download name to a SHA-256 digest. Only these two media files and listed player assets can be served.

1. Use the approved HD and 4K exports. Check each SHA-256 against `demoMedia`. For a new cut, update the digests, chapter timing, captions and stills together.
2. Stage each MP4 over authenticated SSH under `/var/data/demo-media` as `<digest>.mp4.part`. Verify the remote hash before renaming to `<digest>.mp4`. Keep the previous pair for rollback. Preserve the service’s existing database and Fiber settings.
3. Deploy the reviewed main revision. Open the player signed out, play narration, seek to the wallet chapter, switch to 4K and open **Payment proofs**. A request with `Range: bytes=0-1` to either MP4 should return HTTP 206 and two bytes. A missing file returns 404. Restore the matching export before sharing the link.

For a local copy, use the same digest filenames in `.data/demo-media` or set `IF_DEMO_MEDIA_DIR` to the media directory. The app and its tests also run without the exports. The [HTTP tests](../tests/demo.test.ts) use isolated fixtures.

The owner chose Render for the hosted app. The owner approved Standard plus a 2 GB persistent disk on December 10. The intended workspace, deployment and migrated nodes are verified. [STATUS](STATUS.md) owns current observations and links the sanitized deployment evidence.

## Architecture and cost

`render.yaml` selects one Docker web service on the Standard alias (1 CPU, 2 GB RAM), with a 2 GB persistent disk at `/var/data`. Render's [current plan mapping](https://render.com/articles/set-up-self-hosted-github-actions-runners-on-render#3-choose-a-compute-plan) lists $25/month for this compute tier; [disk pricing](https://render.com/pricing) adds $0.25/GB/month, so the prepared 2 GB disk makes the base $25.50/month before bandwidth, other usage and tax. The owner approved and applied this plan. Review current dashboard charges before creating or changing resources.

Keep the existing SQLite database on this disk rather than introducing a PostgreSQL/Neon migration during the release. This is a single-instance invited testnet demo. Do not enable horizontal scaling. The same container can supervise the three private Fiber nodes; only the web port is exposed. Node RPC stays on loopback. Admitted participants reach one fixed Fiber P2P listener over the app’s same-origin WebSocket connection. Channel funding requires a separate decision. Render's [persistent disks](https://render.com/docs/disks) preserve state across deploys and prevent simultaneous disk-owning instances; deploys can interrupt access briefly.

The [Dockerfile](../Dockerfile) installs pinned Node 24.14.0 and checksum-verifies the official Fiber v0.11.0-rc1 Linux binary. Its allowlisted build context excludes `.env`, databases, node stores, screenshots and runner credentials. It runs as the unprivileged `node` user, with a private mode0700 home SSH directory for Render-managed shell access. Model keys are runtime environment secrets and never build arguments.

## First deployment

1. Connect Render to the private GitHub repository and apply the reviewed `main` Blueprint. Keep automatic deploys off until the release is checked. Review the plan and charges before confirming.
2. Supply OPENAI_API_KEY, ANTHROPIC_API_KEY and MARKET_DATA_PRIMARY_API_KEY through Render's secret environment controls. CoinPaprika needs no key. Never put values in the Blueprint or a PR.
3. Render supplies RENDER_EXTERNAL_HOSTNAME; otherwise set IF_PUBLIC_ORIGIN to the exact HTTPS origin, without a path. The Blueprint bootstraps IF_DATA_DIR at `/var/data/exchange` and FIBER_CONFIG at `/var/data/fiber/app-config.json`. The live migration uses the separate paths below. Production refuses missing origin or relative data paths.
4. The first boot leaves IF_MANAGED_FIBER=0 while the private data is restored. The interface truthfully reports missing Fiber configuration. This bootstrap state is not a completed payment deployment.
5. Use `/healthz` for Render health checks. It checks the database without creating accounts or calling model/payment providers. Test the public HTTPS origin, asset loading and Secure cookies from a clean browser before inviting participants.

## Move the existing testnet nodes once

Never run a Fiber identity on both the PC and Render. Never restore stale channel state over newer payments. Before migration, stop new approvals/payments and wait for every invoice/send to have a known terminal state. Stop the web application so no late account, approval or receipt writes can occur, then take the final consistent application backup:

```sh
node scripts/backup.ts /PRIVATE/NEW-BACKUP.db
```

This opens the existing IF_DATA_DIR database, writes an exclusive mode0600 backup and runs SQLite quick_check. It refuses to overwrite an existing file. Keep the complete original and record its date/revision privately.

Then stop all three Fiber nodes cleanly while the web app stays stopped. Preserve each full `nodes/shop`, `nodes/recipient`, `nodes/protocol` directory (including encrypted keys and store), the exact current app config and its password. Transfer the stopped state only through the account's authenticated [Render SSH/SCP access](https://render.com/docs/ssh). Stage the application DB and complete nodes into a new private tree on the persistent disk. Never overwrite a database while the bootstrap web process has it open. Verify the archive hash and every file hash, SQLite quick_check, runtime ownership and private modes (directories 0700, files 0600) before switching paths. Restrict operator logs and keys to the runtime user; they must not be served by the web app.

The verified live migration uses IF_DATA_DIR=`/var/data/live/exchange`, FIBER_CONFIG=`/var/data/live/fiber/app-config.json`, and IF_FIBER_DATA_ROOT=`/var/data/live/fiber`. The original `/var/data/exchange` remains the bootstrap database. Set these three paths and IF_MANAGED_FIBER=1 together in one environment update/deploy after all local identities have stopped. The existing supervisor checks the imported nodes before starting the web app. Preserve the originals as dated backups, never as parallel running identities.

Automatic Blueprint sync and code deploys are off. `render.yaml` is the first-boot template: review any future Blueprint plan carefully and preserve these live environment overrides. Blindly reapplying its bootstrap paths or IF_MANAGED_FIBER=0 would switch away from the verified state. Deployment scripts and operators must read the active paths, not assume the initial defaults.

Remove optional active `fiber.listening_addrs` and `rpc.ws_listening_addr` settings from the restored node YAML; managed startup rejects them because they could append another listener. Managed nodes explicitly enable synchronous store writes for durable channel updates. Store FIBER_SECRET_KEY_PASSWORD in Render's secret environment. Set IF_MANAGED_FIBER=1 only after the restore is complete. The entrypoint refuses missing state (including an empty CURRENT marker or missing or empty MANIFEST), unexpected node IDs/ports or a missing password. These presence checks cannot detect a stale-but-valid backup; the operator must verify its provenance and terminal payment state. It checks exact pinned version, testnet chain and node identities before starting the app, and reconnects the existing private peer topology without funding channels or sending payments. One process exiting shuts down the group; SIGTERM stops all children.

On Render, inspect existing native and cWBTC receipts read-only, verify the expected three channel identities and balances, then test an ordinary invited non-monetary exchange through restart. New payments still need their own explicit authorization. If migration cannot verify the existing node states, keep payments disabled and diagnose; do not create replacement identities or retry old payouts. The Windows-to-Linux-to-Render migration and a second Render deploy are now verified in [the deployment evidence](evidence/render-release-20261211.json). This proves continuity of the observed state, not permission to restore an old channel backup or send new payments.

## Participant access and recovery

Anyone can browse. Hosted mutations require a one-use, expiring operator invitation. Start the app, then issue a private batch from the service shell:

```sh
node scripts/participants.ts issue /var/data/PRIVATE-INVITES.json 5
```

The command writes codes to a new private mode0600 file, never stdout. Deliver individual codes privately to the intended people; do not record them in the demo or commit them. The app stores only hashes. Default expiry is 7 days. A code belongs to one account after claim; retry by that account succeeds, reuse by another fails. Existing participants sign in with their saved recovery key or linked wallet; admission follows the recovered account.

Revoke the batch with `node scripts/participants.ts revoke /var/data/PRIVATE-INVITES.json`. Revoked accounts cannot mutate even after recovery or presenting another code. Local mode stays usable without invitations. Hosted session creation, rotations, reads/writes and invalid claims are bounded; these are single-instance demo limits, not an internet-scale identity service.

## Provide receiving liquidity for a participant

An admitted person can request a channel from their unlocked browser wallet. The treasury peer waits for an operator decision on each request. A contribution here is the peer’s channel liquidity. The customer still funds and approves the purchase and the provider supplies any outgoing token.

In the private Render service shell, with the service’s existing `FIBER_CONFIG` and `IF_DATA_DIR`, list pending requests. Match the exact customer node key, temporary channel ID and asset with the intended participant. The review command is read-only. Use the amount the operator is prepared to contribute in human asset units. CKB cell reserves and on-chain fees may also be required.

```sh
node scripts/peer-liquidity.ts list
node scripts/peer-liquidity.ts review TEMPORARY_ID CUSTOMER_NODE_PUBKEY ASSET_SYMBOL PEER_CONTRIBUTION
```

An empty list means there is currently no inbound request eligible for manual acceptance. A participant returning after a disconnect can check the original request in [their wallet](WALLETS.md#fund-a-personal-payment-wallet). A connected peer checks both pending and active channels for the original ID or a possible final ID for the same exact asset before the wallet offers recovery.

Only after budget and participant approval, run the following command with the exact digest from that review. It authorizes that single channel contribution. A mismatch requires a fresh review. Fiber’s global auto-accept stays disabled for CKB and UDT channels.

```sh
node scripts/peer-liquidity.ts accept TEMPORARY_ID CUSTOMER_NODE_PUBKEY ASSET_SYMBOL PEER_CONTRIBUTION REVIEW_DIGEST
```

Watch the original channel until funding confirms and each wallet reports a ready channel. The command’s `customerChannelBalance` is the customer’s channel balance after reserves. For example, a test request for 500 CKB reported 400 CKB on that side. Read each channel’s actual balances before counting its sending or receiving capacity. A market quote or publicly displayed inventory cannot supply a missing balance. If the accept response is uncertain, inspect the original node state and private `IF_DATA_DIR/peer-liquidity` decision record. Leave that record in place. [Operator command](../scripts/peer-liquidity.ts) · [Participant wallet steps](WALLETS.md#fund-a-personal-payment-wallet)

For the [two-device cWBTC walkthrough](E2E_GUIDE.md#5-exchange-ckb-for-test-cwbtc), the desktop customer needs 0.000001 test cWBTC of incoming capacity. On a new receive-only request, the desktop contributes zero tokens. The operator reviews that desktop request with asset `CWBTC` and contribution `0.000001`. The phone provider contributes its own outgoing cWBTC to a separate token channel. The operator can review that phone request with `CWBTC` and `0`. Both sides need the appropriate on-chain CKB reserves and fees. Check the four existing balances first. Obtain approval for any new treasury commitment before accepting. The native CKB policy below does not accept token channels.

### Preapprove two testnet channels

For a coordinated pilot rehearsal, the operator can preapprove the buyer and seller’s exact Fiber node public keys. The hosted app checks the private [policy](../scripts/peer-auto-accept.ts) every five seconds and accepts one eligible inbound CKB channel per role. Each customer still reviews and commits their funding in the wallet. The buyer slot commits 100 test CKB from the treasury for the peer reserve. The seller slot commits 101 test CKB for the reserve and 1 test CKB of incoming capacity. The combined treasury contribution is capped at 201 test CKB, with required on-chain fees separate.

After approving that budget, set the private file at `IF_DATA_DIR/peer-auto-accept.json`. Use network `CKB testnet`, a UTC ISO `expiresAt` within 24 hours, and `buyer` and `seller` fields containing their distinct compressed Fiber node public keys. `node scripts/peer-auto-accept.ts check` previews matching pending requests without funding. Removing the file or letting it expire stops new acceptances. Both browser wallets must stay connected while opening.

The service writes a private intent for each slot before acceptance. A lost reply keeps the slot consumed until you inspect the original acceptance and channel state. A restart, a changed policy or a fresh temporary channel ID cannot spend that slot again. Wait for **CKB channel · ready** on both sides before retrying the original Fit.

## Operating boundary

### Operate the order capacity queue

Participants request capacity for an approved order, a paid Fit, or an explicit wallet target. The service binds each request to its authenticated participant, signed Fiber node, exact currency, directions and ceilings. Browse the private queue with `node scripts/capacity-queue.ts` in the service shell. A **peer-review** request has a verified new temporary channel ID. A **starting** request is still negotiating. Check the existing reference before taking any funding action.

For a manual review, follow the **peer-liquidity.ts review** procedure above using that channel ID, node, currency and current additional receiving amount. For a native channel also include the operator's CKB cell reserve in the contribution. For a token channel reserve CKB separately. Wait for both ends to report a ready enabled channel. A shareable request ID or an acceptance record alone is insufficient.

If an order ends during setup, use `node scripts/capacity-queue.ts` to find the original request, then `node scripts/peer-liquidity.ts list` and the peer’s private channel history to identify it by node, exact asset and reference. A never-started approval can be withdrawn in the wallet. An unsigned negotiation can be allowed to expire. Keep or return an already funded channel through the original wallet’s channel controls. Reconnect the participant wallet so the observer can reconcile an enabled or closed channel for the original reference. It reconciles even after the trade ends. A missing channel, unknown acceptance result or closed temporary ID with an unresolved final receipt leaves the request locked for investigation. Preserve the original intent, peer database and signatures.

If Fiber aborts token-channel funding before it creates a transaction, its final record can lose the token script. The observer can still close the request when the operator’s own node reports the assigned final ID, the same participant, `Closed/FUNDING_ABORTED`, and an explicitly empty outpoint on the disabled acceptor channel. Fiber can return this record in `list_channels` with `only_pending: true` even after the participant disconnects. The acceptance remains charged to its original operator budget. The participant can review a fresh request. [Reconciliation regression](../tests/capacity-provisioning.test.ts)

To opt into budgeted acceptance for arbitrary participants, set `IF_CAPACITY_POLICY_FILE` to the absolute path of a private JSON file on persistent storage. Use a dedicated, pre-funded testnet peer. Leave the old two-node pilot policy and Fiber's native auto-accept disabled on this peer. The normal service can observe pending requests with no policy file. The operator configuration has these fields.

| Field | Operator decision |
| --- | --- |
| `network`, `operatorNode` | Literal `CKB testnet` and the dedicated node's lowercase compressed public key. |
| `id`, `expiresAt` | Unique budget name and future UTC expiration. Reusing the name preserves all previous debits. |
| `participants` | An object with `nodes` listing the exact approved public keys. An explicitly approved general pilot may use the literal `all-admitted`. |
| `maxChannels`, `maxPerParticipant` | Positive limits on acceptances for the policy and for each participant. |
| `totalPeerUnits` | Map of exact resource IDs to lifetime contribution caps in base-unit decimal strings. Use the values from the private queue. For CKB, the contribution includes the peer reserve. |
| `maxHotWalletCkb` | Maximum CKB in all on-chain cells owned by this operator lock, including CKB inside token cells, in shannons. |
| `totalCkbExposure` | Cumulative worst-case CKB exposure in shannons. Fiber's acceptance RPC takes no absolute network-fee ceiling, so each acceptance debits the entire observed hot-wallet balance against this budget. |

Keep other funds and future deposits away from a policy-funded wallet while it is enabled. Check remaining token inventory and CKB reserves before enabling it. Removing the file stops new decisions. Existing intents and completed channels remain in the persistent ledger. Ambiguous RPC outcomes consume their budget slot. Inspect the original channel on the peer before acting manually. `IF_CAPACITY_MAX_FUNDING_FEE` sets the ceiling offered for each participant-signed funding transaction in shannons; its default is one test CKB. The browser verifies the actual on-chain transaction against the approved asset, reserve and absolute fee before signing. [Capacity policy](../src/server/capacity-operator.ts) · [Wallet steps](WALLETS.md#set-capacity-for-an-order)

Sessions use HttpOnly/Secure/SameSite=Strict cookies. Requests validate the canonical host and origin; proxy headers cannot select a signing domain. CSP, HSTS and other response headers are applied in hosted mode. Browser CSP compatibility and actual installed JoyID/UTXO Global prompts must be verified on the public origin; ephemeral signing tests do not prove an installed wallet.

New payment wallets run in the participant’s browser on the isolated `/wallet` page. The `/fund-wallet` page lets an external CKB wallet review and sign an on-chain deposit. Each participant needs their own test assets and directional channel liquidity. The hosted peer and treasury receive participant connections and reserve and collect success fees. The original server-operated wallets retain the December 10 rehearsal records. [Payment wallet](WALLETS.md) · [Fee rules](FIBER_PRODUCT_CONTRACT.md)

Back up the SQLite database and complete stopped Fiber state as separate private artifacts. Render disk snapshots are useful, but an older channel backup must never replace newer state after payments. Keep rollback code-compatible with the existing database; don't roll payment state backward. Preserve receipt hashes and reconcile uncertain outcomes before any retry.

## Verification before the single owner E2E

Fresh dependencies, typecheck/tests/build, isolated Linux invitation/room/backup/restart checks, public TLS, Render storage/redeploy verification, account continuity and migrated-node receipt inspection are recorded in STATUS. Actual installed-wallet prompts remain unverified and belong in the consolidated owner pass. Do not require the owner to repeat a broad E2E just because an engineering migration step was left unfinished.
