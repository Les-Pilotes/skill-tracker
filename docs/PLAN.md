# Phase 2: proposed plan

Not approved yet. Nothing here is built.

**Goal:** a short monthly conversation backed by two views, the person's own and the manager's.
**Constraint:** same tools as today (HTML/JS, Supabase, current host). No new paid service.

Why the habit comes first: 7 members, 6 evaluations in total, none since April 2026. More features alone will not fix that.

## Step 1: solid ground
- Working emails, clear error messages, and the known bugs in STATUS.md.
- User text escaped everywhere, before users can write anything.
- One small daily request from our web host so the database does not pause, with an email if it fails. Not GitHub's scheduler: it is switched off after 60 days without repo activity.
- Access, function, publishing and page tests run on every change. The site publishes itself only if they pass.

Done when: a broken change cannot be published, and a simulated outage sends an alert.

## Step 2: self-evaluation
- The person scores the same skills as the manager, 1 to 5, with optional comments, on a phone.
- Neither sees the other's scores until both have finished.
- The radar shows both views, with the largest gaps first: that is the agenda for the conversation.
- A submitted self-evaluation can no longer be edited.

Done when: tests prove a person can only write their own, and cannot see the manager's scores early.

## Step 3: job skills and target levels
- A manager defines a few roles, each with its skills and a target level.
- A person has one role. The radar shows self, manager and target.
- Past evaluations stay unchanged when a role changes.

Done when: a manager sets up a role and a person sees their gap to target, without help.

## Step 4: real use and finish
- One real team member completes a full cycle without the owner's help. What blocks them gets fixed.
- Main path and likely failures tested on phone, tablet and computer.
- Honest one-pager with the acé signature and invented data.
- No secrets or private data left, including in the repo's history.
- One page for yearly upkeep.

## Decisions needed
| Question | Recommendation |
|---|---|
| What stopped the monthly reviews after April? | Answer first, it may change this plan |
| 11 skills or the 15 promised? | Keep a short common list, put the rest in roles |
| Does every user have an organisation address? | If not, add sign-in by emailed link |
| Monthly reviews? | Yes, under 5 minutes for the person |
| Rewrite the repo's history? | Yes, once, just before the one-pager |

## Out of scope, kept for later
Reminders and notifications, comparing people, exports to PDF, statistics, a mobile app, other organisations.
