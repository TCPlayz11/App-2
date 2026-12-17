# Going live with Crew (from your phone)

Crew works out of the box in **demo mode**: everything stays on your phone and you're the only person in it. To get real accounts and real friends you connect it to a free Firebase project. It takes about 10 minutes and you can do all of it in mobile Safari.

You do three things: turn on Pages, make a Firebase project, paste six values into `js/config.js`.

## 1. Turn on GitHub Pages

1. In this repo on github.com, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Pick branch **main** and folder **/ (root)**, then **Save**.
4. Wait a minute or two. The site appears at `https://<your-username>.github.io/<repo-name>/`.

Open it, then in Safari tap Share → **Add to Home Screen** to get the app icon.

## 2. Make the Firebase project

Go to **console.firebase.google.com** and sign in with a Google account. Stay on the free **Spark** plan; Crew doesn't need anything paid.

1. **Add project.** Name it anything (for example `crew`). You can turn Google Analytics off.
2. **Add a web app.** On the project home page tap the web icon (`</>`), give it a nickname, and skip "Firebase Hosting". Firebase then shows a block of code with `firebaseConfig`. Keep that page open, you need it in step 3.
3. **Turn on email sign-in.** Open **Build → Authentication → Get started → Sign-in method → Email/Password**, switch on the first toggle, and **Save**.
4. **Create the database.** Open **Build → Firestore Database → Create database**. Pick any location near you and choose **Production mode**.
5. **Publish the rules.** In Firestore open the **Rules** tab. Delete what's there, paste in the whole contents of `firestore.rules` from this repo, and tap **Publish**. This step matters: the rules are what stop strangers from reading your friends' posts.

## 3. Paste the config into the app

1. In this repo on github.com open `js/config.js` and tap the pencil icon.
2. Copy the six values from Firebase's `firebaseConfig` block into the quotes, so it looks like this (your values will differ):

   ```js
   export const firebaseConfig = {
     apiKey: 'AIza...',
     authDomain: 'crew-abc12.firebaseapp.com',
     projectId: 'crew-abc12',
     storageBucket: 'crew-abc12.firebasestorage.app',
     messagingSenderId: '1234567890',
     appId: '1:1234567890:web:abcdef123456',
   };
   ```

3. Tap **Commit changes**. Pages rebuilds in a minute or two.
4. Open the site, then **Me → Refresh app**. The "Demo mode" note disappears and the login screen asks for a real email.

`storageBucket` is not used (photos are stored inside the database), but paste it anyway so the config stays whole.

## If something goes wrong

| What you see | Fix |
| --- | --- |
| "Email sign-in is not switched on" | Step 2.3: enable Email/Password. |
| "The database said no" | Step 2.5: publish `firestore.rules`, then reload. |
| "This site isn't allowed to sign in" / unauthorized domain | Firebase → Authentication → Settings → **Authorized domains** → add `<your-username>.github.io`. |
| Still in demo mode after pasting | The change hasn't deployed yet, or one of `apiKey`, `projectId`, `appId` is empty. Wait a minute and use **Me → Refresh app**. |
| Old version keeps showing | **Me → Refresh app**, or close and reopen the app twice. |

## Forgot your password

On the sign-in screen, tap **Forgot password?** and enter your email. Firebase sends a link (check spam), you pick a new password there, then sign in as normal. If you're already signed in, **Me → Change password → Forgot your current password?** sends the link to your account's email. In demo mode there's no inbox, so the same screens let you set a new password right on the phone.

## Is it safe to put the config in a public repo?

Yes. Firebase web config values identify your project, they aren't passwords, and Firebase's docs treat them as public. What protects the data is `firestore.rules`: only signed-in users can write their own stuff, and you can only read posts and profiles of people who are already your friend. Don't skip publishing them.

Never put a service account key or any private key in this repo.

## Demo mode, for reference

- You start with nothing: no friends, no chats. Make memories, set a pin, try themes and change your password.
- Friends and chats need a second real account, so set up Firebase to try those.
- **Me → Reset demo data** wipes the demo and starts over.

Demo data lives in your browser only. It is never uploaded, and it disappears if you clear Safari's website data.

## Limits to know about

- No push notifications. A web app can't buzz your phone when it's closed. Chats update live while the app is open, and the Chats tab shows a dot for unread messages.
- Group chats hold up to 10 people.
- Chat photos, polls and events are stored inside the chat's documents, so they are best for a friend group, not for huge photo dumps.
- The Friends feed shows each friend's 15 newest memories.
- Removing a friend doesn't remove them from chats you already share.
- Firebase's free plan has daily read/write limits. A friend group won't come close.
