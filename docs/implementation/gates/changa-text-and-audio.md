# Gates: Changa text and audio

Scope: Guided phrase recording and paired pronunciation in the shared contribution, activity, and review workflows.

Connected recording intake uses the default-off Convex setting `SAMIATI_ENABLE_CHANGA_AUDIO` alongside the existing Changa intake and pilot settings. Once audio is verified on a phone, a language manager can open each recording prompt from Changa Admin. Guided recording and pronunciation each use private collection and human review.

- [x] G1: Audio tasks use the existing pilot admission, claim, consent, and review boundaries, with real private recording storage and playback.
  CHECK: npm test -- tests/changa-audio-journey.test.ts tests/changa-pilot-journey.test.ts tests/changa-release-gates.test.ts
  EXPECT: 3 passed
  EVIDENCE: Start at  11:45:19 | Duration  2.64s (transform 2.82s, setup 0ms, import 3.07s, tests 2.23s, environment 1ms)

- [x] G2: Contributors can choose a format, record and listen back, recover work, and find format and next action in activity. Demo uses local sample work.
  CHECK: npm test -- tests/changa-audio-ui.test.tsx tests/changa-contribution-ui.test.tsx tests/demo-review-parity.test.tsx
  EXPECT: 3 passed
  EVIDENCE: Start at  11:45:25 | Duration  16.46s (transform 3.98s, setup 0ms, import 9.87s, tests 2.45s, environment 24.46s)

- [x] G3: Full regression suite, typechecks, and lint pass.
  EVIDENCE: npm test reported 137 files and 1,705 tests passed. TypeScript, ESLint, and git diff --check exited 0.

- [ ] G4: Verify real microphone and upload recovery on a phone before turning on audio intake.
  EVIDENCE: T3 device inventory reported Medium_Phone as an Android emulator with physical=false and listed no physical phone.

ABANDON: G4 The device inventory found an Android emulator and no physical phone. The connected recording capability remains off by default.
