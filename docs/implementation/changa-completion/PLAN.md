# Changa completion

Use CHANGA_IMPLEMENTATION_PLAN.md as the product scope. Work in sequence from C04 through connected C06 and then C05. Keep the sample-only preview separate. Dataset release and model training remain separate milestones. Preserve the existing worktree and existing pilot ACLs.

| Leaf | Ownership and interface |
| --- | --- |
| Admin API | New convex/changa/admin.ts and associated tests. Expose listCampaigns, listTasks, updateCampaign, updateTask with generated ids, expectedClerkId, bounded results, manager and language checks. Keep existing producers and accounting state semantics; coordinate exact client DTO with root. No changes to shared schema, generated files or other leaves. |
| Fixtures | New convex/changa/pilotFixtures.ts and tests. Internal explicit actor-only idempotent deterministic text fixtures for local integration using pilot role/language policy, no deployments or test writes to external services. Own any required narrow schema index addition; coordinate before editing generated files. |
| Consumer | ChangaHome.tsx, ChangaCampaigns.tsx, and narrowly related frontend helper/tests. Use getPilotAccess and authoritative campaign progress, scope proposals to eligible text languages/types, distinguish windowed and account totals. Preserve working dev-only fixtures. |
| Integration | Root owns application routes, generated API typing, admin UI, end-to-end acceptance and later media/dialect contracts. |

## Status
