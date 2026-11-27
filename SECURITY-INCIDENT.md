# Security incident: exposed Supabase credentials

## Summary

The tracked file `supabase_hardening.ps1` contained a live-looking Supabase access token and owner-account credentials. The repository is public. The affected file entered history in commit `b2aa3b17fba25f2a80a1d44876fc84947019065e`, and the secret-bearing blob was identified as `17ecc267681f9aa4eae4d2bdee18c518269b8802`.

The values are intentionally omitted from every document in this repository. Treat them as compromised. Removing the file from the current branch does not invalidate them or remove them from Git history.

This runbook separates the two required actions:

1. Containment by rotating credentials and reviewing access.
2. Destructive Git-history cleanup under explicit owner authorization.

## 1. Contain and rotate

Complete these steps before relying on any rewritten history:

1. Sign in to Supabase as the project owner.
2. Revoke the exposed personal access token and create a replacement only if the Supabase CLI still needs one.
3. Reset the owner account password. Confirm that sign-ups are disabled in Supabase Auth.
4. Review Supabase access logs, audit logs, project members, API keys, webhooks, Edge Function secrets, and environment secrets for unfamiliar activity.
5. Store replacement credentials in a password manager or local secret store, not in Git or an `.env` file that will be committed.
6. If the exposed token or password appears in another system, rotate it there too.

Deleting a GitHub secret-scanning alert does not revoke a credential and does not remove it from clones or forks.

## 2. Use the sanitized current-tree script

`supabase_hardening.ps1` now reads these values from the current process environment:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`

The script exits before linking or applying migrations when either value is missing. It also removes the old commented block that contained owner-account values.

Set the replacement values in the local shell or secret manager, then run:

```powershell
./supabase_hardening.ps1
```

Never paste a real token or password into a command that will be recorded in a terminal transcript, issue tracker, or chat message.

## 3. Rewrite Git history

History rewriting changes commit IDs and requires a coordinated force-push. Do not start it until credential rotation and log review are complete.

### Preparation

1. Announce a maintenance window and pause deployments to this repository.
2. Record the current `origin/master` SHA and list all remote branches and tags.
3. Make an offline backup of the repository and its refs. The backup still contains the exposed values, so restrict access and destroy it after the rewrite is verified.
4. Prefer `git filter-repo` or an equivalent purpose-built filter. Do not attempt a broad interactive rebase across the full history.
5. Practice the rewrite in a mirror clone before touching the canonical remote.

### Rewrite in a mirror

The following example removes the secret-bearing path from the rewritten history. First preserve the sanitized script from a trusted, secret-free checkout; do not recover it from the historical backup:

```bash
cp /path/to/secret-free/checkout/supabase_hardening.ps1 ./supabase_hardening.sanitized.ps1

git clone --mirror <origin-url> hustlehard4us-history-rewrite.git
cd hustlehard4us-history-rewrite.git
git filter-repo --path supabase_hardening.ps1 --invert-paths --force
```

Verify that the known secret-bearing blob is absent:

```bash
git cat-file -e 17ecc267681f9aa4eae4d2bdee18c518269b8802
```

That command must fail after the rewrite. Create a temporary worktree, restore the sanitized script, and commit it on the rewritten `master` branch:

```bash
git worktree add ../hustlehard4us-history-worktree master
cd ../hustlehard4us-history-worktree
cp ../supabase_hardening.sanitized.ps1 supabase_hardening.ps1
git add supabase_hardening.ps1
git commit -m "chore: retain sanitized Supabase hardening helper"
cd ../hustlehard4us-history-rewrite.git
```

Do not copy the historical version from the backup.

### Publish the rewritten refs

`git filter-repo` can remove the `origin` remote as a safety measure. Restore it to the canonical remote, remove server-only refs that should not be published, and review every branch and tag:

```bash
git remote get-url origin >/dev/null 2>&1 || git remote add origin <origin-url>
git remote set-url origin <origin-url>
git for-each-ref --format='%(refname)' refs/pull refs/notes | xargs -r -n1 git update-ref -d
git for-each-ref refs/heads refs/tags
```

After the owner approves the reviewed refs and a final scan finds no credential values, publish branches and tags atomically rather than mirroring every server-side ref:

```bash
git push --force --atomic origin 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
```

The force-push is expected to change commit IDs. Anyone with an existing clone must fetch the rewritten refs or clone the repository again. Existing GitHub forks and cached Git objects may retain the old history and still require rotation.

## 4. Final verification

Record evidence for each item:

- [ ] The exposed access token no longer works.
- [ ] The owner password was reset and public sign-ups remain disabled.
- [ ] Supabase access and audit logs were reviewed.
- [ ] No replacement credential is tracked, staged, logged, or included in an artifact.
- [ ] The secret-bearing blob is absent from every rewritten branch and tag.
- [ ] The rewritten remote refs were reviewed before the force-push.
- [ ] A fresh clone matches the intended rewritten history.
- [ ] A fresh clone contains only the sanitized hardening script.
- [ ] A secret scan of the fresh clone and release artifacts finds no exposed values.
- [ ] The Vercel deployment uses the rewritten current tip and the live site still passes its smoke checks.
- [ ] GitHub secret-scanning alerts are reviewed and closed only after rotation and cleanup are confirmed.

## Ownership

The owner authorizes credential rotation and any destructive history rewrite. The implementation pass sanitizes the current tree and adds this runbook, but it does not perform the force-push or rewrite remote history.
