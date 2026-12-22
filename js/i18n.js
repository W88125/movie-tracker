// French for the whole app. The screens are written in English; in French, this swaps the app's own
// text for French as it appears on screen: exact sentences from D, and sentences with names, titles or
// numbers in them from P. Movie titles, people's names and notes are never in D, so they stay as they are.
// confirm() and prompt() questions go through the same dictionary.
// To add a sentence: put its English text (spaces collapsed) in D, or a pattern in P.

export const LANG = ["fr", "en"].includes(localStorage.getItem("mt.lang")) ? localStorage.getItem("mt.lang")
  : (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
export const setLang = l => { localStorage.setItem("mt.lang", l); location.reload(); };

const D = {
  // header, tabs, footer
  "Tonight": "Ce soir", "Swipe": "Trier", "Lists": "Listes", "Me": "Moi", "Loading…": "Chargement…",
  "Send feedback": "Envoyer un avis", "Bug or idea? Send feedback": "Un bug, une idée ? Écrivez-nous", "Sections": "Rubriques",
  "Posters, trailers and scores from": "Affiches, bandes-annonces et notes :",
  ". This product uses the TMDB API but is not endorsed or certified by TMDB.": ". Ce produit utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB.",
  "Demo mode: data stays in this browser.": "Mode démo : les données restent dans ce navigateur.",
  "Report a bug or suggest an idea": "Signaler un bug ou proposer une idée",
  "Install the app": "Installer l'application", "My profile": "Mon profil",
  // sign in
  "Welcome": "Bienvenue", "Opening the invite…": "Ouverture de l'invitation…",
  "Type your household code, or open the invite link someone sent you.": "Tapez le code du foyer, ou ouvrez le lien d'invitation qu'on vous a envoyé.",
  "Type your household code, or open the invite link someone sent you. In demo mode the code is": "Tapez le code du foyer, ou ouvrez le lien d'invitation qu'on vous a envoyé. En mode démo, le code est",
  "Household or group code": "Code du foyer ou du groupe", "Continue": "Continuer", "Who are you?": "Qui êtes-vous ?",
  "You're the first one here.": "Vous êtes le premier ici.", "Your name": "Votre prénom", "I'm new": "Je suis nouveau", "Back": "Retour",
  "Choose a 4-digit PIN. You'll use it on each new phone or computer.": "Choisissez un code PIN à 4 chiffres. Il vous sera demandé sur chaque nouveau téléphone ou ordinateur.",
  "Your PIN": "Votre code PIN", "Sign in": "Se connecter",
  // errors
  "That code or invite link isn't right (or it was replaced by a new one).": "Ce code ou ce lien d'invitation n'est pas bon (ou il a été remplacé).",
  "Too many wrong codes. Try again in an hour.": "Trop de codes erronés. Réessayez dans une heure.",
  "Wrong PIN.": "Code PIN incorrect.", "Too many wrong PINs. Wait 15 minutes.": "Trop de codes PIN erronés. Attendez 15 minutes.",
  "The PIN is 4 digits.": "Le code PIN fait 4 chiffres.", "Type a name.": "Tapez un prénom.",
  "That name is already taken. Add an initial, like “Alex B.”": "Ce prénom est déjà pris. Ajoutez une initiale, comme « Alex B. »",
  "That isn't allowed.": "Ce n'est pas autorisé.", "You were signed out. Sign in again.": "Vous avez été déconnecté. Reconnectez-vous.",
  "You can't leave your only group.": "Vous ne pouvez pas quitter votre seul groupe.", "You've started 10 groups already.": "Vous avez déjà créé 10 groupes.",
  "Something in that didn't look right. Try again.": "Quelque chose cloche. Réessayez.", "Pick Bug, Idea or Other.": "Choisissez Bug, Idée ou Autre.",
  "Write a few words first.": "Écrivez quelques mots d'abord.", "That's 10 messages today, thank you! Send more tomorrow.": "Ça fait 10 messages aujourd'hui, merci ! La suite demain.",
  "Couldn't load the movie list.": "Impossible de charger la liste des films.",
  // movies / series, genres row
  "🎬 Movies": "🎬 Films", "📺 Series": "📺 Séries", "Movies or series": "Films ou séries", "All genres": "Tous les genres", "Filter by genre": "Filtrer par genre",
  // swipe
  "Swipe right: seen. Left: not seen.": "À droite : vu. À gauche : pas vu.", "→ seen, even partly · ← not seen": "→ vu, même en partie · ← pas vu",
  "All sorted here!": "Tout est trié ici !", "Pick another genre, or open Tonight to find something nobody has seen.": "Choisissez un autre genre, ou ouvrez Ce soir pour trouver ce que personne n'a vu.",
  "Nothing matches": "Aucun résultat", "Show everything": "Tout afficher", "No title passes this rating and vote filter.": "Aucun titre ne passe ce filtre de note et de votes.",
  "← Not seen": "← Pas vu", "🤔 Not sure": "🤔 Pas sûr", "🚫 Not interested": "🚫 Pas intéressé", "Not interested": "Pas intéressé", "♥ Want": "♥ Envie", "Seen →": "Vu →", "Seen": "Vu", "Not seen": "Pas vu", "Not sure": "Pas sûr",
  "Undo last swipe": "Annuler", "Add to my watchlist": "Ajouter à mes envies",
  "Keys: → seen, ← not seen, ↓ not sure, ↑ not interested, W want, Backspace undo.": "Touches : → vu, ← pas vu, ↓ pas sûr, ↑ pas intéressé, W envie, Retour arrière annuler.",
  "▶ Trailer": "▶ Bande-annonce", "Rate it": "Noter", "Rate and track episodes": "Noter et suivre les épisodes",
  "Added to your watchlist": "Ajouté à vos envies", "Removed from your watchlist": "Retiré de vos envies",
  "Order": "Ordre", "Popular": "Populaires", "Top rated": "Mieux notés", "Newest": "Récents", "Oldest": "Anciens", "★ Any": "★ Toutes", "👥 Any": "👥 Tous",
  "Minimum TMDB rating": "Note TMDB minimum", "Order and filters": "Ordre et filtres",
  "Ratings and vote counts come from TMDB. Fewer votes means a less-known film.": "Notes et nombres de votes viennent de TMDB. Moins de votes, c'est un film moins connu.", "Minimum number of TMDB votes": "Nombre minimum de votes TMDB",
  // tonight
  "What should we watch?": "On regarde quoi ?", "Watching:": "Devant l'écran :", "More ideas": "Plus d'idées", "Shuffle": "Mélanger",
  "📺 Track episodes": "📺 Suivre les épisodes", "We watched it": "On l'a vu", "I've seen it": "Je l'ai vu", "Not tonight": "Pas ce soir",
  "New this year": "Sorti cette année", "Very well rated": "Très bien noté", "Nobody here has seen it": "Personne ici ne l'a vu",
  "Continue watching": "Reprendre",
  // lists
  "Search titles, actors, directors": "Titres, acteurs, réalisateurs", "Watching": "En cours", "Watchlist": "Envies", "Finished": "Terminées",
  "Nobody has seen": "Personne ne l'a vu", "I've seen": "J'ai vu", "Seen by all": "Vu par tous", "Ratings": "Notes", "Movie nights": "Soirées film",
  "No movie nights yet. Use “We watched it” on Tonight, or “Log a movie night” on a movie.": "Pas encore de soirée film. Utilisez « On l'a vu » dans Ce soir, ou « Noter une soirée film » sur un film.",
  // movie sheet
  "Close": "Fermer", "My rating": "Ma note", "♥ On my watchlist": "♥ Dans mes envies", "♥ Add to my watchlist": "♥ Ajouter à mes envies",
  "Note": "Note perso", "Optional": "Facultatif", "Others": "Les autres", "📅 Log a movie night": "📅 Noter une soirée film",
  "Clear my marks": "Effacer mes choix", "Your marks save as you tap.": "Vos choix s'enregistrent tout seuls.",
  "Done": "OK", "Next movie →": "Film suivant →", "Next series →": "Série suivante →", "Remove this movie night": "Supprimer cette soirée film",
  "remove": "supprimer", "Movie night removed": "Soirée film supprimée", "Also clear the episodes you marked?": "Effacer aussi les épisodes cochés ?",
  "Remove this movie night? Everyone keeps their seen marks and ratings.": "Supprimer cette soirée film ? Chacun garde ses « vu » et ses notes.",
  // episodes
  "Episodes": "Épisodes", "Mark all watched": "Tout marquer vu", "Clear episodes": "Effacer les épisodes",
  "Tap: one episode": "Un par un", "Tap: everything up to it": "Tout jusqu'ici",
  "✓ Whole season": "✓ Toute la saison", "Clear season": "Effacer la saison",
  // movie night
  "Who watched": "Qui a regardé", "When": "Quand", "My rating (optional)": "Ma note (facultatif)",
  "Marks it as seen for everyone who watched. The others add their own rating.": "Le marque comme vu pour tous ceux qui ont regardé. Les autres ajoutent leur propre note.",
  "Save movie night": "Enregistrer la soirée",
  // me
  "seen": "vus", "on watchlist": "envies", "movie nights": "soirées film", "episodes": "épisodes",
  "Top genres:": "Genres préférés :", "Loves:": "Adore :", "Usually skips:": "Évite souvent :", "Favourite people:": "Acteurs et réalisateurs préférés :",
  "Era:": "Époque :", "recent films": "films récents", "any era": "toutes époques", "loves classics": "adore les classiques", "Max length:": "Durée max :",
  "All-time favourites": "Favoris de toujours", "My taste": "Mes goûts", "Avatar": "Avatar", "About me": "À propos de moi",
  "e.g. Sci-fi, heists and anything beautiful": "ex. : science-fiction, casses et tout ce qui est beau",
  "Genres: tap once for ♥ love, twice for ✗ usually skip": "Genres : un toucher pour ♥ adore, deux pour ✗ évite",
  "Favourite actors and directors": "Acteurs et réalisateurs préférés", "Comma-separated, e.g. Ryan Gosling, Denis Villeneuve": "Séparés par des virgules, ex. : Ryan Gosling, Denis Villeneuve",
  "Actors I'd rather skip": "Acteurs à éviter", "Comma-separated, e.g. Tom Cruise": "Séparés par des virgules, ex. : Tom Cruise",
  "Era": "Époque", "Recent films": "Films récents", "Any era": "Toutes époques", "Classics too": "Classiques aussi",
  "Longest movie": "Film le plus long", "Any length": "Toutes durées", "Rotten Tomatoes": "Rotten Tomatoes", "TMDB score": "Note TMDB", "Any": "Toutes",
  "Tonight boosts what the people watching love, and applies the strictest filters among them.": "Ce soir met en avant ce qu'aiment ceux qui regardent, et applique les filtres les plus stricts parmi eux.",
  "Save my taste": "Enregistrer mes goûts", "Saved": "Enregistré",
  "Bring over the old swipes": "Récupérer les anciens tris",
  "The Movie swipe page had two swipers. Pick which one was you; your marks there are added here (it never removes anything).": "L'ancienne page Movie swipe avait deux personnes. Choisissez laquelle c'était ; vos choix sont ajoutés ici (rien n'est supprimé).",
  "I was “Me”": "J'étais « Me »", "I was “Partner”": "J'étais « Partner »", "Not needed": "Pas besoin",
  "Account": "Compte", "Name": "Prénom", "Rename": "Renommer", "Current PIN": "Code PIN actuel", "New PIN": "Nouveau code PIN", "Old": "Ancien", "New": "Nouveau",
  "Change PIN": "Changer le PIN", "📲 Install the app on this device": "📲 Installer l'application sur cet appareil",
  "✓ Running as an installed app.": "✓ Application installée.", "Sign out on this device": "Se déconnecter sur cet appareil", "Renamed": "Renommé",
  "PIN changed. Other devices will ask for it.": "Code PIN changé. Les autres appareils vont le demander.",
  "Feedback": "Votre avis", "Something broken, or an idea? Tell us, and see what happened to what you sent.": "Un souci, une idée ? Dites-le-nous, et suivez ce qu'il en advient.",
  "🐞 Report a bug": "🐞 Signaler un bug", "💡 Suggest an idea": "💡 Proposer une idée",
  // groups
  "Groups": "Groupes", "Home": "Maison", "Invite link": "Lien d'invitation", "New link": "Nouveau lien", "Leave": "Quitter", "Start a group": "Créer un groupe",
  "You see the people you share a group with: their seen movies, ratings and watchlists. People in your other groups don't see each other.": "Vous voyez les personnes de vos groupes : leurs films vus, leurs notes et leurs envies. Les membres de vos différents groupes ne se voient pas entre eux.",
  "The Home link opens your household: share it only with family. For colleagues or friends, start a group below.": "Le lien Maison ouvre votre foyer : ne le partagez qu'en famille. Pour des collègues ou des amis, créez un groupe ci-dessous.",
  "New group, e.g. Work movies": "Nouveau groupe, ex. : Films du bureau", "New group name": "Nom du nouveau groupe",
  "★ = admin: can make a new link (the old one stops working) and rename the group.": "★ = admin : peut créer un nouveau lien (l'ancien ne marche plus) et renommer le groupe.",
  "Reset PIN": "Réinitialiser le PIN", "PIN reset": "Code PIN réinitialisé", "Invite link copied": "Lien d'invitation copié",
  "New link ready. Tap Invite link to share it.": "Nouveau lien prêt. Touchez Lien d'invitation pour le partager.",
  "Group name": "Nom du groupe", "Copy this invite link:": "Copiez ce lien d'invitation :", "Join": "Rejoindre", "Not now": "Plus tard",
  "You'll see each other's seen movies, ratings and watchlists, and can pick movies together on Tonight. People in your other groups won't see them.": "Vous verrez les films vus, les notes et les envies de chacun, et pourrez choisir des films ensemble dans Ce soir. Les membres de vos autres groupes ne les verront pas.",
  // feedback
  "Found a bug or have an idea? It goes straight to the people who build Movie night. We read everything.": "Un bug ou une idée ? Ça arrive directement à ceux qui font Movie night. On lit tout.",
  "Your feedback": "Votre avis", "Send": "Envoyer", "What you sent": "Ce que vous avez envoyé",
  "🐞 Bug": "🐞 Bug", "💡 Idea": "💡 Idée", "💬 Other": "💬 Autre",
  "What happened, and what did you expect? e.g. “Tapping Seen on Swipe didn't move to the next movie.”": "Que s'est-il passé, et qu'attendiez-vous ? ex. : « En touchant Vu dans Trier, le film suivant ne s'est pas affiché. »",
  "What would make it better? e.g. “Show which streaming service has the movie.”": "Qu'est-ce qui l'améliorerait ? ex. : « Afficher sur quelle plateforme est le film. »",
  "Anything else: a movie missing from the list, a question, a thank-you…": "Autre chose : un film qui manque, une question, un merci…",
  "Received": "Reçu", "Planned": "Prévu", "Done ✓": "Fait ✓", "Not planned": "Pas prévu",
  "Thanks! Bug report sent.": "Merci ! Bug signalé.", "Thanks! Sent.": "Merci ! Envoyé.",
  // install
  "Get the app": "Installez l'application", "Install": "Installer", "Got it": "Compris",
  "Installing… Movie night will appear with your apps.": "Installation… Movie night va apparaître avec vos applications.",
  "Installed! Open Movie night from your home screen.": "Installé ! Ouvrez Movie night depuis votre écran d'accueil."
};

const P = [
  [/^(\d+) of (\d+) sorted$/, "$1 sur $2 triés"],
  [/^(\d+) of (\d+) sorted$/, "$1 sur $2 triés"],
  [/^⇅ (Popular|Top rated|Newest|Oldest)(.*)$/, (m, k, rest) => "⇅ " + { Popular: "Populaires", "Top rated": "Mieux notés", Newest: "Récents", Oldest: "Anciens" }[k] + rest],
  [/^(TMDB [\d.]+\/10(?: \([\d.]+k?\))? · )?(\d+) seasons? · (\d+) episodes? · (ended|ongoing|cancelled)$/, (m, v, s, e, st) =>
    `${v || ""}${s} saison${s > 1 ? "s" : ""} · ${e} épisode${e > 1 ? "s" : ""} · ${{ ended: "terminée", ongoing: "en cours", cancelled: "annulée" }[st]}`],
  [/^Next: (S\d+ E\d+) · (\d+)\/(\d+) watched$/, "Suivant : $1 · $2/$3 vus"],
  [/^(\d+) more under Lists → Series → Watching\.$/, "$1 de plus dans Listes → Séries → En cours."],
  [/^(.+): (S\d+ E\d+) watched$/, "$1 : $2 vu"],
  [/^Mark (S\d+ E\d+) of (.+) as watched$/, "Marquer $1 de $2 comme vu"],
  [/^✓ Watched (S\d+ E\d+)$/, "✓ Vu $1"],
  [/^✓ (S\d+ E\d+)$/, "✓ $1"],
  [/^Season (\d+)$/, "Saison $1"],
  [/^Season (\d+) episode (\d+)$/, "Saison $1, épisode $2"],
  [/^Only (films|series) nobody watching has seen, with (?:RT (\d+)%\+ and )?TMDB ([\d.]+)\+ \(([\d.]+)\/5\) when known(?:, up to (\S+))?\.(?: (\d+) hidden: someone isn't interested\.)?(?: (\d+) hidden for actors someone avoids\.)?(?: (\d+) too long\.)?$/,
    (m, k, rt, v, five, up, no, av, long) => `Seulement les ${k === "films" ? "films" : "séries"} que personne ici n'a ${k === "films" ? "vus" : "vues"}, avec ${rt ? `RT ${rt} %+ et ` : ""}TMDB ${v}+ (${five}/5) si connu${up ? `, jusqu'à ${up}` : ""}.${no ? ` ${no} masqué${no > 1 ? "s" : ""} : quelqu'un n'est pas intéressé.` : ""}${av ? ` ${av} masqué${av > 1 ? "s" : ""} (acteurs à éviter).` : ""}${long ? ` ${long} trop longs.` : ""}`],
  [/^Nothing left with these filters\. Try all genres, or swipe more (movies|series)\.$/, (m, k) => `Plus rien avec ces filtres. Essayez tous les genres, ou triez plus de ${k === "movies" ? "films" : "séries"}.`],
  [/^Bring back (\d+) skipped$/, "Remettre les $1 écartés"],
  [/^(\d+) found in the catalog$/, (m, n) => `${n} trouvé${n > 1 ? "s" : ""} dans le catalogue`],
  [/^(\d+) (movies?|series)$/, (m, n, k) => `${n} ${k.startsWith("movie") ? "film" : "série"}${n > 1 ? "s" : ""}`],
  [/^(\d+) (members?)$/, (m, n) => `${n} membre${n > 1 ? "s" : ""}`],
  [/^rated( · avg ([\d.]+))?$/, (m, a, v) => `notés${v ? ` · moy. ${v}` : ""}`],
  // sheet line: "📺 2011–2019 · by David Benioff · HBO"
  [/^(📺 )?(\d{4}(?:–\d{4}|–)?) · by (.*)$/, "$1$2 · de $3"],
  // lists rows: "2021– · Drame · next S3 E2"
  [/^(📺 )?(\d{4}(?:–\d{4}|–)?) · (.*?)( · next (S\d+ E\d+)| · all watched)?$/, (m, tv, y, g, tail, nx) =>
    `${tv || ""}${y} · ${g}${tail ? (nx ? ` · suivant ${nx}` : " · tout vu") : ""}`],
  [/^With (.+)$/, "Avec $1"],
  [/^(Directed|Created) by (.+)$/, (m, k, n) => `${k === "Directed" ? "Réalisé" : "Créé"} par ${n}`],
  [/^On (.+) watchlist$/, (m, who) => { const w = who.split(" and ").map(x => x === "your" ? "vous" : x.replace(/'s$/, "")); const o = w.filter(x => x !== "vous"); return !o.length ? "Dans vos envies" : w.includes("vous") ? "Dans vos envies et celles de " + o.join(" et ") : "Dans les envies de " + o.join(" et "); }],
  [/^(You|.+?) rated (.+) (\d+)\/10$/, (m, w, t, r) => `${w === "You" ? "Vous avez" : w + " a"} noté ${t} ${r}/10`],
  [/^(?:(?:You love|.+? loves) .+?)(?: · (?:You love|.+? loves) .+?)*$/, m => m.split(" · ").map(x => x.startsWith("You love ") ? "Vous adorez " + x.slice(9) : x.replace(/^(.+?) loves /, "$1 adore ")).join(" · ")],
  [/^Heads-up: (.+) usually skip (.+)$/, (m, w, g) => { const p = w.split(" and ").map(x => x === "you" ? "vous" : x); const v = p.includes("vous") ? "évitez" : p.length > 1 ? "évitent" : "évite"; return `Attention : ${p.join(" et ")} ${v} souvent ${g}`; }],
  [/^(.+?): (seen|not seen|not sure|not interested|not sorted yet)(, (\d+)\/(\d+) episodes( \(next (S\d+ E\d+)\))?)?(, (\d+)\/10)?(, wants to watch)?( — “[\s\S]*”)?$/,
    (m, who, st, ep, n, all, nxp, nx, rt, r, w, note) => `${who} : ${{ seen: "vu", "not seen": "pas vu", "not sure": "pas sûr", "not interested": "pas intéressé", "not sorted yet": "pas encore trié" }[st]}${ep ? `, ${n}/${all} épisodes${nx ? ` (suivant ${nx})` : ""}` : ""}${r ? `, ${r}/10` : ""}${w ? ", en a envie" : ""}${note || ""}`],
  [/^Movie nights:$/, "Soirées film :"],
  [/^(.+) with (just me|.+)$/, (m, d, w) => `${d} avec ${w === "just me" ? "moi seul" : w}`, ".night"],
  [/^(\d+) of (\d+) watched(.*)$/, (m, n, a, rest) => `${n} sur ${a} vus${epTail(rest)}`],
  [/^(\d+) episodes? aired(.*)$/, (m, n, rest) => `${n} épisode${n > 1 ? "s" : ""} diffusé${n > 1 ? "s" : ""}${epTail(rest)}`],
  [/^Movie night: (.+)$/, "Soirée film : $1"],
  [/^Join (.+)\?$/, "Rejoindre $1 ?"],
  [/^Members: (.*)$/, (m, x) => `Membres : ${x === "nobody yet" ? "personne pour l'instant" : x}`],
  [/^Welcome to (.+)$/, "Bienvenue dans $1"],
  [/^You're already in (.+)$/, "Vous êtes déjà dans $1"],
  [/^You left (.+)$/, "Vous avez quitté $1"],
  [/^(.+) is now an admin$/, "$1 est maintenant admin"],
  [/^Make admin of (.+)$/, "Nommer admin de $1"],
  [/^In (.+)\.$/, (m, g) => "Dans : " + g.split(", ").map(x => x === "Home" ? "Maison" : x).join(", ") + ".", "#sheetBody"],
  [/^Imported (\d+) swipes$/, "$1 tris importés"],
  [/^Marked (.+) as seen by you$/, "$1 marqué comme vu"],
  [/^Saved\. Enjoyed (.+)\?$/, "Enregistré. $1 vous a plu ?"],
  [/^Not saved: (.*)$/, (m, e) => "Pas enregistré : " + tr(e)],
  [/^Import failed: (.*)$/, (m, e) => "Échec de l'import : " + tr(e)],
  [/^(.+) has seen$/, "$1 a vu", "#segs"],
  [/^Include screen and device details \((.+)\)\. Helps fix bugs\.$/, "Joindre les détails de l'écran et de l'appareil ($1). Ça aide à corriger les bugs."],
  [/^(Add it to your Home Screen|Install Movie night): full screen, its own icon, works offline\.$/, (m, k) => `${k.startsWith("Add") ? "Ajoutez-la à l'écran d'accueil" : "Installez Movie night"} : plein écran, sa propre icône, marche hors connexion.`],
  [/^Details for (.+)$/, "Détails : $1"],
  [/^Seen$/, "Vu"],
  [/^No (movie|series) is (.+?)( with this rating and vote filter)?\.$/, (m, k, g, f) => `Aucun${k === "movie" ? " film" : "e série"} n'est ${g}${f ? " avec ce filtre de note et de votes" : ""}.`],
  [/^Won't suggest (.+) when you're watching$/, "$1 ne vous sera plus proposé"],
  // "🍿 Me", "🍿 Me ✓ 8/10", list rows "22 déc. 2026 · Me, Sam"
  [/^((?:\S+ )?)Me((?: [✓✗?♥★\d/ ]*)?)$/u, "$1Moi$2"],
  [/^(\d{1,2} \S+ \d{4} · )(.*)$/, (m, d, ppl) => d + ppl.split(", ").map(x => x === "Me" ? "Moi" : x).join(", ")],
  // confirm() questions with names in them
  [/^Clear all the episodes you marked in (.+)\?$/, "Effacer tous les épisodes cochés de $1 ?"],
  [/^Make a new invite link for (.+)\? The old link( and the household code)? will stop working for new sign-ins\. People already in stay in\.$/,
    (m, g, hc) => `Créer un nouveau lien d'invitation pour ${home(g)} ? L'ancien lien${hc ? " et le code du foyer" : ""} ne marcher${hc ? "ont" : "a"} plus pour les nouvelles connexions. Ceux qui sont déjà dedans y restent.`],
  [/^Leave (.+)\? You'll stop seeing its members unless you share another group\.$/, (m, g) => `Quitter ${home(g)} ? Vous ne verrez plus ses membres, sauf s'ils sont dans un autre de vos groupes.`],
  [/^Reset (.+)'s PIN\? They'll be signed out everywhere and choose a new one\.$/, "Réinitialiser le PIN de $1 ? Il sera déconnecté partout et en choisira un nouveau."],
  [/^Join “(.+)” on Movie night, our movie tracker: (.+)$/, "Rejoins « $1 » sur Movie night, notre suivi de films : $2"],
  [/^Join “(.+)” on Movie night$/, "Rejoins « $1 » sur Movie night"]
];
const home = g => g === "Home" ? "Maison" : g;
function epTail(rest) {
  return rest.replace(" · next: ", " · suivant : ").replace(" · all caught up ✓", " · à jour ✓").replace(" · new episode ", " · nouvel épisode le ");
}

// translate one string (keeps its leading and trailing spaces)
export function tr(s, el) {
  if (LANG !== "fr" || !s) return s;
  const core = s.replace(/\s+/g, " ").trim();
  if (!core || !/[A-Za-z]/.test(core)) return s;
  let out = D[core];
  if (out === undefined) {
    for (const [re, to, inside] of P) {
      if (inside && !el?.closest?.(inside)) continue;
      if (re.test(core)) { out = core.replace(re, to); break; }
    }
  }
  if (out === undefined || out === core) return s;
  return (/^\s/.test(s) ? " " : "") + out + (/\s$/.test(s) ? " " : "");
}

const ATTRS = ["placeholder", "aria-label", "title"];
function walk(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1) return;
  if (root.tagName === "TEXTAREA") { fixAttrs(root); return; }
  if (root.closest?.("textarea,[data-notr]")) return;
  fixAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    // a note box keeps what people typed, but its placeholder is translated
    acceptNode: n => n.nodeType === 1 && (n.tagName === "TEXTAREA" || n.tagName === "SCRIPT" || n.hasAttribute("data-notr")) ? (n.tagName === "TEXTAREA" && fixAttrs(n), NodeFilter.FILTER_REJECT) : NodeFilter.FILTER_ACCEPT
  });
  let n;
  while ((n = it.nextNode())) n.nodeType === 3 ? fixText(n) : fixAttrs(n);
}
function fixText(n) {
  const p = n.parentElement;
  if (!p || p.tagName === "TEXTAREA" || p.tagName === "SCRIPT" || p.closest("[data-notr]")) return;
  const t = tr(n.nodeValue, p);
  if (t !== n.nodeValue) n.nodeValue = t;
}
function fixAttrs(el) {
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v, el); if (t !== v) el.setAttribute(a, t); } }
}

// translate everything now and whatever the app draws later
export function start() {
  if (LANG !== "fr") return;
  walk(document.body);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "characterData") fixText(m.target);
      else if (m.type === "attributes") fixAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const c = window.confirm.bind(window), p = window.prompt.bind(window);
  window.confirm = q => c(tr(q));
  window.prompt = (q, v) => p(tr(q), v);
}
