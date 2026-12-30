# OrbitEscrow v48 Full Platform Audit — 2026-12-30
Method: walked payer + freelancer + owner journeys end-to-end in code/UI: discover → connect → profile/backend sign-in → faucet → create space/sign budget → invite → agree → task → lock+fee → deliver → revision/accept → claim-release fee → reclaim/refund/settlement/appeal → chat/notifications → transactions → admin.

## Scenario table (status before → v48)
| Scenario | Before | v48 |
|---|---|---|
| Landing/pricing/security/FAQ honesty | Strong; privacy page stale ("no backend") | FIXED privacy to live Backend Mode + deletion/export |
| Connect/profile/backend sign-in/faucet | Albedo only, profile pic upload, faucet | Kept; recovery guidance added |
| Create space budget sign | Sign before create | Kept; budget allocation panel prevents double-count |
| Tasks exceed budget | budgetCheck existed, not visible | FIXED allocation check: allocated/remaining/%/over-budget alert |
| Invite pending/agree/cancel/wrong wallet | Wallet-address only | + 7-day expiry + renew expired invites |
| Member remove / leave | Remove existed, leave missing | FIXED leave (creator blocked, locked-escrow member blocked) |
| Task edit/delete/assign/deadline | Edit draft, delete, assign | + Cancel draft (locked blocked), split-milestones calculator |
| Lock fee / insufficient / duplicate lock | 0.5% shown, balance check, balanceId guard | Kept; offline warning added |
| Deliverable/revision/accept | Types, revision, accept | Revision limit 3 stated in Terms; evidence = in-task record |
| Claim release fee / reclaim / refund / split | 0.5% net, reclaim no fee, refund, settlement | Kept, receipt shows fees/net |
| Dispute/appeal 2-of-3 | CS appeal + admin resolution record | Kept honest: Soroban co-sign roadmap |
| Chat/notifications/activity | Mini chat, alerts, activity feed | Kept |
| Transactions/receipts/CSV | Explorer links, CSV/JSON export | + per-transaction Receipt download |
| Support (non-task) | Appeal only | FIXED support ticket form/ID/status + backend table migration |
| Data export/deletion/recovery | Clear local only | FIXED export my data JSON, deletion request, lost-device guide |
| Trust/profile | Ratings existed | + trust summary (completed/locked/disputes) in Profile |
| Deadline timezone | Local only in places | deadlineLabel local+UTC; Terms state UTC predicate |
| Offline/error states | Toasts | + offline/online banner toasts |
| Suspended user/space, admin/fees/audit | v47 owner admin | Kept owner-only RLS |
| Mobile/laptop overflow/icons/nav | v46 fix, centred icons | Re-screenshotted 390 + 1440, no clipping |

## Roadmap (labelled, not faked)
Soroban approval escrow + 2-of-3 arbitration co-sign; auto-release after acceptance window; ownership transfer; mainnet USDC + off-ramp; email/push deadline reminders (in-app reminders exist); additional wallets phone-tested one by one; public job board only if owner chooses.

## Money logic verdict
Budget reserve is planning reserve; each task locks own claimable balance — allocation panel now makes double-count visible. Fees 0.5% lock (payer pays amount+fee, full amount locked) + 0.5% release (freelancer net), reclaim no release fee. Duplicate lock blocked by balanceId; claim/reclaim settled on-chain once.
