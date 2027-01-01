# Deploy mattheard.net on Google Cloud

The blog workflow builds once. Netlify and the Cloud Storage job consume
the same 30-day release archive. Only the storage job can request Google
credentials. The default Terraform phase is `off` and the storage job stays
disabled until GitHub has the provider variable.

Verification runs after storage publication even if the Netlify mirror fails.
A failed mirror still fails the overall workflow. Mutable JavaScript requires
revalidation. Fingerprinted assets retain immutable caching. On a content
mismatch the verifier retries the same URL with Cache-Control no-cache after
2, 8 and 20 seconds. Compare the logged SHA-256, object generation and age
with the release before retrying a failed job. Existing cached scripts can
retain their previous one-hour TTL on the first rollout.

## Prepare the mirrors

1. Confirm domain ownership for both bucket names under the Terraform identity,
   public access eligibility and budget permissions on the billing account.
   Enable the Cloud Billing Budget API. Configure the GitHub secrets
   `BLOG_BILLING_ACCOUNT` (bare account ID) and `PRODUCTION_ALERT_EMAIL`.
   The budget alerts billing administrators at 50%, 90% and 100% of 50
   billing-currency units per month for the whole shared project. Adjust the
   threshold in Terraform for existing Dendrite spend before activation.
2. Use the existing production state and production variables. Review
   `terraform plan -var=blog_phase=prepare` before setting GitHub variable
   `BLOG_PHASE=prepare` for the next eligible production release. The existing
   gcp-prod workflow auto-applies advancing releases. Stop for unexpected
   changes to Dendrite or replacements of its frontend. Keep the variable
   aligned with the applied phase. Returning to off would request deletion.
3. Read `terraform output -json blog_setup`. Add only the returned DNS
   authorization CNAMEs at the respective authoritative DNS providers.
   Keep the records for renewal. This includes Dendrite domains because
   an attached certificate map takes precedence over direct certificates.
   Verify each certificate and map entry is ACTIVE in Certificate Manager.
4. Copy BLOG_PUBLISHER and then BLOG_WIF_PROVIDER from the output to GitHub
   repository variables. Dispatch `blog-prod.yml` on main. Check Netlify and
   the blog-evidence-mattheard.net artifact before attaching the shared frontend.

## Enable staging

1. Review the edge plan as above with `blog_phase=edge`. Confirm the existing
   IP, forwarding rules and proxy are preserved and every existing hostname
   has certificate coverage. Set BLOG_PHASE to edge for the next advancing
   release. The proxy checks for active certificates before attaching the map.
2. Add only the staging.mattheard.net A record pointing at BLOG_EDGE_IP.
   Leave both production web records, mail and nameservers unchanged.
   Register https://staging.mattheard.net as an authorized Google sign-in
   origin for the blog client. Confirm staging displays the sign-in button.
3. Set GitHub variable BLOG_EDGE_IP and dispatch blog-prod on main again.
   The verification job exercises signed-out billing and rental search,
   checks links and compares both Google hosts with the release artifact after HTML cache expiry, checks
   CDN age and tests both sites against the shared IP with TLS validation.
   Check the staging uptime and backend 5xx alerts. Use a test account to
   confirm the authenticated billing view without initiating a purchase.
4. For new or removed HTML pages regenerate the route list from a clean build
   with `find public -type f -name '*.html' | sed 's@^public@@' | LC_ALL=C sort > infra/blog-pages.txt`.
   Review the Terraform plan.

## Recover

Disable BLOG_EDGE_IP and BLOG_WIF_PROVIDER to pause verification and uploads.
For shared certificate or routing trouble, restore the prepare phase in both
the production configuration and GitHub, review and apply the recovery plan
against the existing state. This detaches the map and restores the original
Dendrite routing. Keep the staging DNS record removed while detached.

To restore a release, pause publishing, extract a known good blog-release
archive in a clean checkout, and use an authorized operator identity with
bucket object access. Set GITHUB_SHA to the original commit recorded in the
release, verify the manifest against the archived evidence, then run
`python3 .github/scripts/blog.py publish mattheard.net`.
Save deployment.json separately. This restores both Google hostnames at once.
Check both after cache expiry. The publisher checks local hashes, uploads
assets before HTML and uses generation checks. Obsolete assets remain for
30 days and archived generations are retained for 30 days. Revert the bad
source change before resuming automation.

Production traffic changes follow the DNS procedure below. Retirement remains deferred.

## Blue-green traffic switch

Blue is Netlify. Green is the Google frontend serving the production bucket.
Both Google hostnames share the blog-production backend. The staging
hostname serves HTML under `_staging/` with a noindex meta tag. Assets are
shared and lack the former staging-only robots header. The separate staging
storage bucket is retained with its contents and receives no further uploads.
Both providers continue
receiving builds regardless of the active DNS destination. A traffic rollback
cannot undo a faulty build already deployed to both providers.

### Choose the procedure from the Netlify DNS zone

