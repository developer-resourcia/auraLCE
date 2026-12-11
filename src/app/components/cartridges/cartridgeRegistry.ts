import React from 'react';
import { resourceFormat } from '../../../utils/resourceSchema';

// ---------- Cartridge types ----------

export type CartridgeId = 'legacy' | 'concept-mapping' | 'stepwise' | 'math';

export interface CartridgeProps {
  content: Record<string, any>;
  title: string;
  description?: string;
  onClose: () => void;
  isEditMode?: boolean;
  onContentChange?: (content: Record<string, any>) => void;
}

export interface CartridgeDefinition {
  id: CartridgeId;
  label: string;
  // Keys that must be present in the JSON for this cartridge to match
  requiredKeys: string[];
  // Optional custom detector — if present, overrides requiredKeys check
  detect?: (content: Record<string, any>) => boolean;
  // Lazy-loaded component
  component: React.LazyExoticComponent<React.FC<CartridgeProps>>;
}

// ---------- Registry ----------

export const CARTRIDGE_REGISTRY: CartridgeDefinition[] = [
  {
    id: 'stepwise',
    label: 'Step Wise Cartridge',
    requiredKeys: ['step_by_step_understanding'],
    detect: (content) => {
      const steps = content.step_by_step_understanding;
      if (!Array.isArray(steps) || steps.length === 0) return false;
      return steps.some((step: any) => {
        const ex = step?.example;
        if (!ex) return false;
        if (Array.isArray(ex)) return ex.some((e: any) => Array.isArray(e?.steps));
        return Array.isArray(ex.steps);
      });
    },
    component: React.lazy(() =>
      import('./StepWiseCartridge').then(m => ({ default: m.StepWiseCartridge }))
    ),
  },
  {
    id: 'concept-mapping',
    label: 'Concept Mapping Cartridge',
    requiredKeys: ['step_by_step_understanding'],
    detect: (content) => {
      const steps = content.step_by_step_understanding;
      if (!Array.isArray(steps) || steps.length === 0) return false;
      const hasSyntaxRule = (obj: any) =>
        obj != null &&
        typeof obj === 'object' &&
        (
          (Array.isArray(obj.rule?.pattern_slots?.slots) && Array.isArray(obj.rule?.mapped_examples)) ||
          (obj.concept_map != null && typeof obj.concept_map === 'object') ||
          (obj.guided_practice != null && typeof obj.guided_practice === 'object')
        );
      for (const step of steps) {
        if (hasSyntaxRule(step)) return true;
        const bullets = step?.bullet_points;
        if (Array.isArray(bullets) && bullets.length > 0 && hasSyntaxRule(bullets[0])) return true;
      }
      return false;
    },
    component: React.lazy(() =>
      import('./ConceptMappingCartridge').then(m => ({ default: m.ConceptMappingCartridge }))
    ),
  },
  {
    id: 'legacy',
    label: 'Legacy Cartridge',
    requiredKeys: ['overview', 'step_by_step_understanding', 'exercise'],
    component: React.lazy(() =>
      import('./LegacyCartridge').then(m => ({ default: m.LegacyCartridge }))
    ),
  },
  // Math cartridge will be added here when ready:
  // {
  //   id: 'math',
  //   label: 'Math Cartridge',
  //   requiredKeys: ['worked_examples', 'equation_steps'],
  //   component: React.lazy(() => import('./MathCartridge').then(m => ({ default: m.MathCartridge }))),
  // },
];

// ---------- Detection ----------

/**
 * Walks the registry in order. For each entry, uses `detect` if present,
 * otherwise falls back to checking all `requiredKeys` as top-level keys.
 * Returns the first match, or null if nothing matches.
 */
export function detectCartridge(content: Record<string, any>): CartridgeDefinition | null {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return null;
  const format = resourceFormat(content);
  if (format) return CARTRIDGE_REGISTRY.find(definition => definition.id === format) ?? null;
  for (const def of CARTRIDGE_REGISTRY) {
    if (def.detect) {
      if (def.detect(content)) return def;
    } else {
      if (def.requiredKeys.every(k => k in content)) return def;
    }
  }
  return null;
}
