# Gates: Repeatable text pilot fixtures

- [x] G1: Internal fixtures require an explicit eligible manager actor and language, create open text work with clear attribution, and converge on retry without editing existing work.
  CHECK: npm test -- tests/changa-pilot-fixtures.test.ts
  EXPECT: /passed/
  EVIDENCE: Fixture, pilot-policy and campaign-allocation registered-handler suites passed 36/36. Checks cover scope and attribution, visibility and claimability, alias and concurrent retries, preservation of staff edits, incomplete batches, and retirement of the actor-free producer.

## Disposable integration deployment

Use an isolated development deployment with an existing non-guest admin or
moderator in the configured pilot cohort. Select that account's Convex user
document ID and a configured pilot language. In addition to the pilot and
intake flags, set `SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES=true` on that deployment
for the fixture installation.

```bash
npx convex run changa/pilotFixtures:seedTextPilot '{"actorUserId":"<users document ID>","languageCode":"sw"}'
```

The command returns a campaign and the word, phrase, and sentence task IDs
in that order. One batch is created per canonical language and fixture
version. Rerunning with the same actor returns the same IDs and leaves
campaign and task edits intact. A different actor or a missing fixture row
requires operator inspection. The command does not synthesize accounts,
submissions, or consent grants.

The retired `changa/seedSheng:seedShengData` command reports the replacement
and leaves previously stored records unchanged.
