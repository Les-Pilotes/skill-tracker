# Status

Updated: 26 December 2026. No names, evaluations, passwords or keys in this file.

**Who it is for:** Les Pilotes managers and the interns, apprentices and civic service volunteers they support, to see progress and talk about it regularly.

## Phase 1: rescue, finished on 25 December 2026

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
- Publishing: the host's scheduled task published by itself. The old script, its webhook and its key are gone, and the old key was refused before removal.

### Proven on a local copy only
- How publishing handles failures: failed copies, GitHub down, and a broken `main`.

### Not proven
- The email sent after 3 failed publishes: the host's notification address may not reach anyone.

### Left for the owner
1. Set a real email address for scheduled tasks in cPanel > Cron Jobs.

## Decisions
- Accounts and roles are created only by a manager through the server function, or by an administrator.
- One Google client for this app only, not shared with another project.
- The fix goes live before the code is pushed, because the repo is public.
- Exports stay outside the repo.
- The host checks GitHub every 5 minutes, instead of GitHub calling the host. Most of GitHub's calls never reached the site, and this way there is no key to protect and nothing public to attack.
- The three DNS records used for sending (`send`, `rsend`, `resend._domainkey`) must stay in place at o2switch, or review emails stop.

- The site publishes the `live` branch. GitHub moves it to a version of `main` only when every test passes.
- Accounts have no password: people sign in with Google, matched by their email address.

## Phase 2, step 1: solid ground, published on 25 December 2026

### Fixed, proven by tests with invented data
- Sign-in errors are explained. Database down: a clear message, and nobody is signed out.
- A review email carries its own radar, as an attached image. A failed email says why.
- A review already sent shows its date instead of a send button.
- Members: colours, a save button that is always visible, access without a password, a clear message when an account blocks deletion.
- Manager pages stay hidden until the role is confirmed.
- Text typed by users is always shown as text, in pages and emails.
- Every page fits a phone, a tablet and a computer. Phones have the menu again.

### Proven once published
- The tests passed on `main`, GitHub created the `live` branch, and the host published it by itself. Every file on the live site is identical to the repo.
- Both server functions were deployed first, and still refuse callers without a login.

### Still to check on the live site
- The radar shows in a real Gmail inbox.
- A person whose access was created without a password signs in with Google.
- A failing test really stops a publication.
- The database stays awake for more than 7 quiet days.

## Phase 2, step 2: the loop, published on 26 December 2026

- Three screens: the person's mission, the manager's page for one person, and the CV with LinkedIn text and letter opening.
- A person can only write their own answer and CV line. The manager decides after the person has answered. One open mission per person. All enforced by the database and tested.
- What to suggest next is one function, tested case by case.
- An example CV line is shown but never filled in, so nobody's CV says something they did not do.
- A person without a mission keeps the page they know. Only the first pair will see a change.
- Published in this order: export, `supabase/migrations/004_missions.sql`, access checks on the live database, then the pages. The pages do not work without the tables.

### Proven on the live database
- 46 of 46 access checks, rolled back. Someone without a login is refused on the three new tables.
- Members, evaluations, scores, skills and profiles are identical to the export made just before.

### Still to check
- A real manager gives a real mission, and the person answers it.

## Known limits
- "I'm stuck" is shown on the manager's page but sends no message yet (step 3).
- Deleting a member who has an account needs an administrator, who deletes the account in Supabase first.
