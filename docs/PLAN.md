# Phase 2: the plan

**Status:** approved by the owner on 25 December 2026. It replaces the first plan (scores from the person and the manager, then target levels). Step 1 is published. Step 2 is built and not published.

**In one sentence:** each intern, apprentice or volunteer always has one real mission that builds one skill, and their manager always knows who needs them.

**Constraint:** same tools as today (HTML/JS, Supabase, current host). No new paid service.

**Why it changes:** the app has 7 members and 6 reviews, none since April 2026. A score out of 5 told nobody what to do next. A mission does.

## How it works

1. The person picks a skill to work on. The manager agrees on a mission with them, what counts as success, how much help, and a date.
2. The person does the mission. If they get stuck, they can say so in the app.
3. On the date, the person answers first: it went well or I struggled, a sentence or two, and the line they would put on their CV.
4. They talk. The manager decides: got it, getting there, or stuck, with a short note.
5. The app suggests what comes next: harder, same with less help, same with more help, or easier. The manager has the last word.

One mission at a time per person. A review should take under 5 minutes to fill in.

## What each person sees

| Screen | Who | What is on it |
|---|---|---|
| My mission | The person, on a phone | The mission, what counts as success, who helps, the date, two buttons: "I'm stuck" and "It's done" |
| My CV | The person | Their successful missions as CV lines, LinkedIn text and a letter opening, ready to copy |
| Monday | The manager | Who has no mission, who is stuck, whose review is due, and what to do. Everyone else in one line |
| Review | The manager, with the person next to them | What the person wrote, the decision, the next mission |
| A person | The manager | Their path so far, and their old reviews |
| Settings | The manager | People, skills, mission ideas |

The look is the one of the prototype page: white, black type, one yellow line. In French only.

## What happens to what exists

| Today | Then |
|---|---|
| Google sign-in, access rules, tests, publishing | Kept |
| Scores out of 5 and radar | No new ones. Old reviews stay readable on the person's page, nothing is deleted |
| Self-evaluation | Becomes step 3: the person always answers before the manager |
| Target level per role | Becomes three levels: with someone next to them, with someone to call, on their own. Each role says which skills matter and the level to reach |
| Email summary | Sent after each review, with the mission, the note and what comes next. No more radar image |
| Dashboard, new review and member pages | Replaced, then removed from the code |

## Who can do what

- A person sees only their own missions, including the manager's note. The app tells them so.
- A person can write only their answer and their CV line. They cannot change the mission, the decision or anyone else's data.
- Once the review is closed, the answer cannot change. The CV line still can.
- A manager sees and edits everything.
- Each rule has a test that runs on every change.

## Steps

### Step 1: publish the solid ground
Published on 25 December 2026: clear sign-in errors, safe text, every screen size, tests that block a bad version, the database kept awake.
**Done when:** it is live, and a version that fails a test does not go out.

### Step 2: the loop, for one real pair
My mission, Review and My CV, with 3 skills and 9 mission ideas to start. The old pages keep working next to it.
**Done when:** one manager and one person finish a real mission without the owner's help. What blocks them is fixed before going further.

### Step 3: Monday, for everyone
The Monday list, the email after a review, and one email to managers on Monday morning, only when someone needs them. Old pages are replaced.
**Done when:** every current member has a mission, and each reason to appear on the list is tested.

### Step 4: the right skills for each role
Roles with their skills and the level to reach. Mission ideas taken from our job descriptions and checked by our psychology adviser.
**Done when:** a manager sets up a role alone, and a new person gets a sensible first mission from it.

### Step 5: finish
- Main path and likely failures tested on phone, tablet and computer.
- The one-pager goes public, with invented data.
- No secrets or private data left, including in the repo's history.
- One page for yearly upkeep.

Each step is shown to the owner before it is published. The database is exported before every change to it.

## Decisions for the owner

| Question | Recommendation |
|---|---|
| Stop scoring out of 5? | Yes. Two systems side by side means neither gets filled in |
| A Monday email to managers? | Yes. The app was forgotten after April, a list nobody opens would be too |
| Who is the first pair? | One manager and one person who started recently |
| What happens when someone leaves? | They download their page before their account closes. The owner decides how long we keep the data |

Still unknown: why reviews stopped after April. The first pair will be asked.

## Out of scope, kept for later

A seal or certificate, comparing people, statistics, chat, a mobile app, other organisations, texts written by AI.

## Technical notes

- New tables: `skill_library`, `mission_ideas`, `missions`. Step 4 adds `roles` and `role_skills`. Existing tables are not changed by step 2.
- `missions`: person, skill, title, success condition, help level, review date, stuck date, the person's answer, the manager's decision and note, CV line, closing date. The database allows one open mission per person.
- A person never writes to `missions` directly. Two database functions check who is asking and change only the allowed fields: one for the answer, one for the CV line. "I'm stuck" uses the first.
- What comes next is a small function shared by the page and the tests, taken from the prototype.
- Monday email: the web host's existing scheduled task calls a server function. It needs no key, because the function sends at most once a week whoever calls it, and returns no personal data.
