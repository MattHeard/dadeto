# Stage the Terraform deployer's Secret Manager permissions

Use a project administrator in a checkout of merged main. The deployment
workflow does not apply this independent state. Set TF_STATE_BUCKET to the
existing state bucket name without gs:// and run from this directory.

```bash
export TF_VAR_project_id=irien-465710
terraform init -lockfile=readonly -backend-config="bucket=${TF_STATE_BUCKET:?}"
terraform plan -out=roles.tfplan
terraform show roles.tfplan
```

Expect five custom roles and five additive memberships on first use. Check
the target account and conditions before running `terraform apply roles.tfplan`.
Creation is checked on the parent project. Reserve both Stripe t- prefixes
for disposable environments. Persistent deletes and configuration updates
require a separately reviewed administrator action.

Drain old test environments before revocation. Old provider state may still
require a payload read. Run a fresh test deployment and cleanup on main.
The existing direct Admin grant masks missing permissions until removed.
Check for other grants and inherited access before the cutover.

The legacy grant is outside Terraform state. During a monitored window remove
only that unconditional member, leaving other principals intact.

```bash
member=serviceAccount:terraform@irien-465710.iam.gserviceaccount.com
gcloud projects remove-iam-policy-binding irien-465710 --member="$member" --role=roles/secretmanager.admin --condition=None
gcloud projects get-iam-policy irien-465710 --flatten=bindings.members --filter="bindings.members=$member" --format='table(bindings.role,bindings.condition.title)'
```

Confirm Admin is absent and all five roles remain. Repeat test deployment,
refresh and cleanup under reduced access. Check billing grant metadata and
review denied operations before production. If blocked, record the permission
and resource and restore the previous grant temporarily with
`gcloud projects add-iam-policy-binding irien-465710 --member="$member" --role=roles/secretmanager.admin --condition=None`.

These roles omit payload access. Secret policy writes, project IAM administration
and control of runtime identities still allow indirect access. Keep real bank
credentials out of this project pending a separate effective-access review.
