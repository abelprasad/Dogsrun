## What & why

## Risk tier

Pick one. Tier is set by blast radius, not diff size. When unsure, go one tier up.

- [ ] **Tier 1 — full read:** auth/sessions, payments, DB migrations, deletes, public API/schema, security-sensitive, anything irreversible
- [ ] **Tier 2 — skim + evidence:** business logic with tests, features behind a flag, refactors with green tests, dependency bumps
- [ ] **Tier 3 — summary + green gate:** copy/content, isolated UI, new tests, docs, formatting

## Verification

Evidence, not prose. Link the proof.

- [ ] `npm run lint` passes
- [ ] `npx tsc --noEmit` passes
- [ ] `npm run test:unit` passes
- [ ] Verified locally / on the Vercel preview (link or screenshot below)
- [ ] Fresh-context review done (a session that did not write this code read the diff)

Evidence:

## Rollback

How to undo this in minutes if it breaks production (revert commit, flag flip, redeploy last good build). If rollback is hard, say why and what the mitigation is.

## Related issue

Closes #
