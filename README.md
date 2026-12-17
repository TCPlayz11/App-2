# Crew

A private social app for one friend group. Memories (trips and things you've done), chats like iMessage, and where Stories would be, a row of everyone's profile pictures. Tap a friend to see what they've pinned: a note or a song.

- **Memories tab**: what your friends shared. **Your profile** holds your own memories (a title, a date, up to 4 photos and a story, with likes and comments). Photos slide: swipe, or use the arrows and the 1/3 counter.
- **Chats**: one-on-one and group chats (up to 10 people), tapbacks, live updates. The **+** next to the message box adds photos, polls and events (with Going / Maybe / Can't).
- **You tab**: your picture, pin, a grid of your pictures, theme, change password, and the app version.
- **Pins**: pin a note or a song link to your profile picture. Tap to see it.
- **Dev tools**: signed in as the username `cameron`, the You tab gets extra tools (screen diagnostics, layout guides, an error log and a copy-debug-info button). Nobody else sees them. This is cosmetic only: it unlocks nothing in the database, so register `cameron` first and change `DEV_USERS` in `js/me.js` to add more.
- **Accounts**: email and password. Add friends by username, they accept, you can give them a nickname.
- **Themes**: white, black, sunset, bubblegum, ocean, aurora, plus animated scenes: snow, beach, forest.

It is a static site (plain HTML, CSS and JavaScript, no build step) for GitHub Pages. Accounts and data live in Firebase.

## Try it now

Turn on Pages for this repo (Settings → Pages → Deploy from a branch → `main` / root) and open the site. With no Firebase keys it runs in **demo mode**: everything stays on your phone and you're the only person in it. Real friends need Firebase.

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

The `apple-mobile-web-app-*` meta tags in `index.html` are read only when the app is added to the Home Screen. If you change one, delete the Home Screen icon and add it again. (Crew leaves out `black-translucent` on purpose: on iOS 26 it makes Home Screen apps end about 59pt short of the bottom.)

When you change files and want phones to pick it up quickly, bump `VERSION` in `js/version.js` and `CACHE` in `sw.js` together (same number). Your profile shows the version, and **Me → Refresh app** pulls the newest files.

## How the data is laid out

- `usernames/{name}` points to a user id, so usernames are unique.
- `users/{uid}` holds the profile, profile picture and pin. Friends are `users/{uid}/friends/{friendUid}`.
- Memories and their comments sit under `users/{uid}/posts` (the name is kept from the first version).
- `requests/{from}_{to}` are friend invites.
- `chats/{id}` and `chats/{id}/messages/{id}` are chats.

Photos are shrunk on the phone and stored inside the documents as small JPEGs, so Firebase Storage isn't needed.

## Known limits

No push notifications (it's a web app), group chats cap at 10, the Memories tab shows each friend's 15 newest memories, and your profile loads your 60 newest, five at a time, photos are shrunk to roughly 1000 px.

## Honest status

Demo mode, the screens, and the app logic are tested in a browser at phone sizes. The connection to a real Firebase project and `firestore.rules` could not be run against Firebase's emulator when this was built, so the first real sign-up is the first live test. The rules changed in v3 (memories, photo/poll/event messages), so re-publish them if you published an older copy. If something says "The database said no", re-publish `firestore.rules` and tell whoever's maintaining this what you were doing.
