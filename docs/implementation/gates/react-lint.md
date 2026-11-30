# Gates: bounded React lint repair

Scope: Resolve newly surfaced lint errors in TaskContributionScreen and CommunitiesScreen; preserve HomeSearchScreen owned by the other session.

- [x] G1: Consent timestamp is created at the relevant event, and community prop/local interaction behavior stays correct without synchronous state mirroring in an effect.
  EVIDENCE: Sol inspected every consent use; the factory is called only in draft-save/submit events with unchanged opt-in/scopes. Community changes derive current props and associate local updates with their source; Sol preserved functional setState to retain batched join/leave updates. Scoped lint and whitespace checks passed.

- [x] G2: Scoped lint, relevant existing tests and typechecks pass without weakening rules or changing consent permissions.
  EVIDENCE: Leaf TypeScript passed before sibling edits. Sol reran scoped ESLint (exit 0) and existing Changa/UI-workflow/privacy suites (43 tests passed). No existing test directly exercises these screens; manual diff/caller review supplied that evidence. Parent typecheck now sees unfinished sibling dashboard errors, so no current full-branch pass is claimed. HomeSearchScreen remains outside this leaf with two known lint findings.
