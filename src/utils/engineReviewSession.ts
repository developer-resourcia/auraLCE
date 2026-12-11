import { createDemoReview } from './engineReview';
import { createReviewLifecycle } from './engineReviewLifecycle';
import type { ReviewPersistence, ReviewProposal } from './engineReviewLifecycle';

export function createEngineReviewSession(persistence: ReviewPersistence, hasPendingEdits: () => boolean) {
  const sample = createDemoReview();
  let demoValue: unknown = structuredClone(sample.before);
  let demoRevision = 'demo-1';
  let demo = true;
  const checkEdits = () => {
    if (hasPendingEdits()) throw new Error('Finish saving normal edits before reviewing or approving a proposal.');
  };
  const demoPersistence: ReviewPersistence = {
    read: async targetId => ({ targetId, revision: demoRevision, value: structuredClone(demoValue) }),
    commit: async input => {
      if (input.expectedRevision !== demoRevision) throw new Error('The demo changed. Open a new review.');
      demoValue = structuredClone(input.value);
      demoRevision = 'demo-2';
    },
  };
  let lifecycle = createReviewLifecycle(demoPersistence);
  lifecycle.receive({ ...sample, proposalId: 'demo-proposal', targetId: 'demo-resource', revision: demoRevision });
  return {
    snapshot() { return { ...lifecycle.snapshot(), demo }; },
    receive(input: ReviewProposal) {
      checkEdits();
      if (lifecycle.snapshot().busy) throw new Error('Wait for the current approval to finish.');
      const next = createReviewLifecycle({
        read: persistence.read,
        isCommitted: persistence.isCommitted,
        commit: async value => { checkEdits(); await persistence.commit(value); },
      });
      const captured = next.receive(input);
      lifecycle = next;
      demo = false;
      return captured;
    },
    decline() { lifecycle.decline(); },
    async approve() { if (!demo) checkEdits(); return lifecycle.approve(); },
  };
}
