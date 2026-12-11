export type EngineSlashCommandName =
  | 'usage'
  | 'status'
  | 'retry'
  | 'cancel'
  | 'clear-session'
  | 'help';

export interface EngineSlashCommandSpec {
  name: EngineSlashCommandName;
  command: `/${EngineSlashCommandName}`;
  label: string;
  description: string;
}

export const ENGINE_SLASH_COMMANDS: ReadonlyArray<EngineSlashCommandSpec> = [
  {
    name: 'usage',
    command: '/usage',
    label: 'Usage & Quotas',
    description: 'Inspect generation attempts, token usage, and open the Usage panel.',
  },
  {
    name: 'status',
    command: '/status',
    label: 'Engine Status',
    description: 'Show active stage, target, selected AI model, review queue, and attachments.',
  },
  {
    name: 'retry',
    command: '/retry',
    label: 'Retry Last Proposal',
    description: 'Re-run Step 2 generation for the latest proposal card in this thread.',
  },
  {
    name: 'cancel',
    command: '/cancel',
    label: 'Cancel In-Flight Run',
    description: 'Abort any active chat analysis or Step 2 generation immediately.',
  },
  {
    name: 'clear-session',
    command: '/clear-session',
    label: 'Clear Chat Session',
    description: 'Start a fresh chat thread for the current stage without altering saved content.',
  },
  {
    name: 'help',
    command: '/help',
    label: 'Command Help',
    description: 'List available Engine slash commands and attachment controls.',
  },
];

export interface ParsedEngineSlashCommand {
  name: EngineSlashCommandName;
  command: `/${EngineSlashCommandName}`;
  argsText: string;
}

const ALIAS_MAP: Record<string, EngineSlashCommandName> = {
  '/usage': 'usage',
  '/status': 'status',
  '/retry': 'retry',
  '/cancel': 'cancel',
  '/stop': 'cancel',
  '/clear-session': 'clear-session',
  '/clear': 'clear-session',
  '/help': 'help',
};

export function parseEngineSlashCommand(rawInput: string | null | undefined): ParsedEngineSlashCommand | null {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed.startsWith('/')) return null;
  const firstSpace = trimmed.search(/\s/);
  const token = (firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace)).toLowerCase();
  const argsText = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  const matched = ALIAS_MAP[token];
  if (!matched) return null;
  return {
    name: matched,
    command: `/${matched}`,
    argsText,
  };
}

export function matchSlashCommandSuggestions(rawInput: string | null | undefined): EngineSlashCommandSpec[] {
  const trimmed = String(rawInput ?? '').trimLeft();
  if (!trimmed.startsWith('/') || /\s/.test(trimmed)) return [];
  const q = trimmed.toLowerCase();
  return ENGINE_SLASH_COMMANDS.filter(
    (item) => item.command.startsWith(q) || item.name.includes(q.slice(1)),
  );
}

export interface EngineStatusSummaryInput {
  stage: string;
  subjectName?: string | null;
  className?: string | null;
  chapterTitle?: string | null;
  targetTitle?: string | null;
  modelId: string;
  modelLabel?: string | null;
  isGenerating: boolean;
  hasPendingProposal: boolean;
  hasPendingReview: boolean;
  composerAttachmentCount: number;
  savedFileCount: number;
}

export function formatEngineStatusCommandReply(input: EngineStatusSummaryInput): string {
  const workspaceLabel = [input.className, input.subjectName].filter(Boolean).join(', ') || 'No workspace selected';
  const targetParts = [input.chapterTitle, input.targetTitle]
    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
    .join(', ');
  const modelDisplay = input.modelLabel ? `${input.modelLabel} (\`${input.modelId}\`)` : `\`${input.modelId}\``;
  const runState = input.isGenerating ? 'Running (use `/cancel` to abort)' : 'Idle';
  const proposalState = input.hasPendingProposal ? 'Pending confirmation in chat (`Confirm` / `/retry`)' : 'None pending';
  const reviewState = input.hasPendingReview ? 'Pending approval in Review panel' : 'Clean (no unreviewed diff)';

  return [
    '### Engine Status',
    ...(workspaceLabel !== 'No workspace selected' ? [`#### ${workspaceLabel}`] : []),
    '',
    `- **Workspace**: ${workspaceLabel}`,
    `- **Active Stage**: \`${input.stage}\``,
    `- **Selected Target**: ${targetParts || 'None selected'}`,
    `- **AI Model**: ${modelDisplay}`,
    `- **Execution State**: ${runState}`,
    `- **Proposal Card**: ${proposalState}`,
    `- **Review Queue**: ${reviewState}`,
    `- **Composer Attachments**: ${input.composerAttachmentCount} attached in composer`,
    `- **Saved Workspace Files**: ${input.savedFileCount} saved in Files`,
  ].join('\n');
}

export function formatEngineHelpCommandReply(): string {
  const rows = ENGINE_SLASH_COMMANDS.map(
    (cmd) => `- **${cmd.command}**: ${cmd.description}`,
  );
  return [
    '### Engine Slash Commands',
    '',
    ...rows,
    '',
    'Each attached file in the composer includes a **Priority** toggle (**Supplement** vs **Primary Focus**) and automatic stage-aware **Role** tagging (`Content Source`, `Question Import`, `Visual Asset`, `Structure Reference`, `Pedagogical Reference`).',
  ].join('\n');
}
