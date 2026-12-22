# Movie night

Our movie tracker for two (or more): swipe through movies you've seen, keep a watchlist and ratings, and get a short list of what to watch tonight. It installs on a phone like an app. No email and no account: you type the household code once per device, pick your name and enter your 4-digit PIN. Search engines are asked not to list the site.

## What it does

- **Tonight.** Picks movies nobody watching has seen, ranked by scores, watchlists, the genres you rate highly and everyone's taste profile, with the reasons shown. The strictest filters among the people watching apply (actors to skip, minimum Rotten Tomatoes and TMDB scores, longest runtime). "We watched it" logs the movie night, marks it seen for everyone who watched and saves your rating; a mistaken one can be removed from the movie's page.
- **Swipe.** Right for seen, left for not seen, ♥ want, undo. "Not sure" leaves it for later without a verdict; "Not interested" (or swipe up) keeps it out of Tonight whenever you are watching. Filter by genre. The ⇅ chip at the start of the genre row sets the order (most TMDB votes first by default, best rated, newest, oldest) and a minimum TMDB rating or number of votes; Lists has the same three choices.
- **Lists.** Watchlist, nobody has seen, what each person has seen, seen by all, ratings and past movie nights. Search the catalog by title, actor or director. Tap a movie for its details, trailer, your rating and a note.
- **Taste profile (Me).** An emoji, a line about you, genres you love or usually skip, favourite actors and directors, recent films or classics, the longest movie you'll sit through, actors to skip and minimum scores (Rotten Tomatoes 50% and TMDB 5/10 by default). Your profile shows what you've seen, your average rating, top genres and all-time favourites; tap someone in a group to see theirs.
- **Groups and invite links.** The household is the Home group, opened with the household code. Anyone can start more groups (colleagues, friends) under **Me → Groups** and share an invite link; whoever opens it picks "I'm new", a name and a PIN. You only see people you share a group with, and people in your other groups never see each other. Tonight picks for you and your Home group by default; tap others in for a movie night together. Group admins (★) can make a new link, which stops the old one working.
- **Account.** Rename, change your PIN (other devices then ask for it), reset a forgotten PIN for someone in your groups.
- **Install as an app.** After sign-in a banner (and a button under **Me → Account**) offers to install it. On Android and in Chrome / Edge that opens the system install prompt; on iPhone and iPad it shows the Share → Add to Home Screen steps. Installed, it opens full screen with its own icon, works offline, and long-pressing the icon offers Tonight and Swipe shortcuts.
- **Feedback.** The 💬 button (top right), the link at the bottom and **Me → Feedback** send a bug report or an idea, even before signing in. Reports land in the private `mt_feedback` table, with the screen, device and recent errors unless the sender unticks that. Review them with `supabase/feedback-review.sql`; setting a status (planned, done, not planned) and a reply shows up for the sender. At most 10 a day per device.
- **Series.** A Movies / Series switch on Tonight, Swipe and Lists. About 320 series (60 French) with their aired seasons and episodes. On a series, tick episodes one by one, everything up to an episode, a whole season or the whole show; "Continue watching" on Tonight has a one-tap button for the next episode. Lists has Watching and Finished, and everyone's progress shows next to their marks.
- **Français / English.** The FR / EN button at the top switches the language on that device (French phones start in French). In French the whole app is in French: titles and summaries come from TMDB's French data, and the app's own text is translated by `js/i18n.js` (an English → French dictionary plus patterns for sentences with names or numbers in them; add new app text there too).
- **Catalog.** About 1,700 films, from classics to 2026 releases, with posters, trailers, cast and scores from TMDB. Every film since 2000 rated 7/10 or more on TMDB with 1,000+ votes, in any language (animation from 7.5/10 and 2,000+ votes). About 410 are French films, including all of Quentin Dupieux's features. All of Wes Anderson's, Christopher Nolan's, Denis Villeneuve's and Ridley Scott's features too (French titles, "French" chip first in the genre row). Genre chips combine: French + Action shows French action films.

