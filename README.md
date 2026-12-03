# Christmas Clip Party

A mobile-first, password-only party app for collecting YouTube clips, coordinating a live showroom, rating clips on a 0–10 scale, and staging a dramatic leaderboard reveal.

## Architecture

- **Frontend:** React + Vite, deployed as static files to GitHub Pages.
- **Backend:** Supabase Postgres functions. The browser never receives password hashes and cannot directly query party tables.
- **Identity:** Supabase anonymous auth gives each browser a random participant ID; guests only enter the shared party password.
- **Video:** privacy-enhanced `youtube-nocookie.com` embeds.
- **Submissions:** each anonymous participant can keep private drafts and explicitly publish clips with an optional nickname.
- **Clip intros:** each contribution can include an optional 500-character description, editable by the contributor or organizer and shown before showroom playback.
- **Reveal curtain:** a single organizer-controlled time keeps every public video and leaderboard hidden until the party starts.
- **Score curtain:** vote counts and a Top 10 badge may be visible while exact averages and placing remain hidden until the organizer reveals the leaderboard.
- **Score commentary:** each whole score from 0–10 has a database-stored voting shout-out and a separate average-summary comment. Decimal values use their whole-number bucket.
- **Showroom:** the organizer controls lineup order, the active clip, and a manual phone-rating window while presenting the video on a big screen.
- **Contributors:** a public count page shows each contributor and how many clips they have published.
- **Rehearsal:** an organizer-only local simulation uses the real rating interface and database comments while demo scores never change real votes.

## One-time setup

### 1. Supabase

Open **Authentication → Providers** in the Supabase dashboard and enable **Anonymous sign-ins**.

The GitHub integration applies files under `supabase/migrations` to connected preview branches. Apply the existing migration to production through the Supabase migration/SQL workflow, then initialize the party from the SQL Editor:

> The 0–10 showroom migration intentionally deletes legacy three-category ratings. Export or close voting first if those old scores need to be recorded elsewhere. Clips, participants, submissions, and lineup order are preserved.

```sql
select public.initialize_party(
  'trymmens',
  'Trymmens Christmas Party',
  'replace-with-party-password',
  'replace-with-a-long-organizer-password'
);
```

Re-running this function updates the party name and both passwords. The function is not available to browser roles.

In **Project Settings → API**, copy the project’s **publishable key** (or legacy anon key). It is safe for this public frontend. Never put the service-role key in this repository or GitHub Actions.

### 2. Local development

The repository includes this project's public/publishable Supabase key, so local setup works immediately. To override it, create `.env.local` with:

```text
VITE_SUPABASE_URL=https://wjdtqgfrqyrwctmrbzhr.supabase.co
VITE_SUPABASE_ANON_KEY=replace-with-another-public-project-key
VITE_PARTY_SLUG=trymmens
```

Then:

```bash
npm install
npm run dev
```

### 3. GitHub Pages

In **Settings → Pages**, choose **GitHub Actions** as the source. Every push to `main` runs tests, builds the app, and deploys it. The checked-in Supabase publishable key is intentionally public; never substitute the service-role key.

Open the deployed site, choose **Organizer? Open controls**, and add the selected YouTube videos.

## Party behavior

- Guests watch and rate asynchronously in any order.
- Guests can add a private draft, preview it, and make it public from **My clips**.
- The organizer can set a party-wide reveal time. Before that time, public videos and ratings are not returned to other participants.
- Submitted clips lock after reveal to protect ratings; drafts can still be edited and published.
- Every guest can submit one overall score per clip and change it while voting is open.
- Scores use whole numbers from 0–7, then 0.1 increments from 8.0–10.0.
- Selecting a score displays its voting comment; revealed averages display the separate score-summary comment.
- The organizer can edit all 0–10 voting and summary comments in the admin controls without changing code.
- Async mode allows all revealed clips to be rated. Showroom mode permits only the active clip while its organizer-controlled rating window is open.
- The organizer can reset one clip's scores or all scores after explicit confirmation.
- Contributors can edit their own titles, names, and links while scores remain hidden. Changing a scored video URL requires resetting that clip's scores.
- The organizer can edit any contribution; private drafts remain excluded from contributor totals.
- Exact scores remain private until the separate score reveal; vote counts and Top 10 status can remain visible.
- Revealing the leaderboard animates rankings from the bottom toward first place.
- Leaderboard order is overall score, then vote count.
- Closing voting in the organizer room freezes participant ratings.

## Commands

```bash
npm run dev
npm run test
npm run build
```