import { z } from 'zod';
import { normalizeEngineJson, normalizeEngineOutline } from './engineValidation';
import type { EngineStage } from './engineValidation';
import type { ReviewPersistence } from './engineReviewLifecycle';

type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

const storedTarget = z.object({ targetId: z.string().uuid(), revision: z.string().regex(/^[a-f0-9]{32}$/), value: z.unknown() });
const receipt = z.object({ proposalId: z.string().min(1), targetId: z.string().uuid(), stage: z.string(), saved: z.literal(true) });

export function createEngineReviewPersistence(client: RpcClient, beforeCommit: () => void = () => {}): ReviewPersistence {
  const normalize = (stage: EngineStage, value: unknown) => stage === 'Outline'
    ? normalizeEngineOutline(value, 'input') : normalizeEngineJson(stage, value, 'input');
  return {
    async read(targetId, stage) {
      z.string().uuid().parse(targetId);
      const { data, error } = await client.rpc('aura_review_read', { p_stage: stage, p_target_id: targetId });
      if (error) throw new Error(error.message);
      const target = storedTarget.parse(data);
      if (target.targetId !== targetId) throw new Error('The database returned a different review target.');
      return { ...target, value: normalize(stage, target.value) };
    },
    async commit(input) {
      beforeCommit();
      z.string().uuid().parse(input.targetId);
      z.string().regex(/^[a-f0-9]{32}$/).parse(input.expectedRevision);
      const { data, error } = await client.rpc('aura_review_commit', {
        p_stage: input.stage, p_target_id: input.targetId, p_expected_revision: input.expectedRevision,
        p_value: input.value, p_proposal_id: input.proposalId,
      });
      if (error) throw new Error(error.message);
      const saved = receipt.parse(data);
      if (saved.targetId !== input.targetId || saved.stage !== input.stage || saved.proposalId !== input.proposalId) {
        throw new Error('Approval confirmation does not match the proposal. Reload the target before retrying.');
      }
    },
    async isCommitted(input) {
      const { data, error } = await client.rpc('aura_review_status', {
        p_stage: input.stage, p_target_id: input.targetId, p_expected_revision: input.expectedRevision,
        p_value: input.value, p_proposal_id: input.proposalId,
      });
      if (error) throw new Error(error.message);
      return z.boolean().parse(data);
    },
  };
}
