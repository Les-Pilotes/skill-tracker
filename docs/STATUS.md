# Status

Updated: 25 December 2026. No names, evaluations, passwords or keys in this file.

**Who it is for:** Les Pilotes managers and the interns, apprentices and civic service volunteers they support, to see progress and talk about it regularly.

## Phase 1: rescue

### Proven on the live site or database
- Full export, accounts included, kept outside the repo. Restored locally: every table matches the live one.
- A normal user cannot change their role or member, or see anyone else (24 of 24 access checks, run on live and rolled back).
- Both server functions refuse callers without a valid login, and accept a manager.
- Google sign-in works for a manager. Members, a new account, an evaluation and the radar work.
- Google sign-in works for a normal user, who lands on their own profile with no manager links or buttons.
- As that user, on the live site: every manager page and another member's address lead back to their own profile, only their own rows are visible, writing a role is refused, and both server functions answer 403.
- The test account and member were deleted. Members, evaluations, scores and skills are back to the export's exact counts.
- All manager accounts were reviewed and confirmed by the owner. New sign-ups are closed.
- The database password was reset by the owner.
- The access fix is merged and published. The pages on the live site were compared with the repo: identical.
- Review emails: the sending domain is verified (Resend, EU region). A test review reached the manager's inbox in copy, and a second send of the same review was refused.

### Proven on a local copy only
- The new publishing script: changes, deletions, failed copies, GitHub down, and a broken `main`.

### Not proven
- The new publishing method on the real server (not installed yet).

### Left for the owner
1. Install the publishing task on the host, then remove the old webhook and its key file.

## Decisions
- Accounts and roles are created only by a manager through the server function, or by an administrator.
- One Google client for this app only, not shared with another project.
- The fix goes live before the code is pushed, because the repo is public.
- Exports stay outside the repo.
- The host checks GitHub every 5 minutes, instead of GitHub calling the host. Most of GitHub's calls never reached the site, and this way there is no key to protect and nothing public to attack.
- The three DNS records used for sending (`send`, `rsend`, `resend._domainkey`) must stay in place at o2switch, or review emails stop.

## Known bugs, for Phase 2
- The login page hides sign-in errors.
- The colour choice in the member form shows code instead of colours.
- On a small window, the button that saves a new member is hidden below the form.
- The radar image is broken in review emails (seen in Gmail), and Gmail cuts the message short.
- The dashboard shows its empty manager screen for a moment before sending a normal user back. No member data was seen.
- A member who has an account cannot be deleted from the site: the account must be deleted in Supabase first, and the page does not explain it.
- The email error shown to managers does not say what is wrong.
- The account password asked for in the member form is useless: sign-in is Google only.
