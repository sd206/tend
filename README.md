# Tend

An assistant for ideas, journaling and follow-through. Phase 1 covers quick idea
capture (text, voice, link or share sheet) into topic lists, research on each capture
at the speed you pick, an evening reading slot, and an evening journal.

| Folder | What it is |
| --- | --- |
| `app/` | Expo (React Native, TypeScript) app for iOS, Android and web |
| `functions/` | Cloud Functions for Firebase: research engine, transcription, journal writer |
| `shared/model.ts` | The data model both sides use (Firestore layout and types) |
| `firestore.rules`, `storage.rules` | Per-user privacy rules |

## Research timing

When you capture something, you pick when you need the research. The choice sets the
model and therefore the cost. Tiers live in `RESEARCH_TIERS` in `shared/model.ts`.

| You pick | When it runs | Model and method |
| --- | --- | --- |
| Now | Right away | Claude Haiku 5.5, up to 3 web searches |
| In a few hours | Every 30 min, for captures at least 3 hours old, grouped per topic | Claude Sonnet 5.5, up to 10 web searches |
| End of day (default) | One Message Batch per user about 2 to 3 hours before your evening time, grouped per topic | Claude Opus 5.5 through the Batch API (half price) |
| Skip | Never | None |

Each run reads the topic's summary and open questions so it only covers what's new,
caches your profile and topic notes, lists its sources, and updates the topic.
A monthly budget cap downgrades runs to Haiku when you hit it, and stops at 120%.

## Morning setup checklist

You need these accounts and keys to run Tend for real. Until then you can try it
against the local Firebase emulators (see "Try it locally").

1. **Firebase project** (console.firebase.google.com). Create a project and upgrade it
   to the Blaze pay-as-you-go plan (Cloud Functions and scheduled jobs need it).
   Enable Authentication (Google provider, and Anonymous if you want the dev login),
   Cloud Firestore and Cloud Storage. Add a Web app and copy its config into
   `app/.env` (`EXPO_PUBLIC_FIREBASE_*`). Put the project id in `.firebaserc`.
2. **Google OAuth client ids** (console.cloud.google.com, same project, APIs and
   Services, Credentials). Create OAuth client ids for Web, iOS (bundle id
   `com.tend.app`) and Android, and set them in `app/.env`
   (`EXPO_PUBLIC_GOOGLE_*_CLIENT_ID`). Configure the OAuth consent screen. Phase 1 only
   asks for name and email. Calendar, Tasks and `drive.file` scopes are ready in
   `app/src/config.ts` for phase 2 and turned off for now.
3. **Anthropic API key** (platform.claude.com). Set a monthly spend limit in the
   console as a second safety net, then run
   `firebase functions:secrets:set ANTHROPIC_API_KEY`.
4. **OpenAI API key** for voice transcription (gpt-4o-mini-transcribe), then run
   `firebase functions:secrets:set OPENAI_API_KEY`.
5. **Expo account** (expo.dev). Run `npx eas init` in `app/` and put the project id in
   `EXPO_PUBLIC_EAS_PROJECT_ID` so push notifications work.
6. **Apple developer account** ($99 a year) to install a development build on your
   iPhone. Voice, push and the share sheet need a development build, not Expo Go.

Then deploy: `npm --prefix functions install && firebase deploy`.

## Run it on your phone

Voice, push and the share sheet need a development build (`expo-dev-client`), not Expo Go.
EAS builds it in the cloud, so this works from Windows too.

```bash
cd app
npx eas build --profile development --platform ios      # or android
npx expo start --dev-client                              # then open the Tend dev build
```

A development build loads its JavaScript from `npx expo start` on your computer, which
reads `app/.env`. Preview and production builds don't see `.env` (it is git-ignored),
so add the same `EXPO_PUBLIC_*` values as EAS environment variables before building them.

## Try it locally

```bash
npm --prefix functions install && npm --prefix functions run build
cp functions/.secret.local.example functions/.secret.local   # add your API keys
firebase emulators:start --project demo-tend

cd app && npm install
cp .env.example .env    # set EXPO_PUBLIC_USE_EMULATORS=1
npm start               # press w for web, then "Use without account (dev)"
```

## Tests

```bash
npm --prefix functions test     # vitest, research logic, parsing, budget, timing
cd app && npm run typecheck && npm test
```

Later phases, from the build plan: morning brief and nudges from
your calendar and tasks (phase 2), shared circles (phase 3), smarter timing (phase 4).
