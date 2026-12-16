# Crew

A private social app for one friend group. Posts like Instagram, chats like iMessage, and where Stories would be, a row of everyone's profile pictures. Tap a friend to see what they've pinned: a note or a song.

- **Posts**: photo and caption posts from friends, likes, comments.
- **Chats**: one-on-one and group chats (up to 10 people), tapbacks, live updates.
- **Pins**: pin a note or a song link to your profile picture. Tap to see it.
- **Accounts**: email and password. Add friends by username, they accept, you can give them a nickname.
- **Themes**: white, black, sunset, bubblegum, ocean, aurora, plus animated scenes: snow, beach, forest.

It is a static site (plain HTML, CSS and JavaScript, no build step) for GitHub Pages. Accounts and data live in Firebase.

## Try it now

Turn on Pages for this repo (Settings → Pages → Deploy from a branch → `main` / root) and open the site. With no Firebase keys it runs in **demo mode** with pretend friends so you can click around.

## Make it real

Follow [SETUP.md](SETUP.md). It's about 10 minutes and works from a phone.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page shell |
| `css/style.css` | All styling, driven by theme variables |
| `js/config.js` | Where you paste your Firebase config |
| `js/backend.js` | Every database call, written once |
| `js/sdk.js` | Picks the real Firebase SDK or the demo stand-in |
| `js/vendor/firebase.js` | Bundled Firebase SDK (v13.5.1) |
| `js/mock-firebase.js`, `js/demo.js` | Demo mode |
| `js/posts.js`, `js/chats.js`, `js/friends.js`, `js/me.js`, `js/auth.js` | The screens |
| `js/themes.js`, `js/fx.js` | Themes and the snow, beach and forest scenes |
| `firestore.rules` | Database security rules. Publish these in Firebase. |
| `sw.js`, `manifest.webmanifest` | Offline shell and Add to Home Screen |

## Updating the app

When you change files and want phones to pick it up quickly, bump `VERSION` in `js/version.js` and `CACHE` in `sw.js` together (same number). The Me sheet shows the version and has a **Refresh app** button.

## How the data is laid out

- `usernames/{name}` points to a user id, so usernames are unique.
- `users/{uid}` holds the profile, profile picture and pin. Friends are `users/{uid}/friends/{friendUid}`.
- Posts and comments sit under `users/{uid}/posts`.
- `requests/{from}_{to}` are friend invites.
- `chats/{id}` and `chats/{id}/messages/{id}` are chats.

Photos are shrunk on the phone and stored inside the documents as small JPEGs, so Firebase Storage isn't needed.

## Known limits

No push notifications (it's a web app), group chats cap at 10, chats are text only, the feed shows each friend's 15 newest posts.

## Honest status

Demo mode, the screens, and the app logic are tested in a browser. The connection to a real Firebase project and `firestore.rules` could not be run against Firebase's emulator when this was built, so the first real sign-up is the first live test. If something says "The database said no", re-publish `firestore.rules` and tell whoever's maintaining this what you were doing.
