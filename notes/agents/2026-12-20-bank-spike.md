# Unattended sync review · dadeto-shbp · 20 December 2026

**No-go in the shared project.** We cannot demonstrate that ordinary deployment,
build and administrative paths are excluded. Keep the experiment local. No live
credentials, grants, schedules, Dot changes or deployment are proposed for approval
as part of this patch.

## Reproduce the offline experiment

From the repository root on Linux with Python 3, run

```sh
timeout 20 python3 -IB scripts/bank_spike/test_sync.py
store=$(mktemp -d)
timeout 5 python3 -IB scripts/bank_spike/sync.py "$store" manual fern
timeout 5 python3 -IB scripts/bank_spike/sync.py "$store" scheduled fern
```

11 tests passed. Each worker in the replay test starts with an empty environment
and working directory. Counts are uploads then confirmed creates.

| Scenario | First | Retry |
| --- | --- | --- |
| fern-1 manual then scheduled | 1 1 | 0 0 |
| overlapping triggers | one 1 1 | other 0 0 |
| exit after backup readback | no checkpoint or ledger | 0 1 |
| timeout after ledger commit | intent only in progress store | 0 0 |
| absent confirmation | held | held without second attempt |

One immutable statement per account, at most 16 rows and 32 ledger candidates.
Use a trusted private temporary directory. The digest identifies the statement
and acts as completion marker. Changed statements require review. The fake ACL
is metadata. Local advisory locks and atomic renames model process death on one
host only. They prove neither power-loss durability nor distributed exclusion.
The fake session uses synthetic day numbers. Renew by updating only that bank's
expiry in the injected provider. Pending rows have no ledger effect.

A timeout exposed a distinction between an empty ledger and an unconfirmed
create. The worker persists intent before calling create, then requires exact
readback before clearing it. Preserve this failure test when replacing adapters.
The offline tests reject socket and child process events in fresh workers, check
the import list, credential canary and deployment references. They are local
tests, outside the JS test discovery path.

## Access evidence and decision matrix

Baseline ef83e0a09bbf3c49376b0df36d2677a99ce459b9. Read-only function inventory
confirmed the project by a known production function. All 199 functions,
including 35 production functions, used Compute default for builds and zero
used it at runtime. This agrees with dadeto-sqgp. Project IAM policy read was
denied. Terraform account policy read failed. Policy Troubleshooter was absent
from the 68 enabled services returned. No services were enabled.

Every cell describes **potential access or a proposed limit**. Effective access
is unknown throughout, including inherited allow/deny policies, group expansion,
conditions, federation and impersonation. A blank grant in source cannot prove
denial. No sync resources exist in this patch.

| Principal | IAM, actAs and token paths | Job run, overrides, changes and image | Secrets, checkpoint and logs |
| --- | --- | --- | --- |
| Production deploy / CI | gcp-prod.yml uses a credential secret, identity equivalence to Terraform unknown | Review workflow editors and credential holders for publishing or changing job and overrides | Require no access, including log sinks |
| Terraform | main.tf declares service account admin and scoped account user grants. Account policy control could grant token creator or actAs | playwright.tf conditionally declares project Run Admin. Check job update, run with overrides and job IAM. Image writer unknown | Modified worker could export all three |
| App runtime | main.tf dedicated identity, examine token minting and who can attach it | Require no invoke, override, update or publish | Existing app secret bindings convey no evidence of sync isolation |
| Compute default / legacy Cloud Build | Review Editor and build submitter delegation. Compute build use confirmed | Check build steps and registry write scope, exclude private repository | Check source, logs and checkpoint object access |
| App Engine default | Editor review open, prior inventory found no active dependency. Keys unknown | Check legacy deployment and override rights | Exclude all three |
| Google APIs agent | Editor review open, earlier instance management activity | Check indirect access through VM identities and image changes | Check data and log access before retaining broad roles |
| Run, Scheduler and build service agents | Verify managed delegation, signing and token targets separately | Only necessary platform execution, image pull and build operations | Verify no unintended secret, object or log access |
| Proposed Scheduler and manual launcher | No IAM edits, actAs or token grants to callers | Only run on one job, no overrides, updates or publishing | None |
| Proposed worker | Dedicated attached identity, no impersonation or policy edits | No job or image control | Named secret versions via individual secret bindings, private state read/write, redacted output only |
| Proposed independent builder | No runtime attachment or minting | Write isolated image repository only | None |
| Proposed release principal | actAs only on worker, no policy or minting | Read approved digest, get/update only that job, no run or overrides | Indirect full worker access through code replacement |
| Emergency administrators | Time-limited dual approval and audit outside project | Recovery only, potentially full control | Assume full indirect access |