The saved zone export shows `NETLIFY` and `NETLIFYv6` for both
`mattheard.net` and `www.mattheard.net` with a 3600-second TTL.
If any managed record remains, **stop before running Switch blog traffic**
in either direction. A successful blog-prod verification checks the release.
It does not prove DNS rollback works. Never populate `BLOG_BLUE_DNS` with
temporary addresses returned by public resolvers.

### Managed records and manual recovery

Before cutover, export the current zone and record the primary domain,
www redirect, IPv6 setting and certificate status. Preserve the Netlify
project, DNS zone, nameservers, MX, TXT, ACME and staging records.
Keep both providers publishing for at least 14 days after cutover and
renew any deployment token that expires during that window.

Confirm the replacement sequence with Netlify and rehearse recovery on a
disposable hostname before changing production. Verify both production
hostnames directly against the reserved Google IP with valid TLS and check
the www redirect. Coordinate replacement of only the four managed records
with an A record per hostname pointing to the verified `BLOG_EDGE_IP`.
Leaving Netlify IPv6 records in place can split traffic. Keep the domains
assigned during cutover. Stop if the provider requires detaching them.
Allow for cached answers and run the public checks in step 3 below.

**Manual rollback if managed records are missing.** This procedure has
not been rehearsed on this site. DNS gaps and TLS reprovisioning can cause
downtime. Keep Google serving cached clients throughout recovery.

1. Pause releases and verify the intended deploy on `mattheard.netlify.app`.
   Inspect the live zone against the export. If the state is ambiguous,
   contact Netlify Support before removing any working route.
2. Follow [Netlify’s recovery guide](https://answers.netlify.com/t/17430).
   Have the original project open before clearing conflicting Google A
   records for the affected names. In **Domain management → Production
   domains**, remove and immediately re-add the affected custom domains
   on that same project. Netlify generates the managed records automatically.
   The DNS editor cannot recreate them from the CSV.
3. Restore the apex as primary and check the www redirect. Confirm both
   managed record types for each name, including IPv6, and valid HTTPS
   for both hosts. If records or certificates fail to return, contact
   Netlify Support and restore the verified Google route if healthy and
   free of conflicting records. Repeat the public checks in step 3 below
   before changing the shared load balancer.

### One-time preparation for automated switching

- Confirm Netlify DNS is authoritative. Save an independent export of the
  original records including TTLs. Keep both Netlify custom domains and their
  TLS certificates active. Verify Netlify will continue serving both domains
  through the rollback window.
- Only use this switch with unmanaged, stable A and optional AAAA addresses
  on the apex and www. An unchanged www CNAME to mattheard.net is also
  supported. Netlify-managed NETLIFY/NETLIFYv6 records and other aliases
  require separate provider coordination. Do not copy transient resolver
  answers or detach the Netlify site to work around that restriction.
- Set repository variable `BLOG_BLUE_DNS` to a JSON object with both hostnames
  as keys and arrays of the reviewed Netlify IP strings as values. For an
  existing www alias use `"www.mattheard.net":["mattheard.net"]`. Include all
  original IPv6 addresses. Set `NETLIFY_ZONE_ID` to the Netlify DNS zone ID.
  Keep `BLOG_EDGE_IP` set to the reserved Google IPv4 address for both directions.
- Configure the GitHub environment `blog-production-dns` with main-only
  deployment protection, required reviewers and secret `NETLIFY_DNS_TOKEN`
  for a principal with DNS access. The regular deploy jobs never get this token.
- Lower web TTLs to 300 seconds or less and wait out the previous TTL. Both
  directions create records with TTL 300. Restore desired TTLs after the
  rollback window. Re-run blog-prod on main.
  Confirm the verify job passes. It runs independently of the Netlify mirror and records the
  Google frontend address and home page digest in a 30-day artifact.

### Promote or roll back with unmanaged records

1. Open Actions → Switch blog traffic. Select main. Choose green for Google
   or blue for Netlify. Leave Apply unchecked and inspect the address changes.
   Green requires the latest main blog-prod run to have passed verification.
   Blue can run independently during a Google outage.
2. Repeat with Apply checked after reviewing the preview. Avoid concurrent
   releases. The workflow rechecks TLS, the home page and the www redirect,
   adds destination addresses, checks the provider, removes old addresses
   and checks again. Changes are non-atomic. Some requests can reach either
   provider during propagation. Unrelated records stay untouched.
3. Check public A and AAAA responses for both names from independent resolvers,
   then verify HTTPS, www redirects with query parameters, rental search,
   sign-in and Dendrite. Monitor errors and keep dual publishing for at least
   14 days. The job checks provider state and direct IPv4 routes. Public DNS
   propagation and IPv6 reachability require independent confirmation.
4. For a failed promotion the script attempts to restore blue. After interruption
   or any failed recovery, inspect the zone and dispatch blue again. If records
   are outside the approved sets, use the saved export for manual recovery.
   If shared routing also needs repair, restore blue **before** disabling
   BLOG_EDGE_IP or detaching the certificate map.
