# Movie night

Our movie tracker for two (or more): swipe through movies you've seen, keep a watchlist and ratings, and get a short list of what to watch tonight. It installs on a phone like an app. No email and no account: you type the household code once per device, pick your name and enter your 4-digit PIN. Search engines are asked not to list the site.

## What it does

- **Tonight.** Picks movies nobody watching has seen, ranked by score, how recent they are, your watchlists and the genres you rate highly, with the reasons shown. "We watched it" logs the movie night, marks it seen for everyone who watched and saves your rating.
- **Filters.** Each person sets the actors they'd rather skip and minimum scores (Rotten Tomatoes 50% and TMDB 5/10, which is 2.5 stars, by default). On Tonight, the strictest filters of everyone watching apply.
- **Swipe.** Right for seen, left for not seen, skip, ♥ want, undo. Filter by genre.
- **Lists.** Watchlist, nobody has seen, what each person has seen, seen by all, ratings and past movie nights. Search the catalog by title, actor or director. Tap a movie for its details, trailer, your rating and a note.
- **Catalog.** About 400 films, from classics to 2026 releases, with posters, trailers, cast and scores from TMDB.

## Try it on your computer

```
node dev-server.js
```

Open http://127.0.0.1:5174/?demo. Demo mode keeps sample data in your browser: the household code is `demo` and every PIN is `1234`.

## Put it online

### 1. Database (Supabase, free)

The app shares the family wishlist's Supabase project. Its tables and functions all start with `mt_`; the wishlist's start with `wl_`, and neither app can read the other's data.

1. Open the Supabase project, then **SQL Editor → New query**.
2. Paste all of `supabase/schema.sql`, replace `change-me` on the last line with your household code, and click **Run**.
3. **Allow anonymous sign-ins** must be on under **Authentication → Sign In / Providers**. The wishlist already needs it.

`config.js` already holds the project's address and its public key. That key is meant to be public. The household code and the PINs protect the data.

Pick a household code that is hard to guess, such as three unrelated words: the site address is public, so the code is what keeps strangers out. After 10 wrong codes a device is blocked for an hour, and after 5 wrong PINs a name is blocked for 15 minutes.

### 2. Publish (GitHub Pages)

In the repository, go to **Settings → Pages → Deploy from a branch → main / (root)**. Open the link on each phone, sign in, and add it to the home screen.

### 3. First sign-in

Each person picks **I'm new**, types their name and chooses a PIN. Under **Me**, "Bring over the old swipes" imports what you swiped on the earlier Movie swipe page (pick whether you were "Me" or "Partner" there).

## Adding movies

1. Add the movie to `data/source-list.json`: title `t`, year `y`, genre letters `g` (listed at the top of the file), a one-line premise `p`, and the Rotten Tomatoes score `rt` if you know it.
2. Run `node scripts/build-catalog.js`. It needs a TMDB API key in a file called `.tmdb-key` at the root of the repository; that file is never committed. If TMDB picks the wrong film, put the right TMDB id in the movie's `tmdb` field and run it again.
3. Commit `data/source-list.json` and `data/movies.json`.

## Files

- `index.html`, `style.css`, `config.js`: the page. `js/app.js`: screens and actions. `js/backend.js`: Supabase plus the demo.
- `data/movies.json`: the catalog the app loads. `data/source-list.json`: the hand-made list it is built from. `data/import-swipes.json`: the one-time import from the old swipe page.
- `supabase/schema.sql`: tables and the functions that check who is asking.
- `scripts/build-catalog.js`: builds the catalog from TMDB. `scripts/make-icons.js`: draws the app icons.
- `sw.js`, `manifest.webmanifest`, `icons/`: install as an app and open without a connection.

Free Supabase projects pause after a week without visits; visits to either app keep it awake. If the app can't load your marks, open the Supabase dashboard and click **Restore**.

Posters, trailers and scores come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
