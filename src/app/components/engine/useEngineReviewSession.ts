import { useEffect, useRef, useState } from 'react';
import { createEngineProposalRequests } from '../../../utils/engineProposalRequests';
import { createEngineReviewSession } from '../../../utils/engineReviewSession';
import { createEngineReviewPersistence } from '../../../utils/engineReviewPersistence';
import { supabase } from '../../../utils/supabase/client';
import type { ReviewProposal } from '../../../utils/engineReviewLifecycle';

export function useEngineReviewSession(hasPendingEdits: () => boolean) {
  const pendingEdits = useRef(hasPendingEdits);
  pendingEdits.current = hasPendingEdits;
  const [session] = useState(() => createEngineReviewSession(createEngineReviewPersistence(supabase), () => pendingEdits.current()));
  const [snapshot, setSnapshot] = useState(session.snapshot);
  const [requests] = useState(() => createEngineProposalRequests(
    createEngineReviewPersistence(supabase).read,
    proposal => { session.receive(proposal); setSnapshot(session.snapshot()); },
  ));
  useEffect(() => () => requests.cancel(), [requests]);
  return {
    review: snapshot.proposal!, decision: snapshot.decision, busy: snapshot.busy, demo: snapshot.demo,
    requestProposal: async (...args: Parameters<typeof requests.run>) => {
      if (pendingEdits.current()) throw new Error('Finish saving normal edits before generating a proposal.');
      if (session.snapshot().busy) {
        throw new Error('Wait for the current approval to finish before generating another.');
      }
      return requests.run(...args);
    },
    cancelProposal: requests.cancel,
    receive: (proposal: ReviewProposal) => {
      session.receive(proposal);
      setSnapshot(session.snapshot());
    },
    resolve: async (decision: 'approved' | 'declined') => {
      try {
        if (decision === 'declined') session.decline();
        else {
          const approval = session.approve();
          setSnapshot(session.snapshot());
          await approval;
        }
      } finally { setSnapshot(session.snapshot()); }
    },
  };
}
