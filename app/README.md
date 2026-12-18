# Tend app (Expo)

Phase 1 client: sign-in, quick capture (text / voice / link / share sheet), ideas, topics,
tonight's reading slot, evening journal, settings. Data model: `../shared/model.ts`
(imported as `@shared/model`; Metro watches `../shared`).

```bash
npm install
cp .env.example .env        # fill in, or set EXPO_PUBLIC_USE_EMULATORS=1 for local emulators
npm start                   # needs a development build for voice, push and share sheet
npm run typecheck && npm test
```

- Share sheet uses `expo-share-intent` (config plugin): needs `npx expo run:ios|android` or an EAS dev build, not Expo Go.
- Deep link capture: `tend://capture?url=https://example.com&text=optional`.
- "Read" state: opening a write-up sets `idea.researchStatus = 'read'` on the run's ideas (runs are server-written).
