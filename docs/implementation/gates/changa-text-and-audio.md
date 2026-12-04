# Gates: Changa text and audio

Scope: Guided phrase recording and paired pronunciation in the shared contribution, activity, and review workflows.

- [ ] G1: Audio tasks use the existing pilot admission, claim, consent, and review boundaries, with real private recording storage and playback.
  CHECK: npm test -- tests/changa-audio-journey.test.ts tests/changa-pilot-journey.test.ts tests/changa-release-gates.test.ts
  EXPECT: 3 passed
  EVIDENCE: pending

- [ ] G2: Contributors can choose a format, record and listen back, recover work, and find format and next action in activity. Demo uses local sample work.
  CHECK: npm test -- tests/changa-audio-ui.test.tsx tests/changa-contribution-ui.test.tsx tests/demo-review-parity.test.tsx
  EXPECT: 3 passed
  EVIDENCE: pending

- [ ] G3: Full regression suite, typechecks, and lint pass.
  EVIDENCE: pending

- [ ] G4: Verify real microphone and upload recovery on a phone before turning on audio intake.
  EVIDENCE: pending