Before reconsideration, obtain an authorized review of organization, folder,
project and resource bindings, nested groups, keys, build triggers and approvers.
Use [Policy Troubleshooter](https://docs.cloud.google.com/iam/docs/troubleshoot-policies)
for each principal and reachable intermediary against actual resources. Check
setIamPolicy, actAs, getAccessToken, signJwt, key creation, job run,
runWithOverrides and update, registry upload, secret version access, object
get/create/delete and log entries, views and sink administration. Record denied
paths as well as allowed ones and repeat after any change.

## Controls for a later decision

- Use [job-scoped invocation](https://docs.cloud.google.com/iam/docs/roles-permissions/run)
  with Scheduler OAuth on the Jobs API. Preconfigure the account selection or
  use a validated private queue for manual requests. Never accept caller-supplied
  destinations or execution overrides.
- Separate source approval, protected build and digest-pinned publication from
  ordinary CI. Verify signed provenance independently. Remove overlapping broad
  rights and enforce independently administered restrictions where supported.
  A private repository protects code supply only. A dedicated versioned bucket
  protects state only. Neither stops an administrator who can regrant rights,
  replace the job or impersonate its [service identity](https://docs.cloud.google.com/run/docs/configuring/jobs/service-identity).
  Prefer an independently administered project if those chains remain.
- Restrict object permissions to the worker's account prefix, with generation
  preconditions for lease acquisition and checkpoint replacement, fencing and
  durable intents. Stop on lost lease. Reconcile unresolved writes before retry.
  Keep separate recovery versions beyond worker deletion rights.
- Fetch [individual secrets](https://docs.cloud.google.com/run/docs/configuring/jobs/secrets)
  at startup. Rotate via tested replacement versions and revoke old provider keys,
  sessions and refresh tokens. Log counts and fixed reason codes only. Restrict
  log views, retention and exports. Alert privately before expiry, renew consent
  manually during daytime, stop that account at expiry.
- Kill by disabling both triggers, cancelling executions and revoking access.
  Restore the approved digest, compare retained state to verified backup and
  ledger before resuming. Never replay a restored cursor blindly.

## External authorization remains unresolved

[Enable Banking linked accounts](https://enablebanking.com/docs/api/linked-accounts)
describe individual non-commercial use with own accounts. Confirm the
[terms](https://enablebanking.com/terms/) and provider approval for shared hosting
and downstream storage first. The terms page required JavaScript and could not
be verified here. Use an account-information-only app, freshly signed
[application JWT](https://enablebanking.com/docs/api/reference/) and separate
expiring account sessions. Allow only transaction reads for approved accounts.
Exclude payments and balances.

Use a separately authorized offline OAuth refresh token with
[Drive drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
It permits changes to app files and cannot by itself enforce one folder.
Pin owner and parent, reject inherited sharing, verify bytes and ACL after upload.
Use a dedicated [Notion connection](https://developers.notion.com/reference/capabilities)
with read and insert only, shared solely to an isolated ledger without unrelated
children. Pin the data source and exhaust all query pages before deciding.
Confirm workspace administrator visibility, retention, provider policies and
destination restrictions before transmitting anything.

After separate approval, test fake JWT/session expiry, revoked tokens, wrong
parents, inherited sharing and off-target denials with mock transports and
invented records first. Require independent proof of destination isolation.
Only then consider one approved read-only account on an empty runner with
manual reconciliation and duplicate-free replay.