## Try it on your computer

```
node dev-server.js
```

Open http://127.0.0.1:5174/?demo. Demo mode keeps sample data in your browser: the household code is `demo` and every PIN is `1234`.

## Put it online

### 1. Database (Supabase, free)

The app shares the family wishlist's Supabase project. Its tables and functions all start with `mt_`; the wishlist's start with `wl_`, and neither app can read the other's data.

1. Open the Supabase project, then **SQL Editor → New query**.
2. Paste all of `supabase/schema.sql` and click **Run**. Running it again later is safe and keeps your data.
3. Set the household code once with the line at the end of the file (it is commented out: copy it into a new query, put your code in, and run it).
4. **Allow anonymous sign-ins** must be on under **Authentication → Sign In / Providers**. The wishlist already needs it.

`config.js` already holds the project's address and its public key. That key is meant to be public. The household code and the PINs protect the data.

Pick a household code that is hard to guess, such as three unrelated words: the site address is public, so the code is what keeps strangers out. After 10 wrong codes a device is blocked for an hour, and after 5 wrong PINs a name is blocked for 15 minutes.

### 2. Publish (GitHub Pages)

In the repository, go to **Settings → Pages → Deploy from a branch → main / (root)**. Open the link on each phone, sign in, and tap **Install** on the banner.

### 3. First sign-in

Each person picks **I'm new**, types their name and chooses a PIN. Under **Me**, "Bring over the old swipes" imports what you swiped on the earlier Movie swipe page (pick whether you were "Me" or "Partner" there).

## Adding movies

1. Add the movie to `data/source-list.json`: title `t`, year `y`, genre letters `g` (listed at the top of the file), a one-line premise `p`, and the Rotten Tomatoes score `rt` if you know it.
2. Run `node scripts/build-catalog.js`. It needs a TMDB API key in a file called `.tmdb-key` at the root of the repository; that file is never committed. If TMDB picks the wrong film, put the right TMDB id in the movie's `tmdb` field and run it again.
3. Commit `data/source-list.json` and `data/movies.json`.

After rebuilding either catalog, run `node scripts/translate-catalog.js` to add the French titles and summaries back.

Series: `node scripts/build-series.js` rebuilds `data/series.json` (the most-voted series plus French ones; series still running are refreshed weekly, so run it now and then to get new episodes). To always include a series, put its TMDB id in `data/series-extra.json` (a list of numbers).

To add the best films in every language: `node scripts/add-french.js world`, then step 2. To add more French films: `node scripts/add-french.js 50` (adds the next 50 well-rated ones from 2000 on), then step 2. To add every feature film by one director: `node scripts/add-french.js director "Quentin Dupieux"`, then step 2.

## Files

- `index.html`, `style.css`, `config.js`: the page. `js/app.js`: screens and actions. `js/backend.js`: Supabase plus the demo. `js/install.js`: the install banner and instructions.
- `data/movies.json`: the catalog the app loads. `data/source-list.json`: the hand-made list it is built from. `data/import-swipes.json`: the one-time import from the old swipe page.
- `supabase/schema.sql`: tables and the functions that check who is asking. `supabase/feedback-review.sql`: queries to read and answer feedback.
- `scripts/build-catalog.js`: builds the catalog from TMDB. `scripts/build-series.js`: builds the series catalog. `scripts/translate-catalog.js`: adds French titles and summaries to both. `scripts/add-french.js`: adds well-rated French films, or one director's films, to the source list. `scripts/make-icons.js`: draws the app icons.
- `sw.js`, `manifest.webmanifest`, `icons/`: install as an app and open without a connection. `dev-server.js`: the local server for trying it.

Free Supabase projects pause after a week without visits; visits to either app keep it awake. If the app can't load your marks, open the Supabase dashboard and click **Restore**.

Posters, trailers and scores come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
