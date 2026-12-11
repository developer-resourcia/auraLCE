import { z } from 'zod';
import { captureReviewProposal } from './engineReviewLifecycle';
import type { ReviewProposal, ReviewTarget } from './engineReviewLifecycle';

const outputSchema = z.object({ after: z.unknown(), report: z.unknown() }).strict();
export type RequestInput = Omit<ReviewProposal, 'before' | 'after' | 'report' | 'revision'>;
export type ProposalTransport = (input: RequestInput & { baseline: ReviewTarget; signal: AbortSignal }) => Promise<unknown>;

export function createEngineProposalRequests(
  read: (targetId: string, stage: ReviewProposal['stage']) => Promise<ReviewTarget>,
  receive: (proposal: ReviewProposal) => void,
) {
  let active: AbortController | undefined;
  const cancel = () => { active?.abort(); active = undefined; };
  return {
    cancel,
    async run(input: RequestInput, transport: ProposalTransport) {
      cancel();
      const request = new AbortController();
      active = request;
      const captured = structuredClone(input);
      const checkActive = () => {
        if (request.signal.aborted || active !== request) throw new DOMException('Proposal request cancelled.', 'AbortError');
      };
      try {
        const baseline = structuredClone(await read(captured.targetId, captured.stage));
        checkActive();
        if (baseline.targetId !== captured.targetId) throw new Error('Proposal baseline belongs to a different target.');
        const output = outputSchema.parse(await transport({ ...captured, baseline: structuredClone(baseline), signal: request.signal }));
        checkActive();
        const proposal = captureReviewProposal({ ...captured, before: baseline.value, revision: baseline.revision, ...output } as ReviewProposal);
        checkActive();
        receive(proposal);
        return proposal;
      } finally {
        if (active === request) active = undefined;
      }
    },
  };
}
