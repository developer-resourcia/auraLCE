import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  FileText,
  Grid3X3,
  Image as ImageIcon,
  Lightbulb,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import {
  summarizeReportFeedbackSubmission,
  type EngineInlineInputPrompt,
} from '../../../utils/engineChats';
import {
  SAME_AS_CONTENT_LANGUAGE,
  normalizeQuestionLanguage,
  type EngineAssessmentQuestionSample,
} from '../../../utils/questionLanguages';
import {
  extractHtmlEmbedSummary,
  extractVideoPosterFrame,
  normalizePresentGridLayout,
  presentGridDimensions,
  renderPresentGridComposite,
  type EngineLessonUploadedVideo,
  type EnginePresentUploadedEmbed,
  type EnginePresentUploadedImage,
  type EnginePresentUploadedVideo,
  type PresentGridLayout,
} from '../../../utils/presentImageGridComposite';
import { QuestionLanguagePicker } from './QuestionLanguagePicker';
import {
  formatPresentEmbedSuggestionsForCopy,
  formatPresentImageSuggestionsForCopy,
  presentEmbedSuggestions,
  presentImageSuggestions,
} from '../../../utils/PresentPrompts/Framework/shared';
import {
  formatLessonEmbedSuggestionsForCopy,
  formatLessonImageSuggestionsForCopy,
  lessonEmbedSuggestions,
  lessonImageSuggestions,
} from '../../../utils/LessonPrompts/Framework/shared';
import {
  RESOURCE_CARTRIDGE_SPECS,
  formatResourceCartridgeLabel,
  isValidResourceCartridge,
  normalizeResourceCartridge,
} from '../../../utils/ResourcePrompts/Framework/shared';
import type { EngineResourceCartridge } from '../../../utils/engineContextSnapshot';
import {
  renderPinnedStepImageComposite,
  resourcePinGrid,
  resourcePinPosPercent,
  type EngineResourceImageStepwiseTopicInput,
  type EngineResourceLegacyTopicImage,
  type EngineResourceStepPin,
} from '../../../utils/resourceStepImageComposite';
import { AuraMessageBubbleFrame, useAuraMessageSender } from './AuraMessageIdentity';
import {
  extractStrictSingleSubtitle,
  sanitizeBubbleTextNoEmDash,
  stripCountsFromBubbleHeading,
} from '../../../utils/structuredMessageBubble';
import { useScaledEmbedViewport } from '../../../utils/embedViewportScale';

export interface EngineInlineInputSubmission {
  promptText: string;
  summaryLabel: string;
  numericValue?: number;
  readQuestionsPerImage?: number;
  questionLanguage?: string;
  questionSamples?: EngineAssessmentQuestionSample[];
  presentImages?: EnginePresentUploadedImage[];
  presentVideos?: EnginePresentUploadedVideo[];
  presentEmbeds?: EnginePresentUploadedEmbed[];
  lessonVideos?: EngineLessonUploadedVideo[];
  resourceCartridge?: EngineResourceCartridge;
  imageStepwiseTopics?: EngineResourceImageStepwiseTopicInput[];
  legacyTopicImages?: EngineResourceLegacyTopicImage[];
}

export interface EngineInlineInputBubbleProps {
  prompt: EngineInlineInputPrompt;
  autoFocus?: boolean;
  disabled?: boolean;
  hasSavedFiles?: boolean;
  onExtractSampleFile?: (file: File) => Promise<{ content: string }>;
  onUploadPresentImage?: (file: File) => Promise<string>;
  onUploadPresentVideo?: (file: File) => Promise<string>;
  onUploadPresentEmbed?: (file: File) => Promise<string>;
  onUploadLessonVideo?: (file: File) => Promise<string>;
  onTranscribeLessonVideo?: (videoUrl: string) => Promise<string>;
  onSubmit: (submission: EngineInlineInputSubmission) => void;
  onTriggerAction?: (
    action:
      | 'upload_file'
      | 'pick_saved_file'
      | 'open_source_stage'
      | 'open_library_modal'
      | 'confirm_delete_file',
    summaryLabel?: string,
  ) => void;
  /** Cancel, outside the bubble, closes the card unanswered and reports this summary label. */
  onCancel?: (summaryLabel: string) => void;
  /** Open Report, above Submit, shows the earlier-phase report the form was built from. */
  onOpenReport?: () => void;
}

interface SampleUploadEntry {
  id: string;
  name: string;
  status: 'reading' | 'ready' | 'error';
  excerpt: string;
  errorMessage?: string;
}

interface PresentImageUploadEntry {
  id: string;
  name: string;
  file?: File;
  status: 'uploading' | 'ready' | 'error';
  fileUrl: string;
  gridLayout: PresentGridLayout;
  gridReference: string;
  compositeBase64?: string;
  compositeMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl?: string;
  compositePreviewUrl?: string;
  /** Set when the upload succeeded but the Col × Row reference map could not be drawn. */
  mapError?: string;
  errorMessage?: string;
}

interface PresentVideoUploadEntry {
  id: string;
  name: string;
  sourceKind: 'upload' | 'url';
  status: 'uploading' | 'ready' | 'error';
  fileUrl: string;
  url: string;
  durationSeconds?: number;
  posterFrameBase64?: string;
  posterMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  /** Local object URL so a picked file previews before its upload finishes. */
  previewUrl?: string;
  errorMessage?: string;
}

interface PresentEmbedUploadEntry {
  id: string;
  name: string;
  status: 'uploading' | 'ready' | 'error';
  fileUrl: string;
  htmlExcerpt?: string;
  previewHtml?: string;
  errorMessage?: string;
}

interface LessonVideoUploadEntry extends PresentVideoUploadEntry {
  transcribing?: boolean;
  transcript: string;
  transcriptError?: string;
  questionCountRaw?: string;
}

interface ResourceStepImageDraft {
  id: string;
  name: string;
  status: 'uploading' | 'ready' | 'error';
  fileUrl: string;
  previewUrl?: string;
  orientation: 'landscape' | 'portrait';
  pins: EngineResourceStepPin[];
  compositeBase64?: string;
  compositeMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  errorMessage?: string;
}

interface ResourceImageTopicDraft {
  topicNumber: number;
  topicTitle: string;
  problemFormat: 'text' | 'equation';
  problemContent: string;
  stepImages: ResourceStepImageDraft[];
}

interface LegacyTopicImageDraft {
  topicNumber: number;
  topicTitle: string;
  name: string;
  status: 'uploading' | 'ready' | 'error';
  fileUrl: string;
  previewUrl?: string;
  errorMessage?: string;
}

const SAMPLE_ACCEPT =
  '.pdf,.docx,.txt,.md,.json,.csv,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const PRESENT_IMAGE_ACCEPT =
  '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const PRESENT_VIDEO_ACCEPT =
  '.mp4,.webm,.mov,video/mp4,video/webm,video/quicktime';
const PRESENT_EMBED_ACCEPT = '.html,.htm,text/html';
const MAX_PRESENT_IMAGES = 4;
const MAX_PRESENT_VIDEOS = 4;
const MAX_PRESENT_EMBEDS = 4;

/** Clipboard write with an execCommand fallback for embedded previews that block the async API. */
async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

// Covers watch links with `v=` anywhere in the query (e.g. `?si=…&v=`), youtu.be, embed, shorts, and live.
const YOUTUBE_ID_PATTERN =
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/i;
const VIMEO_ID_PATTERN = /vimeo\.com\/(?:video\/)?(\d+)/i;
const DIRECT_VIDEO_URL_PATTERN = /\.(?:mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i;

function deriveVideoLabelFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const yt = trimmed.match(YOUTUBE_ID_PATTERN);
  if (yt) return `YouTube Video (${yt[1]})`;
  const vm = trimmed.match(VIMEO_ID_PATTERN);
  if (vm) return `Vimeo Video (${vm[1]})`;
  try {
    const parsed = new URL(trimmed);
    const lastSeg = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '');
    if (lastSeg) return lastSeg.slice(0, 60);
    return parsed.hostname;
  } catch {
    return trimmed.slice(0, 50) || 'Linked Video';
  }
}

/** Type row value: the uploaded file's format, or which kind of link was added. */
function presentVideoTypeLabel(video: PresentVideoUploadEntry): string {
  if (video.sourceKind === 'upload') {
    const ext = video.name.match(/\.([a-z0-9]{2,5})$/i)?.[1];
    return ext ? `${ext.toUpperCase()} file` : 'Video file';
  }
  if (YOUTUBE_ID_PATTERN.test(video.url)) return 'YouTube URL';
  if (VIMEO_ID_PATTERN.test(video.url)) return 'Vimeo URL';
  return DIRECT_VIDEO_URL_PATTERN.test(video.url) ? 'Direct video URL' : 'Video URL';
}

const VIDEO_PREVIEW_MEDIA_CLASS = 'aspect-video max-h-56 w-full rounded bg-black';

/** Video preview sized like the image reference map: playable file, embedded YouTube/Vimeo player, or link card. */
const PresentVideoPreview: React.FC<{ video: PresentVideoUploadEntry }> = ({ video }) => {
  const dimmed = video.status === 'uploading' ? ' opacity-40' : '';
  if (video.sourceKind === 'upload') {
    const src = video.previewUrl || video.fileUrl;
    const poster = video.posterFrameBase64
      ? `data:${video.posterMimeType || 'image/jpeg'};base64,${video.posterFrameBase64}`
      : undefined;
    if (src) {
      return (
        <video
          src={src}
          poster={poster}
          controls
          playsInline
          preload="metadata"
          aria-label={`Preview of ${video.name}`}
          className={`${VIDEO_PREVIEW_MEDIA_CLASS} object-contain transition-opacity${dimmed}`}
        />
      );
    }
  } else {
    const youtubeId = video.url.match(YOUTUBE_ID_PATTERN)?.[1];
    const vimeoId = video.url.match(VIMEO_ID_PATTERN)?.[1];
    const embedSrc = youtubeId
      ? `https://www.youtube-nocookie.com/embed/${youtubeId}`
      : vimeoId
        ? `https://player.vimeo.com/video/${vimeoId}`
        : '';
    if (embedSrc) {
      return (
        <iframe
          src={embedSrc}
          title={`Preview of ${video.name}`}
          loading="lazy"
          // YouTube rejects embeds sent without a Referer (Error 153 "Video player configuration
          // error") and Vimeo privacy settings check it too, so pin the policy even when the host
          // page is served with `Referrer-Policy: no-referrer`.
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; encrypted-media; fullscreen; gyroscope; picture-in-picture"
          allowFullScreen
          className={`${VIDEO_PREVIEW_MEDIA_CLASS} block border-0`}
        />
      );
    }
    if (DIRECT_VIDEO_URL_PATTERN.test(video.url)) {
      return (
        <video
          src={video.url}
          controls
          playsInline
          preload="metadata"
          aria-label={`Preview of ${video.name}`}
          className={`${VIDEO_PREVIEW_MEDIA_CLASS} object-contain`}
        />
      );
    }
  }
  let host = '';
  try {
    host = video.url ? new URL(video.url).hostname.replace(/^www\./, '') : '';
  } catch {
    host = '';
  }
  return (
    <div
      className={`${VIDEO_PREVIEW_MEDIA_CLASS} grid place-items-center bg-black/40 transition-opacity${dimmed}`}
    >
      <span className="flex flex-col items-center gap-1.5 text-center">
        {video.sourceKind === 'url' ? (
          <Link2 size={18} className="text-violet-300" />
        ) : (
          <VideoIcon
            size={18}
            className={video.status === 'error' ? 'text-red-300' : 'text-rose-300'}
          />
        )}
        {host && <span className="text-[11px] text-slate-400">{host}</span>}
      </span>
    </div>
  );
};

/** Interactive .html simulator preview sized to match image maps and video previews. */
const PresentEmbedPreview: React.FC<{ embed: PresentEmbedUploadEntry }> = ({ embed }) => {
  const dimmed = embed.status === 'uploading' ? ' opacity-40' : '';
  const { containerRef, iframeRef, onIframeLoad, iframeStyle } = useScaledEmbedViewport(
    embed.previewHtml || embed.fileUrl,
  );
  if (embed.previewHtml) {
    return (
      <div
        ref={containerRef}
        data-engine-embed-viewport=""
        style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden' }}
        className={`${VIDEO_PREVIEW_MEDIA_CLASS} relative overflow-hidden bg-white transition-opacity${dimmed}`}
      >
        <iframe
          ref={iframeRef}
          onLoad={onIframeLoad}
          srcDoc={embed.previewHtml}
          title={`Preview of ${embed.name}`}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-forms"
          style={iframeStyle}
          className="block h-full w-full border-0 bg-white"
        />
      </div>
    );
  }
  if (embed.fileUrl) {
    return (
      <div
        ref={containerRef}
        data-engine-embed-viewport=""
        style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden' }}
        className={`${VIDEO_PREVIEW_MEDIA_CLASS} relative overflow-hidden bg-white transition-opacity${dimmed}`}
      >
        <iframe
          ref={iframeRef}
          onLoad={onIframeLoad}
          src={embed.fileUrl}
          title={`Preview of ${embed.name}`}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-forms"
          style={iframeStyle}
          className="block h-full w-full border-0 bg-white"
        />
      </div>
    );
  }
  return (
    <div
      className={`${VIDEO_PREVIEW_MEDIA_CLASS} grid place-items-center bg-black/40 transition-opacity${dimmed}`}
    >
      <span className="flex flex-col items-center gap-1.5 text-center">
        <Code2
          size={18}
          className={embed.status === 'error' ? 'text-red-300' : 'text-violet-300'}
        />
      </span>
    </div>
  );
};

const COUNT_INPUT_CLASS =
  'h-9 w-full rounded-lg border border-violet-400/45 bg-black/40 px-3 text-sm font-medium tabular-nums text-white [appearance:textfield] placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25 disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

const INLINE_SECTION_LABEL_CLASS =
  'text-[10.5px] font-semibold uppercase tracking-wider text-slate-400';

/** Same row chrome as the Approve & Generate and Cancel buttons under proposal cards. */
const INLINE_ACTION_ROW_CLASS =
  'group flex w-full items-center gap-3 rounded-2xl rounded-tl-md border border-white/40 bg-transparent px-3.5 py-2.5 text-left transition-colors hover:border-white/80 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';

type InlineInputTone = 'violet' | 'red';

const INLINE_INPUT_TONES: Record<
  InlineInputTone,
  { pill: string; subtitle: string; bullet: string; submitChevron: string }
> = {
  violet: {
    pill: 'border-violet-400/40 bg-transparent text-violet-300',
    subtitle: 'text-violet-300/90',
    bullet: 'bg-violet-400/80',
    submitChevron: 'group-hover:text-violet-300',
  },
  // Destructive confirmations stay red so they never read as a routine Mediator form.
  red: {
    pill: 'border-red-400/40 bg-transparent text-red-300',
    subtitle: 'text-red-300/90',
    bullet: 'bg-red-400/80',
    submitChevron: 'group-hover:text-red-300',
  },
};

interface InlineInputShellProps {
  kind: EngineInlineInputPrompt['kind'];
  tone?: InlineInputTone;
  pill: string;
  title: string;
  subtitle?: string;
  introduction: React.ReactNode;
  summary?: string[];
  disabled: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  /** Enter inside a field submits single-answer forms; list builders keep Enter inert. */
  submitOnEnter?: boolean;
  /** Muted line under Submit, like the hint under Approve & Generate. */
  submitHint: string;
  /** Muted line under Cancel, saying what closing the form leaves undone. */
  cancelHint: string;
  submitDataAttrs?: Record<string, string>;
  cancelDataAttrs?: Record<string, string>;
  /** Optional row above Submit that opens the report behind the form, for context. */
  openReport?: { onOpen: () => void; hint: string };
  children: React.ReactNode;
}

/**
 * Standard input anatomy for every Mediator input card: Pill, Title, Subtitle, Introduction,
 * Summary, and Input inside the bubble, then the action rows outside it, styled like Approve &
 * Generate: Open Report (only when a matching earlier-phase report exists, including Outline
 * custom forms, Practice/Quiz domain counts, and Present segment counts), Submit, then Cancel.
 */
const InlineInputShell: React.FC<InlineInputShellProps> = ({
  kind,
  tone = 'violet',
  pill,
  title,
  subtitle,
  introduction,
  summary,
  disabled,
  canSubmit,
  onSubmit,
  onCancel,
  submitOnEnter = true,
  submitHint,
  cancelHint,
  submitDataAttrs,
  cancelDataAttrs,
  openReport,
  children,
}) => {
  const toneClasses = INLINE_INPUT_TONES[tone];
  const cleanSubtitle = subtitle ? sanitizeBubbleTextNoEmDash(subtitle) : '';
  const summaryBullets = (summary ?? []).filter(Boolean);
  const submitEnabled = canSubmit && !disabled;
  return (
    <form
      noValidate
      data-engine-inline-input-form={kind}
      onSubmit={e => {
        e.preventDefault();
        if (submitOnEnter && submitEnabled) onSubmit();
      }}
    >
      <div
        data-engine-inline-input-bubble={kind}
        className="rounded-2xl rounded-tl-md border border-white/[0.14] bg-[#1e1e1e] p-4 text-left shadow-sm"
      >
        <div className="mb-2.5">
          <span
            data-engine-inline-input-badge
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold tracking-wide ${toneClasses.pill}`}
          >
            {pill}
          </span>
        </div>
        <p data-engine-inline-input-title className="text-sm font-semibold leading-snug text-white">
          {title}
        </p>
        {cleanSubtitle && (
          <p
            data-engine-inline-input-subtitle
            className={`mt-0.5 text-xs font-medium leading-snug ${toneClasses.subtitle}`}
          >
            {cleanSubtitle}
          </p>
        )}
        <p
          data-engine-inline-input-introduction
          className="mt-1.5 text-[13px] leading-relaxed text-slate-300"
        >
          {introduction}
        </p>
        {summaryBullets.length >= 2 && (
          <div
            data-engine-inline-input-summary
            className="mt-2.5 border-t border-white/[0.07] pt-2.5"
          >
            <p className={`mb-1.5 ${INLINE_SECTION_LABEL_CLASS}`}>Summary</p>
            <ul className="space-y-1 pl-1">
              {summaryBullets.map((bullet, bIdx) => (
                <li
                  key={`${bIdx}-${bullet}`}
                  className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300"
                >
                  <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${toneClasses.bullet}`} />
                  <span className="min-w-0 flex-1">{bullet}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div
          data-engine-inline-input-fields
          className="mt-2.5 border-t border-white/[0.07] pt-2.5"
        >
          <p className={`mb-2 ${INLINE_SECTION_LABEL_CLASS}`}>Input</p>
          <div className="space-y-3">{children}</div>
        </div>
      </div>

      {/* Mirrors the Approve & Generate / Cancel rows under proposal cards, in the Mediator violet. */}
      <div data-engine-inline-input-actions className="mt-2 space-y-1.5">
        {openReport && (
          // Read-only, so it stays available while Aura is thinking and after the form is used.
          <button
            type="button"
            data-engine-inline-input-open-report
            onClick={openReport.onOpen}
            className={INLINE_ACTION_ROW_CLASS}
          >
            <FileText size={16} className="flex-shrink-0 text-violet-400" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-100">Open Report</span>
              <span className="block text-[11px] text-slate-500">{openReport.hint}</span>
            </span>
            <ChevronRight
              size={15}
              className="flex-shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-300"
            />
          </button>
        )}
        <button
          type={submitOnEnter ? 'submit' : 'button'}
          data-engine-inline-input-submit
          {...submitDataAttrs}
          disabled={!submitEnabled}
          onClick={
            submitOnEnter
              ? undefined
              : () => {
                  if (submitEnabled) onSubmit();
                }
          }
          className={INLINE_ACTION_ROW_CLASS}
        >
          {tone === 'red' ? (
            <Trash2 size={16} className="flex-shrink-0 text-red-400" />
          ) : (
            <span className="grid h-4 w-4 flex-shrink-0 place-items-center rounded-full border border-violet-400/80 text-violet-400">
              <Check size={10} strokeWidth={2.75} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-100">Submit</span>
            <span className="block text-[11px] text-slate-500">{submitHint}</span>
          </span>
          <ChevronRight
            size={15}
            className={`flex-shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 ${toneClasses.submitChevron}`}
          />
        </button>
        <button
          type="button"
          data-engine-inline-input-cancel
          {...cancelDataAttrs}
          disabled={disabled}
          onClick={onCancel}
          className={INLINE_ACTION_ROW_CLASS}
        >
          <X size={16} className="flex-shrink-0 text-red-400" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-100">Cancel</span>
            <span className="block text-[11px] text-slate-500">{cancelHint}</span>
          </span>
          <ChevronRight
            size={15}
            className="flex-shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-red-300"
          />
        </button>
      </div>
    </form>
  );
};

/** Field label inside the Input section, with an optional muted hint below it. */
const InlineInputFieldLabel: React.FC<{ label: React.ReactNode; hint?: string }> = ({
  label,
  hint,
}) => (
  <div className="mb-1.5">
    <p className="text-xs font-medium text-slate-200">{label}</p>
    {hint && <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{hint}</p>}
  </div>
);

const InlineInputField: React.FC<{
  label: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, hint, children }) => (
  <div>
    <InlineInputFieldLabel label={label} hint={hint} />
    {children}
  </div>
);

/** Quick Select count presets; a preset is active only once the field holds its value. */
const InlineCountPresets: React.FC<{
  presets: { count: number; hint: string }[];
  rawValue: string;
  onPick: (count: number) => void;
  disabled: boolean;
  dataAttr: string;
}> = ({ presets, rawValue, onPick, disabled, dataAttr }) => (
  <div className="grid grid-cols-4 gap-1.5">
    {presets.map(({ count, hint }) => {
      const isActive = rawValue.trim() !== '' && Number(rawValue.trim()) === count;
      const presetAttrs: Record<string, string> = { [dataAttr]: String(count) };
      return (
        <button
          key={count}
          type="button"
          disabled={disabled}
          {...presetAttrs}
          onClick={() => onPick(count)}
          className={`group flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-all active:scale-[0.98] disabled:opacity-50 ${
            isActive
              ? 'border-violet-400/60 bg-violet-500/[0.14] text-violet-200 ring-1 ring-inset ring-violet-400/25'
              : 'border-white/[0.09] bg-black/30 text-slate-200 hover:border-violet-400/35 hover:bg-white/[0.05] hover:text-white'
          }`}
        >
          <span className="text-[13px] font-semibold leading-tight tabular-nums">{count}</span>
          <span
            className={`mt-0.5 text-[9.5px] font-medium leading-none ${
              isActive ? 'text-violet-300/90' : 'text-slate-500 group-hover:text-slate-400'
            }`}
          >
            {hint}
          </span>
        </button>
      );
    })}
  </div>
);

interface InlineInputChoiceOption {
  id: string;
  label: string;
  hint?: string;
  /** Letter keycap (A, B) for options, or an icon for upload routes. */
  marker: React.ReactNode;
  dataAttr: string;
}

/** Single-select route picker; Submit, outside the bubble, runs the selected route. */
const InlineInputChoiceList: React.FC<{
  label: string;
  options: InlineInputChoiceOption[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
}> = ({ label, options, value, onChange, disabled }) => {
  const groupName = useId();
  return (
    <div role="radiogroup" aria-label={label} className="space-y-1.5">
      {options.map(option => {
        const isActive = option.id === value;
        const optionAttrs: Record<string, string> = { [option.dataAttr]: 'true' };
        return (
          <label
            key={option.id}
            {...optionAttrs}
            className={`group flex w-full items-center gap-3 rounded-xl border bg-transparent px-3 py-2.5 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400/30 ${
              isActive ? 'border-violet-400/55' : 'border-white/[0.09] hover:border-white/20'
            } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <input
              type="radio"
              name={groupName}
              value={option.id}
              checked={isActive}
              disabled={disabled}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-[5px] border bg-transparent text-[11px] font-semibold transition-colors ${
                isActive ? 'border-violet-400/60 text-violet-200' : 'border-white/[0.18] text-slate-300'
              }`}
            >
              {option.marker}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={`block text-[13px] font-medium leading-snug ${
                  isActive ? 'text-white' : 'text-slate-300'
                }`}
              >
                {option.label}
              </span>
              {option.hint && (
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                  {option.hint}
                </span>
              )}
            </span>
            <span
              aria-hidden="true"
              className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors ${
                isActive ? 'border-violet-400 bg-violet-400 text-slate-950' : 'border-white/25 text-transparent'
              }`}
            >
              <Check size={10} strokeWidth={3} />
            </span>
          </label>
        );
      })}
    </div>
  );
};

const EngineInlineInputBubbleBody: React.FC<EngineInlineInputBubbleProps> = ({
  prompt,
  autoFocus = false,
  disabled = false,
  hasSavedFiles = false,
  onExtractSampleFile,
  onUploadPresentImage,
  onUploadPresentVideo,
  onUploadPresentEmbed,
  onUploadLessonVideo,
  onTranscribeLessonVideo,
  onSubmit,
  onTriggerAction,
  onCancel,
  onOpenReport,
}) => {
  const primaryInputRef = useRef<HTMLInputElement>(null);
  const primaryTextareaRef = useRef<HTMLTextAreaElement>(null);
  const sampleFileInputRef = useRef<HTMLInputElement>(null);
  const presentImageInputRef = useRef<HTMLInputElement>(null);
  const presentVideoInputRef = useRef<HTMLInputElement>(null);
  const presentEmbedInputRef = useRef<HTMLInputElement>(null);
  const lessonVideoInputRef = useRef<HTMLInputElement>(null);

  // 1. Chapter Total Question Count state (`Practice` | `Quiz` Phase 1)
  const [questionCountRaw, setQuestionCountRaw] = useState('');
  const [questionLanguage, setQuestionLanguage] = useState<string>(() =>
    prompt.kind === 'question_count'
      ? normalizeQuestionLanguage(prompt.defaultLanguage)
      : prompt.kind === 'domain_question_count'
        ? normalizeQuestionLanguage(
            prompt.questionLanguage ?? prompt.domainReport?.questionLanguage,
          )
        : prompt.kind === 'present_setup'
          ? normalizeQuestionLanguage(prompt.defaultLanguage)
          : prompt.kind === 'present_segment_count'
            ? normalizeQuestionLanguage(
                prompt.contentLanguage ?? prompt.segmentReport?.contentLanguage,
              )
            : prompt.kind === 'lesson_setup'
              ? normalizeQuestionLanguage(prompt.defaultLanguage)
              : prompt.kind === 'lesson_phase2_input'
                ? normalizeQuestionLanguage(
                    prompt.contentLanguage ?? prompt.lessonReport?.contentLanguage,
                  )
                : prompt.kind === 'resource_setup'
                  ? normalizeQuestionLanguage(
                      prompt.contentLanguage ?? prompt.defaultLanguage,
                    )
                  : prompt.kind === 'resource_base_knowledge_input'
                    ? normalizeQuestionLanguage(
                        prompt.contentLanguage ?? prompt.defaultLanguage,
                      )
                    : prompt.kind === 'resource_image_stepwise_input'
                      ? normalizeQuestionLanguage(prompt.contentLanguage)
                      : prompt.kind === 'resource_phase3_topic_input'
                        ? normalizeQuestionLanguage(
                            prompt.contentLanguage ?? prompt.phase3Report?.contentLanguage,
                          )
        : SAME_AS_CONTENT_LANGUAGE,
  );
  const [sampleEntries, setSampleEntries] = useState<SampleUploadEntry[]>(() => {
    const initial =
      prompt.kind === 'question_count'
        ? prompt.questionSamples ?? []
        : prompt.kind === 'domain_question_count'
          ? prompt.questionSamples ?? prompt.domainReport?.questionSamples ?? []
          : [];
    return initial.map((s, idx) => ({
      id: `seed-${idx}-${s.name}`,
      name: s.name,
      status: 'ready' as const,
      excerpt: s.excerpt,
    }));
  });
  const [pasteSampleOpen, setPasteSampleOpen] = useState(false);
  const [pastedSampleText, setPastedSampleText] = useState('');

  // Present Phase 2 multimedia states (Image(s) with Col × Row composite + Video(s) via file or URL)
  const [presentImageEntries, setPresentImageEntries] = useState<PresentImageUploadEntry[]>(() => {
    if (prompt.kind !== 'present_segment_count' && prompt.kind !== 'lesson_phase2_input') return [];
    const seeded =
      prompt.kind === 'lesson_phase2_input'
        ? prompt.uploadedImages ?? prompt.lessonReport?.uploadedImages ?? []
        : prompt.uploadedImages ?? prompt.segmentReport?.uploadedImages ?? [];
    return seeded.map((img, idx) => {
      const dims = presentGridDimensions(img.gridLayout);
      return {
        id: img.id || `seed-pimg-${idx}`,
        name: img.name,
        status: 'ready' as const,
        fileUrl: img.fileUrl,
        gridLayout: dims.layout,
        gridReference: dims.gridReference,
        compositeBase64: img.compositeBase64,
        compositeMimeType: img.compositeMimeType,
        previewUrl: img.previewUrl || img.fileUrl,
        compositePreviewUrl: img.compositePreviewUrl,
      };
    });
  });
  const [presentVideoEntries, setPresentVideoEntries] = useState<PresentVideoUploadEntry[]>(() => {
    if (prompt.kind !== 'present_segment_count') return [];
    const seeded = prompt.uploadedVideos ?? prompt.segmentReport?.uploadedVideos ?? [];
    return seeded.map((vid, idx) => ({
      id: vid.id || `seed-pvid-${idx}`,
      name: vid.name,
      sourceKind: vid.sourceKind,
      status: 'ready' as const,
      fileUrl: vid.fileUrl,
      url: vid.url,
      durationSeconds: vid.durationSeconds,
      posterFrameBase64: vid.posterFrameBase64,
      posterMimeType: vid.posterMimeType,
    }));
  });
  const [videoUrlInputOpen, setVideoUrlInputOpen] = useState(false);
  const [videoUrlDraft, setVideoUrlDraft] = useState('');
  const [videoUrlError, setVideoUrlError] = useState<string | null>(null);
  const [presentEmbedEntries, setPresentEmbedEntries] = useState<PresentEmbedUploadEntry[]>(() => {
    if (prompt.kind !== 'present_segment_count' && prompt.kind !== 'lesson_phase2_input') return [];
    const seeded =
      prompt.kind === 'lesson_phase2_input'
        ? prompt.uploadedEmbeds ?? prompt.lessonReport?.uploadedEmbeds ?? []
        : prompt.uploadedEmbeds ?? prompt.segmentReport?.uploadedEmbeds ?? [];
    return seeded.map((emb, idx) => ({
      id: emb.id || `seed-pemb-${idx}`,
      name: emb.name,
      status: 'ready' as const,
      fileUrl: emb.fileUrl,
      htmlExcerpt: emb.htmlExcerpt,
      previewHtml: emb.previewHtml,
    }));
  });
  const [lessonVideoEntries, setLessonVideoEntries] = useState<LessonVideoUploadEntry[]>(() => {
    if (prompt.kind !== 'lesson_setup' && prompt.kind !== 'lesson_phase2_input') return [];
    const seeded = prompt.uploadedVideos ?? [];
    return seeded.map((vid, idx) => {
      const fallbackQ =
        prompt.kind === 'lesson_phase2_input'
          ? prompt.lessonReport?.videoPlans?.[idx]?.recommendedQuestionCount ?? 3
          : 3;
      return {
        id: vid.id || `seed-lvid-${idx}`,
        name: vid.name,
        sourceKind: vid.sourceKind,
        status: 'ready' as const,
        fileUrl: vid.fileUrl,
        url: vid.url,
        durationSeconds: vid.durationSeconds,
        posterFrameBase64: vid.posterFrameBase64,
        posterMimeType: vid.posterMimeType,
        transcript: vid.transcript ?? '',
        questionCountRaw: String(vid.questionCount ?? fallbackQ),
      };
    });
  });
  const [expandedLessonTranscriptIds, setExpandedLessonTranscriptIds] = useState<Record<string, boolean>>({});
  const [lessonReadQuestionCountRaw, setLessonReadQuestionCountRaw] = useState(() =>
    prompt.kind === 'lesson_phase2_input' ? String(prompt.suggestedReadQuestionsPerImage ?? 2) : '2',
  );
  const [lessonPracticeCountRaw, setLessonPracticeCountRaw] = useState(() =>
    prompt.kind === 'lesson_phase2_input' ? String(prompt.suggestedPracticeCount ?? 5) : '5',
  );

  // 1b. Approved Domain Question Count state (`Practice` | `Quiz` Phase 2 — pre-filled with AI suggestion!)
  const [domainQuestionCountRaw, setDomainQuestionCountRaw] = useState(() =>
    prompt.kind === 'domain_question_count' || prompt.kind === 'present_segment_count'
      ? String(prompt.suggestedCount)
      : prompt.kind === 'resource_base_knowledge_input'
        ? String(prompt.suggestedMcqsPerSection ?? 3)
        : prompt.kind === 'resource_phase3_topic_input'
          ? String(
              prompt.suggestedQuestionsPerTopic ??
                prompt.phase3Report?.recommendedQuestionsPerTopic ??
                3,
            )
      : '',
  );

  const [imageStepwiseTopicDrafts, setImageStepwiseTopicDrafts] = useState<
    ResourceImageTopicDraft[]
  >(() => {
    if (prompt.kind !== 'resource_image_stepwise_input') return [];
    return prompt.topics.map(tp => {
      const seeded = prompt.seededImageTopics?.find(s => s.topicNumber === tp.topicNumber);
      return {
        topicNumber: tp.topicNumber,
        topicTitle: tp.topicTitle,
        problemFormat: seeded?.problemFormat === 'equation' ? 'equation' : 'text',
        problemContent: seeded?.problemContent ?? '',
        stepImages: (seeded?.stepImages ?? []).map((img, idx) => ({
          id: img.id || `seed-simg-${tp.topicNumber}-${idx}`,
          name: img.name,
          status: 'ready' as const,
          fileUrl: img.fileUrl,
          previewUrl: img.previewUrl || img.fileUrl,
          orientation: img.orientation === 'portrait' ? 'portrait' : 'landscape',
          pins: (img.pins ?? []).map((p, pIdx) => ({
            exp_index: p.exp_index || pIdx + 1,
            col: p.col,
            row: p.row,
            cols: p.cols,
            rows: p.rows,
          })),
          compositeBase64: img.compositeBase64,
          compositeMimeType: img.compositeMimeType,
        })),
      };
    });
  });
  const stepImageInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const [legacyTopicImageDrafts, setLegacyTopicImageDrafts] = useState<
    Record<number, LegacyTopicImageDraft>
  >(() => {
    if (prompt.kind !== 'resource_phase3_topic_input') return {};
    const map: Record<number, LegacyTopicImageDraft> = {};
    for (const img of prompt.uploadedLegacyImages ?? []) {
      map[img.topicNumber] = {
        topicNumber: img.topicNumber,
        topicTitle: img.topicTitle,
        name: img.name,
        status: 'ready',
        fileUrl: img.fileUrl,
        previewUrl: img.previewUrl || img.fileUrl,
      };
    }
    return map;
  });
  const legacyTopicImageInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [copiedLegacyTopicPromptNum, setCopiedLegacyTopicPromptNum] = useState<{
    topicNumber: number;
    state: 'copied' | 'failed';
  } | null>(null);
  useEffect(() => {
    if (!copiedLegacyTopicPromptNum) return;
    const timer = window.setTimeout(() => setCopiedLegacyTopicPromptNum(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedLegacyTopicPromptNum]);

  // 2. Phase 2 Custom Unit & Chapters state
  const [customUnitTitle, setCustomUnitTitle] = useState(
    prompt.kind === 'custom_phase2_structure' ? prompt.domainTitle : '',
  );
  const [customChapters, setCustomChapters] = useState<string[]>(() => {
    if (prompt.kind === 'custom_phase2_structure') {
      const seed = (prompt.defaultChapters ?? []).filter(Boolean);
      if (seed.length >= 2) return seed;
      if (seed.length === 1) return [seed[0], ''];
    }
    return ['', ''];
  });

  // 3. Phase 3 Custom Topics per Chapter state (2 to 5 per Chapter)
  const [customTopicsByChapter, setCustomTopicsByChapter] = useState<string[][]>(() => {
    if (prompt.kind === 'custom_phase3_topics') {
      return prompt.chapters.map(ch => {
        const seed = (ch.defaultTopics ?? []).filter(Boolean).slice(0, 5);
        if (seed.length >= 2) return seed;
        if (seed.length === 1) return [seed[0], ''];
        return ['', ''];
      });
    }
    return [['', '']];
  });

  // 4. Phase 5 Custom Segments per Topic state (1 to 3 per Topic)
  const [customSegmentsByTopic, setCustomSegmentsByTopic] = useState<string[][]>(() => {
    if (prompt.kind === 'custom_phase5_segments') {
      return prompt.topics.map(tp => {
        const seed = (tp.defaultSegments ?? []).filter(Boolean).slice(0, 3);
        return seed.length >= 1 ? seed : [''];
      });
    }
    return [['']];
  });

  // 5. Outline Phase 1 route pickers and the permanent-deletion acknowledgement
  const [choiceId, setChoiceId] = useState<string>(() =>
    prompt.kind === 'source_doc_permission'
      ? 'use_source'
      : prompt.kind === 'syllabus_upload'
        ? 'upload_file'
        : prompt.kind === 'textbook_upload'
          ? 'open_library_modal'
          : prompt.kind === 'resource_setup'
            ? normalizeResourceCartridge(
                prompt.selectedCartridge ??
                  prompt.defaultCartridge ??
                  prompt.recommendedCartridge,
              ) ?? ''
          : '',
  );
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [imageSuggestionCopyState, setImageSuggestionCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (imageSuggestionCopyState === 'idle') return;
    const timer = window.setTimeout(() => setImageSuggestionCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [imageSuggestionCopyState]);
  const [embedSuggestionCopyState, setEmbedSuggestionCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (embedSuggestionCopyState === 'idle') return;
    const timer = window.setTimeout(() => setEmbedSuggestionCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [embedSuggestionCopyState]);

  useEffect(() => {
    if (!autoFocus || prompt.status !== 'pending' || disabled) return;
    const raf = window.requestAnimationFrame(() => {
      if (prompt.kind === 'report_feedback') {
        primaryTextareaRef.current?.focus();
        return;
      }
      primaryInputRef.current?.focus();
      if (prompt.kind === 'domain_question_count' || prompt.kind === 'present_segment_count') {
        primaryInputRef.current?.select?.();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [autoFocus, prompt.status, prompt.kind, disabled]);

  if (prompt.status === 'dismissed') {
    return null;
  }

  if (prompt.status === 'submitted' || prompt.status === 'cancelled') {
    const isCancelled = prompt.status === 'cancelled';
    const cleanSummary = sanitizeBubbleTextNoEmDash(
      prompt.submittedSummary || (isCancelled ? 'Cancelled' : 'Response submitted'),
    ).replace(/\s*·\s*/g, ', ');
    return (
      <div
        data-engine-inline-input-submitted={isCancelled ? undefined : prompt.kind}
        data-engine-inline-input-cancelled={isCancelled ? prompt.kind : undefined}
        className={`flex w-full items-center gap-2.5 rounded-2xl rounded-tl-md border bg-transparent px-3.5 py-2.5 text-left ${
          isCancelled ? 'border-white/15' : 'border-white/25'
        }`}
      >
        {isCancelled ? (
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-white/30 text-slate-400">
            <X size={10} strokeWidth={2.5} />
          </span>
        ) : (
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/80 text-emerald-400">
            <Check size={10} strokeWidth={2.75} />
          </span>
        )}
        <span
          className={`min-w-0 flex-1 truncate text-xs font-medium ${
            isCancelled ? 'text-slate-400' : 'text-slate-200'
          }`}
        >
          {cleanSummary}
        </span>
      </div>
    );
  }

  const isReadingSamples = sampleEntries.some(s => s.status === 'reading');
  const isUploadingPresentMedia =
    presentImageEntries.some(img => img.status === 'uploading') ||
    presentVideoEntries.some(vid => vid.status === 'uploading') ||
    presentEmbedEntries.some(emb => emb.status === 'uploading');
  const isProcessingLessonVideos = lessonVideoEntries.some(
    vid => vid.status === 'uploading' || Boolean(vid.transcribing),
  );

  const cancel = (summaryLabel: string) => {
    if (!disabled) onCancel?.(summaryLabel);
  };

  const collectReadySamples = (): EngineAssessmentQuestionSample[] => {
    const uploaded = sampleEntries
      .filter(s => s.status === 'ready' && s.excerpt.trim().length > 0)
      .map(s => ({ name: s.name, excerpt: s.excerpt.trim() }));
    const cleanPasted = pastedSampleText.trim();
    if (cleanPasted) {
      uploaded.push({
        name: 'Pasted Sample Questions',
        excerpt: cleanPasted.slice(0, 6000),
      });
    }
    return uploaded;
  };

  const handleSampleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 3);
    const pendingItems: SampleUploadEntry[] = files.map((f, idx) => ({
      id: `sample-${Date.now()}-${idx}`,
      name: f.name,
      status: 'reading',
      excerpt: '',
    }));
    setSampleEntries(prev => [...prev.slice(0, 2), ...pendingItems].slice(0, 3));

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const entryId = pendingItems[i].id;
        try {
          const extracted = onExtractSampleFile
            ? await onExtractSampleFile(file)
            : { content: await file.text() };
          setSampleEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'ready',
                    excerpt: String(extracted.content ?? '').slice(0, 8000),
                  }
                : item,
            ),
          );
        } catch (err: any) {
          setSampleEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'error',
                    errorMessage: err?.message || 'Could not read file',
                  }
                : item,
            ),
          );
        }
      }
    } catch {
      setSampleEntries(prev =>
        prev.map(item =>
          item.status === 'reading'
            ? { ...item, status: 'error', errorMessage: 'Could not read sample file' }
            : item,
        ),
      );
    }
  };

  const renderQuestionSamplesSection = () => (
    <div data-engine-question-samples-section>
      <InlineInputFieldLabel label="Question Samples" hint="Optional, strict style guide" />

      <input
        ref={sampleFileInputRef}
        type="file"
        multiple
        accept={SAMPLE_ACCEPT}
        className="hidden"
        onChange={e => {
          void handleSampleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled || sampleEntries.length >= 3}
          data-engine-upload-question-sample
          onClick={() => sampleFileInputRef.current?.click()}
          className="flex h-8.5 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload size={13} className="shrink-0 text-violet-300" />
          <span className="truncate">Upload sample file</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          data-engine-paste-question-sample-toggle
          onClick={() => setPasteSampleOpen(open => !open)}
          className={`h-8.5 shrink-0 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            pasteSampleOpen || pastedSampleText.trim()
              ? 'border-violet-400/45 bg-violet-500/12 text-violet-200'
              : 'border-white/12 bg-black/30 text-slate-400 hover:border-white/25 hover:text-slate-200'
          }`}
        >
          Paste text
        </button>
      </div>

      {sampleEntries.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {sampleEntries.map(entry => (
            <div
              key={entry.id}
              data-engine-question-sample-chip={entry.name}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-xs"
            >
              {entry.status === 'reading' ? (
                <Loader2 size={13} className="shrink-0 animate-spin text-violet-300" />
              ) : (
                <FileText
                  size={13}
                  className={`shrink-0 ${entry.status === 'error' ? 'text-red-300' : 'text-violet-300'}`}
                />
              )}
              <span className="min-w-0 flex-1 truncate font-medium text-slate-200">
                {entry.name}
              </span>
              {entry.status === 'ready' && (
                <span className="shrink-0 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Ready
                </span>
              )}
              {entry.status === 'error' && (
                <span className="shrink-0 text-[10px] text-red-300">
                  {entry.errorMessage || 'Error'}
                </span>
              )}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${entry.name}`}
                onClick={() =>
                  setSampleEntries(prev => prev.filter(item => item.id !== entry.id))
                }
                className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-white"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {pasteSampleOpen && (
        <div className="mt-2">
          <textarea
            rows={3}
            disabled={disabled}
            data-engine-question-sample-textarea
            value={pastedSampleText}
            onChange={e => setPastedSampleText(e.target.value)}
            placeholder="Paste 1–3 sample questions here so Aura strictly follows their exact style and format…"
            className="w-full rounded-lg border border-white/15 bg-black/40 p-2.5 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </div>
      )}
    </div>
  );

  const handlePresentImagesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = Math.max(0, MAX_PRESENT_IMAGES - presentImageEntries.length);
    if (remainingSlots === 0) return;
    const files = Array.from(fileList).slice(0, remainingSlots);
    const defaultDims = presentGridDimensions('landscape');
    const batchTs = Date.now();
    const pendingEntries: PresentImageUploadEntry[] = files.map((file, idx) => ({
      id: `pimg-${batchTs}-${idx}`,
      name: file.name,
      file,
      status: 'uploading',
      fileUrl: '',
      gridLayout: defaultDims.layout,
      gridReference: defaultDims.gridReference,
      previewUrl:
        typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined,
    }));
    setPresentImageEntries(prev => [...prev, ...pendingEntries].slice(0, MAX_PRESENT_IMAGES));

    await Promise.all(
      files.map(async (file, idx) => {
        const entryId = pendingEntries[idx].id;
        // Like the video poster frame, the reference map is best-effort: only a failed upload
        // marks the image as an error, so a map that cannot be drawn never drops a saved image.
        const [uploadResult, compositeResult] = await Promise.allSettled([
          onUploadPresentImage
            ? onUploadPresentImage(file)
            : Promise.resolve(pendingEntries[idx].previewUrl || `https://local.aura/${encodeURIComponent(file.name)}`),
          renderPresentGridComposite(file, 'landscape'),
        ]);
        setPresentImageEntries(prev =>
          prev.map(item => {
            if (item.id !== entryId) return item;
            if (uploadResult.status === 'rejected') {
              return {
                ...item,
                status: 'error',
                errorMessage: uploadResult.reason?.message || 'Image upload failed',
              };
            }
            const uploaded = { ...item, status: 'ready' as const, fileUrl: uploadResult.value };
            if (compositeResult.status === 'rejected') {
              return {
                ...uploaded,
                mapError: 'Map unavailable, the original image is used',
              };
            }
            const composite = compositeResult.value;
            return {
              ...uploaded,
              gridLayout: composite.gridLayout,
              gridReference: composite.gridReference,
              compositeBase64: composite.compositeBase64,
              compositeMimeType: composite.mimeType,
              compositePreviewUrl: composite.compositeDataUrl,
              mapError: undefined,
            };
          }),
        );
      }),
    );
  };

  const handlePresentImageLayoutChange = async (
    entryId: string,
    nextLayoutRaw: PresentGridLayout,
  ) => {
    const nextLayout = normalizePresentGridLayout(nextLayoutRaw);
    const dims = presentGridDimensions(nextLayout);
    const target = presentImageEntries.find(item => item.id === entryId);
    if (!target || target.gridLayout === nextLayout) return;

    setPresentImageEntries(prev =>
      prev.map(item =>
        item.id === entryId
          ? {
              ...item,
              gridLayout: dims.layout,
              gridReference: dims.gridReference,
              status: item.file || item.previewUrl || item.fileUrl ? 'uploading' : item.status,
            }
          : item,
      ),
    );

    const imgSource = target.file ?? target.previewUrl ?? target.fileUrl;
    if (!imgSource) return;
    try {
      const composite = await renderPresentGridComposite(imgSource, dims.layout);
      setPresentImageEntries(prev =>
        prev.map(item =>
          item.id === entryId
            ? {
                ...item,
                status: item.fileUrl ? 'ready' : 'error',
                gridLayout: composite.gridLayout,
                gridReference: composite.gridReference,
                compositeBase64: composite.compositeBase64,
                compositeMimeType: composite.mimeType,
                compositePreviewUrl: composite.compositeDataUrl,
                mapError: undefined,
              }
            : item,
        ),
      );
    } catch {
      setPresentImageEntries(prev =>
        prev.map(item =>
          item.id === entryId
            ? {
                ...item,
                status: item.fileUrl ? 'ready' : 'error',
                mapError: 'Map unavailable, the original image is used',
              }
            : item,
        ),
      );
    }
  };

  const handlePresentVideosSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = Math.max(0, MAX_PRESENT_VIDEOS - presentVideoEntries.length);
    if (remainingSlots === 0) return;
    const files = Array.from(fileList).slice(0, remainingSlots);
    const batchTs = Date.now();
    const pendingEntries: PresentVideoUploadEntry[] = files.map((file, idx) => ({
      id: `pvid-${batchTs}-${idx}`,
      name: file.name,
      sourceKind: 'upload',
      status: 'uploading',
      fileUrl: '',
      url: '',
      previewUrl:
        typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined,
    }));
    setPresentVideoEntries(prev => [...prev, ...pendingEntries].slice(0, MAX_PRESENT_VIDEOS));

    await Promise.all(
      files.map(async (file, idx) => {
        const entryId = pendingEntries[idx].id;
        try {
          const [uploadedUrl, posterMeta] = await Promise.all([
            onUploadPresentVideo
              ? onUploadPresentVideo(file)
              : Promise.resolve(`https://local.aura/${encodeURIComponent(file.name)}`),
            extractVideoPosterFrame(file),
          ]);
          setPresentVideoEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'ready',
                    fileUrl: uploadedUrl,
                    ...(posterMeta.durationSeconds !== undefined
                      ? { durationSeconds: posterMeta.durationSeconds }
                      : {}),
                    ...(posterMeta.posterFrameBase64
                      ? {
                          posterFrameBase64: posterMeta.posterFrameBase64,
                          posterMimeType: posterMeta.posterMimeType,
                        }
                      : {}),
                  }
                : item,
            ),
          );
        } catch (err: any) {
          setPresentVideoEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'error',
                    errorMessage: err?.message || 'Video upload failed',
                  }
                : item,
            ),
          );
        }
      }),
    );
  };

  const commitVideoUrlDraft = (): EnginePresentUploadedVideo | null => {
    const trimmed = videoUrlDraft.trim();
    if (!trimmed) return null;
    if (!/^https?:\/\/\S+\.\S+/i.test(trimmed)) {
      setVideoUrlError('Enter a valid http(s) video URL (YouTube, Vimeo, or direct video link).');
      return null;
    }
    setVideoUrlError(null);
    const created: PresentVideoUploadEntry = {
      id: `pvid-url-${Date.now()}`,
      name: deriveVideoLabelFromUrl(trimmed),
      sourceKind: 'url',
      status: 'ready',
      fileUrl: '',
      url: trimmed,
    };
    setPresentVideoEntries(prev => [...prev, created].slice(0, MAX_PRESENT_VIDEOS));
    setVideoUrlDraft('');
    setVideoUrlInputOpen(false);
    return {
      id: created.id,
      name: created.name,
      sourceKind: 'url',
      fileUrl: '',
      url: created.url,
    };
  };

  const handlePresentEmbedsSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = Math.max(0, MAX_PRESENT_EMBEDS - presentEmbedEntries.length);
    if (remainingSlots === 0) return;
    const files = Array.from(fileList).slice(0, remainingSlots);
    const batchTs = Date.now();
    const isHtmlFile = (file: File) =>
      /\.html?$/i.test(file.name || '') || (file.type || '').trim().toLowerCase() === 'text/html';

    const pendingEntries: PresentEmbedUploadEntry[] = files.map((file, idx) =>
      isHtmlFile(file)
        ? {
            id: `pemb-${batchTs}-${idx}`,
            name: file.name,
            status: 'uploading',
            fileUrl: '',
          }
        : {
            id: `pemb-${batchTs}-${idx}`,
            name: file.name,
            status: 'error',
            fileUrl: '',
            errorMessage: 'Only self-contained .html simulator files are supported',
          },
    );
    setPresentEmbedEntries(prev => [...prev, ...pendingEntries].slice(0, MAX_PRESENT_EMBEDS));

    await Promise.all(
      files.map(async (file, idx) => {
        if (!isHtmlFile(file)) return;
        const entryId = pendingEntries[idx].id;
        const [uploadResult, textResult] = await Promise.allSettled([
          onUploadPresentEmbed
            ? onUploadPresentEmbed(file)
            : Promise.resolve(`https://local.aura/${encodeURIComponent(file.name)}`),
          file.text(),
        ]);
        setPresentEmbedEntries(prev =>
          prev.map(item => {
            if (item.id !== entryId) return item;
            const rawHtml = textResult.status === 'fulfilled' ? String(textResult.value ?? '') : '';
            const htmlExcerpt = rawHtml ? extractHtmlEmbedSummary(rawHtml) : undefined;
            if (uploadResult.status === 'rejected') {
              return {
                ...item,
                status: 'error',
                ...(rawHtml ? { previewHtml: rawHtml } : {}),
                ...(htmlExcerpt ? { htmlExcerpt } : {}),
                errorMessage: uploadResult.reason?.message || 'Embed upload failed',
              };
            }
            return {
              ...item,
              status: 'ready',
              fileUrl: uploadResult.value,
              ...(rawHtml ? { previewHtml: rawHtml } : {}),
              ...(htmlExcerpt ? { htmlExcerpt } : {}),
            };
          }),
        );
      }),
    );
  };

  const runLessonVideoTranscription = async (entryId: string, sourceUrl: string) => {
    if (!sourceUrl.trim()) return;
    if (!onTranscribeLessonVideo) {
      setExpandedLessonTranscriptIds(prev => ({ ...prev, [entryId]: true }));
      return;
    }
    setLessonVideoEntries(prev =>
      prev.map(item =>
        item.id === entryId
          ? { ...item, transcribing: true, transcriptError: undefined }
          : item,
      ),
    );
    try {
      const transcript = (await onTranscribeLessonVideo(sourceUrl.trim())).trim();
      if (!transcript) {
        throw new Error('No audio transcript returned; paste or edit transcript below.');
      }
      setLessonVideoEntries(prev =>
        prev.map(item =>
          item.id === entryId
            ? { ...item, transcribing: false, transcript, transcriptError: undefined }
            : item,
        ),
      );
    } catch (err: any) {
      setLessonVideoEntries(prev =>
        prev.map(item =>
          item.id === entryId
            ? {
                ...item,
                transcribing: false,
                transcriptError:
                  err?.message || 'Could not auto-transcribe; paste transcript below.',
              }
            : item,
        ),
      );
      setExpandedLessonTranscriptIds(prev => ({ ...prev, [entryId]: true }));
    }
  };

  const handleLessonVideosSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = Math.max(0, MAX_PRESENT_VIDEOS - lessonVideoEntries.length);
    if (remainingSlots === 0) return;
    const files = Array.from(fileList).slice(0, remainingSlots);
    const batchTs = Date.now();
    const pendingEntries: LessonVideoUploadEntry[] = files.map((file, idx) => ({
      id: `lvid-${batchTs}-${idx}`,
      name: file.name,
      sourceKind: 'upload',
      status: 'uploading',
      fileUrl: '',
      url: '',
      transcript: '',
      previewUrl:
        typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined,
    }));
    setLessonVideoEntries(prev => [...prev, ...pendingEntries].slice(0, MAX_PRESENT_VIDEOS));

    await Promise.all(
      files.map(async (file, idx) => {
        const entryId = pendingEntries[idx].id;
        try {
          const uploadFn = onUploadLessonVideo ?? onUploadPresentVideo;
          const [uploadedUrl, posterMeta] = await Promise.all([
            uploadFn
              ? uploadFn(file)
              : Promise.resolve(`https://local.aura/${encodeURIComponent(file.name)}`),
            extractVideoPosterFrame(file),
          ]);
          setLessonVideoEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'ready',
                    fileUrl: uploadedUrl,
                    ...(posterMeta.durationSeconds !== undefined
                      ? { durationSeconds: posterMeta.durationSeconds }
                      : {}),
                    ...(posterMeta.posterFrameBase64
                      ? {
                          posterFrameBase64: posterMeta.posterFrameBase64,
                          posterMimeType: posterMeta.posterMimeType,
                        }
                      : {}),
                  }
                : item,
            ),
          );
          await runLessonVideoTranscription(entryId, uploadedUrl);
        } catch (err: any) {
          setLessonVideoEntries(prev =>
            prev.map(item =>
              item.id === entryId
                ? {
                    ...item,
                    status: 'error',
                    errorMessage: err?.message || 'Video upload failed',
                  }
                : item,
            ),
          );
        }
      }),
    );
  };

  const commitLessonVideoUrlDraft = () => {
    const trimmed = videoUrlDraft.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/\S+\.\S+/i.test(trimmed)) {
      setVideoUrlError('Enter a valid http(s) video URL.');
      return;
    }
    setVideoUrlError(null);
    const entryId = `lvid-url-${Date.now()}`;
    const isStreamingPage = YOUTUBE_ID_PATTERN.test(trimmed) || VIMEO_ID_PATTERN.test(trimmed);
    const created: LessonVideoUploadEntry = {
      id: entryId,
      name: deriveVideoLabelFromUrl(trimmed),
      sourceKind: 'url',
      status: 'ready',
      fileUrl: '',
      url: trimmed,
      transcript: '',
    };
    setLessonVideoEntries(prev => [...prev, created].slice(0, MAX_PRESENT_VIDEOS));
    setVideoUrlDraft('');
    setVideoUrlInputOpen(false);
    if (isStreamingPage) {
      setExpandedLessonTranscriptIds(prev => ({ ...prev, [entryId]: true }));
    } else {
      void runLessonVideoTranscription(entryId, trimmed);
    }
  };

  // Variant 1: Practice & Quiz Phase 1 — Enter the total number of questions for the chapter
  if (prompt.kind === 'question_count') {
    const parsedNum = Number(questionCountRaw.trim());
    const isValidCount =
      questionCountRaw.trim().length > 0 &&
      Number.isInteger(parsedNum) &&
      parsedNum >= 1 &&
      parsedNum <= 200 &&
      !isReadingSamples;
    const presets =
      prompt.stage === 'Quiz'
        ? [
            { count: 8, hint: 'Brief' },
            { count: 10, hint: 'Standard' },
            { count: 12, hint: 'Balanced' },
            { count: 15, hint: 'Full' },
          ]
        : [
            { count: 10, hint: 'Focused' },
            { count: 12, hint: 'Standard' },
            { count: 15, hint: 'Balanced' },
            { count: 20, hint: 'Thorough' },
          ];

    const submitCount = () => {
      if (!isValidCount || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const readySamples = collectReadySamples();
      const sampleNamesNote =
        readySamples.length > 0
          ? ` · Question samples: ${readySamples.map(s => s.name).join(', ')}`
          : '';
      const promptText = `Set ${parsedNum} ${prompt.stage} questions in total for this chapter (Question language: ${normalizedLang}${sampleNamesNote})`;
      const summaryLabel = `${parsedNum} total ${prompt.stage} question${parsedNum === 1 ? '' : 's'}, ${normalizedLang}${readySamples.length > 0 ? `, ${readySamples.length} sample${readySamples.length === 1 ? '' : 's'}` : ''}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedNum,
        questionLanguage: normalizedLang,
        ...(readySamples.length > 0 ? { questionSamples: readySamples } : {}),
      });
    };

    return (
      <InlineInputShell
        kind="question_count"
        pill={`${prompt.stage} · Required Response`}
        title="Enter the number of questions"
        subtitle={prompt.chapterTitle}
        introduction={`Set the total ${prompt.stage} questions for this chapter and the language they must be written in.`}
        summary={[
          'Choose a total between 1 and 200 questions.',
          "Aura divides the total across the chapter's examinable domains.",
          'Sample questions are optional and act as a strict style guide.',
        ]}
        disabled={disabled}
        canSubmit={isValidCount}
        onSubmit={submitCount}
        onCancel={() => cancel(`${prompt.stage} question count cancelled`)}
        submitHint="Set the chapter question total"
        cancelHint="Close without setting a count"
        submitDataAttrs={{ 'data-engine-question-count-submit': 'true' }}
      >
        <InlineInputField label="Total Questions for Chapter">
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-question-count-input
            aria-label="Number of questions"
            placeholder={prompt.stage === 'Quiz' ? 'e.g. 10 total questions' : 'e.g. 15 total questions'}
            value={questionCountRaw}
            onChange={e => setQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Quick Select" hint="Presets">
          <InlineCountPresets
            presets={presets}
            rawValue={questionCountRaw}
            disabled={disabled}
            dataAttr="data-engine-question-count-preset"
            onPick={count => {
              setQuestionCountRaw(String(count));
              primaryInputRef.current?.focus();
            }}
          />
        </InlineInputField>

        {/* Question Language Picker (Default: Same as Content, then English, French, Spanish, + ISO languages) */}
        <InlineInputField label="Question Language" hint="Stems & options only">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>

        {/* Optional Question Samples Upload / Paste */}
        {renderQuestionSamplesSection()}
      </InlineInputShell>
    );
  }

  // Variant 1b: Practice & Quiz Phase 2 — Approved Domain Question Count (pre-filled with AI suggestion)
  if (prompt.kind === 'domain_question_count') {
    // T in "[count] / T": the chapter's planned total for this stage, the sum of every domain's share.
    const hasDomainList = Boolean(prompt.allDomains && prompt.allDomains.length > 0);
    const domainChapterTotal = hasDomainList
      ? prompt.allDomains!.reduce(
          (sum, d) => sum + Math.max(0, Math.round(Number(d.recommendedQuestionCount) || 0)),
          0,
        )
      : null;
    const normCurrentTitle = prompt.domainTitle.trim().toLowerCase();
    const otherDomains = hasDomainList
      ? prompt.allDomains!.filter(
          d => d.id !== prompt.domainId && d.title.trim().toLowerCase() !== normCurrentTitle,
        )
      : [];
    const lockedSet = new Set(
      (prompt.lockedDomainIds ?? []).filter(id => Boolean(id) && id !== prompt.domainId),
    );
    const lockedQuestionsUsed = otherDomains
      .filter(d => lockedSet.has(d.id))
      .reduce((sum, d) => sum + Math.max(0, Math.round(Number(d.recommendedQuestionCount) || 0)), 0);
    const unallocatedOtherCount = otherDomains.filter(d => !lockedSet.has(d.id)).length;
    const remainingChapterPool =
      domainChapterTotal !== null ? Math.max(0, domainChapterTotal - lockedQuestionsUsed) : null;
    const maxDomainQuestions =
      remainingChapterPool !== null
        ? remainingChapterPool >= 1
          ? remainingChapterPool
          : Math.max(1, domainChapterTotal ?? 100)
        : 100;

    const trimmedRaw = domainQuestionCountRaw.trim();
    const parsedDomainNum = Number(trimmedRaw);
    const isValidDomainCount =
      trimmedRaw.length > 0 &&
      Number.isInteger(parsedDomainNum) &&
      parsedDomainNum >= 1 &&
      parsedDomainNum <= maxDomainQuestions &&
      !isReadingSamples;

    const hasPriorLocks = lockedQuestionsUsed > 0 && (remainingChapterPool ?? 0) >= 1;
    const domainSummaryBullets: string[] =
      domainChapterTotal !== null
        ? [
            hasPriorLocks
              ? maxDomainQuestions === 1
                ? `Use the 1 remaining question (${lockedQuestionsUsed} of ${domainChapterTotal} already assigned).`
                : `Choose between 1 and ${maxDomainQuestions} remaining questions (${lockedQuestionsUsed} of ${domainChapterTotal} already assigned).`
              : maxDomainQuestions === 1
                ? `This domain uses the 1 planned question for the chapter.`
                : `Choose between 1 and ${maxDomainQuestions} questions for this domain.`,
            ...(unallocatedOtherCount >= 1
              ? [
                  hasPriorLocks
                    ? `Your count is subtracted from the ${maxDomainQuestions} remaining questions, and the rest is allocated ${
                        unallocatedOtherCount === 1
                          ? 'to the remaining domain'
                          : `across the other ${unallocatedOtherCount} domains`
                      }.`
                    : `Your count is subtracted from the ${domainChapterTotal} total questions, and the rest is allocated ${
                        unallocatedOtherCount === 1
                          ? 'to the other domain'
                          : `across the other ${unallocatedOtherCount} domains`
                      }.`,
                ]
              : hasPriorLocks
                ? [`This is the final unassigned domain for the chapter.`]
                : []),
            'The Bloom level mix scales to match your count.',
            'Sample questions are optional and act as a strict style guide.',
          ]
        : [
            'Choose at least 1 question for this domain.',
            'The Bloom level mix scales to match your count.',
            'Sample questions are optional and act as a strict style guide.',
          ];

    const isCountOutOfBounds =
      trimmedRaw.length > 0 &&
      (!Number.isInteger(parsedDomainNum) ||
        parsedDomainNum < 1 ||
        parsedDomainNum > maxDomainQuestions);
    const remainingAfterSelection =
      remainingChapterPool !== null &&
      trimmedRaw.length > 0 &&
      Number.isInteger(parsedDomainNum) &&
      parsedDomainNum >= 1 &&
      parsedDomainNum <= maxDomainQuestions
        ? Math.max(0, remainingChapterPool - parsedDomainNum)
        : null;

    const submitDomainCount = () => {
      if (!isValidDomainCount || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const readySamples = collectReadySamples();
      const sampleNamesNote =
        readySamples.length > 0
          ? ` · Question samples: ${readySamples.map(s => s.name).join(', ')}`
          : '';
      const promptText = `Generate ${parsedDomainNum} ${prompt.stage} questions for Examinable Domain "${prompt.domainTitle}" (Question language: ${normalizedLang}${sampleNamesNote})`;
      const summaryLabel = `Generating ${parsedDomainNum} ${prompt.stage} question${parsedDomainNum === 1 ? '' : 's'} for “${prompt.domainTitle}”, ${normalizedLang}${readySamples.length > 0 ? `, ${readySamples.length} sample${readySamples.length === 1 ? '' : 's'}` : ''}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedDomainNum,
        questionLanguage: normalizedLang,
        ...(readySamples.length > 0 ? { questionSamples: readySamples } : {}),
      });
    };

    return (
      <InlineInputShell
        kind="domain_question_count"
        pill={`${prompt.stage} · Phase 2 Input`}
        title="Phase 2: Question Count"
        subtitle={prompt.domainTitle}
        introduction={
          domainChapterTotal !== null ? (
            hasPriorLocks ? (
              <>
                Aura suggests{' '}
                <span className="font-semibold text-violet-300">{prompt.suggestedCount}</span> of
                the{' '}
                <span className="font-semibold text-slate-100">{maxDomainQuestions}</span>{' '}
                remaining {prompt.stage} question{maxDomainQuestions === 1 ? '' : 's'} (
                {domainChapterTotal} total for the chapter). Confirm this count or enter your own
                before generation starts.
              </>
            ) : (
              <>
                Aura suggests{' '}
                <span className="font-semibold text-violet-300">{prompt.suggestedCount}</span> of
                the <span className="font-semibold text-slate-100">{domainChapterTotal}</span>{' '}
                total {prompt.stage} question{domainChapterTotal === 1 ? '' : 's'} for this
                domain. Confirm this count or enter your own before generation starts.
              </>
            )
          ) : (
            <>
              Aura suggests{' '}
              <span className="font-semibold text-violet-300">{prompt.suggestedCount}</span>{' '}
              question{prompt.suggestedCount === 1 ? '' : 's'} for this domain. Confirm the count
              as it is or enter your own before generation starts.
            </>
          )
        }
        summary={domainSummaryBullets}
        disabled={disabled}
        canSubmit={isValidDomainCount}
        onSubmit={submitDomainCount}
        onCancel={() => cancel(`Question count for “${prompt.domainTitle}” cancelled`)}
        submitHint="Generate questions for this domain"
        cancelHint="Close without generating questions"
        submitDataAttrs={{ 'data-engine-domain-question-count-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 1 report for this domain' }
            : undefined
        }
      >
        <InlineInputField label="Questions for Domain">
          <div className="flex items-center gap-2.5">
            <input
              ref={primaryInputRef}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxDomainQuestions}
              step={1}
              autoFocus={autoFocus}
              disabled={disabled}
              data-engine-domain-question-count-input
              aria-label={`Number of questions for ${prompt.domainTitle}`}
              value={domainQuestionCountRaw}
              onChange={e => setDomainQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
              className={`${COUNT_INPUT_CLASS} min-w-0 flex-1`}
            />
            {domainChapterTotal !== null && (
              // "[count] / T Total Questions", where T is the chapter's planned total for this stage.
              <span
                data-engine-domain-question-count-total
                className="flex-shrink-0 whitespace-nowrap text-sm tabular-nums text-slate-400"
              >
                / <span className="font-semibold text-slate-100">{domainChapterTotal}</span> Total Questions
              </span>
            )}
          </div>
          {domainChapterTotal !== null && (
            <p
              data-engine-domain-question-count-allocation
              aria-live="polite"
              className={`mt-1.5 text-[11.5px] leading-snug tabular-nums ${
                isCountOutOfBounds ? 'text-red-400' : 'text-slate-400'
              }`}
            >
              {isCountOutOfBounds || remainingAfterSelection === null ? (
                hasPriorLocks ? (
                  `Choose between 1 and ${maxDomainQuestions} remaining question${
                    maxDomainQuestions === 1 ? '' : 's'
                  }.`
                ) : (
                  `Choose between 1 and ${maxDomainQuestions} question${
                    maxDomainQuestions === 1 ? '' : 's'
                  }.`
                )
              ) : unallocatedOtherCount >= 1 ? (
                <>
                  {hasPriorLocks ? `${lockedQuestionsUsed} already assigned and ` : ''}
                  <span className="font-medium text-violet-300">{parsedDomainNum}</span> for this
                  domain, leaving{' '}
                  <span className="font-medium text-slate-200">{remainingAfterSelection}</span> for
                  the{' '}
                  {unallocatedOtherCount === 1
                    ? 'other domain'
                    : `other ${unallocatedOtherCount} domains`}
                  .
                </>
              ) : remainingAfterSelection === 0 ? (
                hasPriorLocks ? (
                  `${lockedQuestionsUsed} already assigned and ${parsedDomainNum} for this domain, completing all ${domainChapterTotal} questions.`
                ) : (
                  `Uses all ${domainChapterTotal} planned chapter question${
                    domainChapterTotal === 1 ? '' : 's'
                  }.`
                )
              ) : (
                <>
                  {hasPriorLocks ? `${lockedQuestionsUsed} already assigned and ` : ''}
                  <span className="font-medium text-violet-300">{parsedDomainNum}</span> for this
                  domain ({remainingAfterSelection} of {domainChapterTotal} unassigned).
                </>
              )}
            </p>
          )}
        </InlineInputField>

        <InlineInputField label="Question Language" hint="Stems & options only">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>

        {renderQuestionSamplesSection()}
      </InlineInputShell>
    );
  }

  // Variant 1c: Present Phase 1 — Presentation Setup (Checkpoint Count per Segment + Language + Samples)
  if (prompt.kind === 'resource_setup') {
    const normalizedChoice = normalizeResourceCartridge(choiceId);
    const isValidCartridge = Boolean(normalizedChoice && isValidResourceCartridge(normalizedChoice));
    const recommendedId = normalizeResourceCartridge(
      prompt.recommendedCartridge ?? prompt.resourceReport?.cartridgeRecommendation?.recommendedCartridge,
    );
    const submitResourceSetup = () => {
      if (!normalizedChoice || disabled) return;
      const chosenCartridge = normalizedChoice;
      const cartridgeLabel = formatResourceCartridgeLabel(chosenCartridge);
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const promptText = `Build this chapter resource using the ${cartridgeLabel} (Language: ${normalizedLang})`;
      const summaryLabel = `${cartridgeLabel}, ${normalizedLang}`;
      onSubmit({
        promptText,
        summaryLabel,
        resourceCartridge: chosenCartridge,
        questionLanguage: normalizedLang,
      });
    };

    return (
      <InlineInputShell
        kind="resource_setup"
        pill="Resource · Required Response"
        title="Configure chapter resource setup"
        subtitle={prompt.resourceTitle || prompt.chapterTitle || 'Selected Chapter'}
        introduction="Choose which cartridge this chapter resource should be based on and select the content language for learner sections and questions."
        summary={[
          ...(recommendedId
            ? [`Pre-selects ${formatResourceCartridgeLabel(recommendedId)} from your approved Phase 1 report, or switch to another cartridge below.`]
            : ['Select the cartridge structure that best fits how this chapter should be taught.']),
          'Applies your chosen content language to learner sections and question stems while keeping explanations in English.',
        ]}
        disabled={disabled}
        canSubmit={isValidCartridge}
        onSubmit={submitResourceSetup}
        onCancel={() => cancel('Resource setup cancelled')}
        submitHint="Save this resource setup"
        cancelHint="Close without saving a setup"
        submitDataAttrs={{ 'data-engine-resource-setup-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 1 Resource Blueprint for this chapter' }
            : undefined
        }
      >
        <InlineInputField label="Resource Cartridge" hint="Select 1 cartridge">
          <InlineInputChoiceList
            label="Resource cartridge"
            value={normalizedChoice ?? ''}
            onChange={setChoiceId}
            disabled={disabled}
            options={RESOURCE_CARTRIDGE_SPECS.map(spec => ({
              id: spec.id,
              marker: spec.marker,
              label: spec.label,
              hint: spec.shortSummary,
              dataAttr: spec.dataAttr,
            }))}
          />
        </InlineInputField>

        <InlineInputField label="Content Language" hint="Sections & questions">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  if (prompt.kind === 'resource_base_knowledge_input') {
    const parsedNum = Number(domainQuestionCountRaw.trim());
    const isValidBaseMcqCount =
      domainQuestionCountRaw.trim().length > 0 &&
      Number.isInteger(parsedNum) &&
      parsedNum >= 1 &&
      parsedNum <= 5;
    const baseMcqPresets = [
      { count: 2, hint: 'Compact' },
      { count: 3, hint: 'Standard' },
      { count: 4, hint: 'Thorough' },
      { count: 5, hint: 'Extended' },
    ];
    const submitBaseKnowledge = () => {
      if (!isValidBaseMcqCount || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const promptText = `Generate Base Knowledge for "${prompt.chapterTitle}" with ${parsedNum} checkpoint${parsedNum === 1 ? '' : 's'} per section (Language: ${normalizedLang}).`;
      const summaryLabel = `${parsedNum} MCQ${parsedNum === 1 ? '' : 's'} per section, ${normalizedLang}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedNum,
        questionLanguage: normalizedLang,
      });
    };

    return (
      <InlineInputShell
        kind="resource_base_knowledge_input"
        pill="Resource · Required Response"
        title="Configure base knowledge generation"
        subtitle={prompt.resourceTitle || prompt.chapterTitle || 'Selected Chapter'}
        introduction="Confirm the section checkpoint count and content language before Aura generates the chapter base knowledge sections."
        summary={[
          'Generates Overview, Objectives, Introduction, Key Words, and Assessment self-check statements.',
          'Leaves Step-by-Step Understanding, Exercise, and Assignment empty until Cartridge selection.',
          'Applies your content language to learner text and question stems while keeping explanations in English.',
        ]}
        disabled={disabled}
        canSubmit={isValidBaseMcqCount}
        onSubmit={submitBaseKnowledge}
        onCancel={() => cancel('Base knowledge generation cancelled')}
        submitHint="Generate Base Knowledge sections for Review"
        cancelHint="Close without generating Base Knowledge"
        submitDataAttrs={{ 'data-engine-resource-base-knowledge-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 2 Base Knowledge Blueprint for this chapter' }
            : undefined
        }
      >
        <InlineInputField label="Checkpoints per Base Section" hint="Overview, Objectives, Intro & Key Words">
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={5}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-resource-base-mcq-input
            aria-label="Checkpoints per base section"
            placeholder="e.g. 2"
            value={domainQuestionCountRaw}
            onChange={e => setDomainQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Quick Select" hint="MCQs / section">
          <InlineCountPresets
            presets={baseMcqPresets}
            rawValue={domainQuestionCountRaw}
            disabled={disabled}
            dataAttr="data-engine-resource-base-mcq-preset"
            onPick={count => {
              setDomainQuestionCountRaw(String(count));
              primaryInputRef.current?.focus();
            }}
          />
        </InlineInputField>

        <InlineInputField label="Content Language" hint="Base sections & MCQs">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  if (prompt.kind === 'resource_image_stepwise_input') {
    const isUploadingStepImages = imageStepwiseTopicDrafts.some(tp =>
      tp.stepImages.some(img => img.status === 'uploading'),
    );
    const isImageStepwiseReady =
      imageStepwiseTopicDrafts.length > 0 &&
      !isUploadingStepImages &&
      imageStepwiseTopicDrafts.every(tp => {
        const hasProblem = tp.problemContent.trim().length > 0;
        const readyImgs = tp.stepImages.filter(
          img => img.status === 'ready' && img.fileUrl.trim().length > 0,
        );
        return hasProblem && readyImgs.length >= 1;
      });

    const refreshStepImageComposite = async (
      topicNumber: number,
      imageId: string,
      sourceUrl: string,
      pins: EngineResourceStepPin[],
      stepNumber: number,
    ) => {
      const rendered = await renderPinnedStepImageComposite(sourceUrl, pins, stepNumber);
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp =>
          tp.topicNumber === topicNumber
            ? {
                ...tp,
                stepImages: tp.stepImages.map(img =>
                  img.id === imageId
                    ? {
                        ...img,
                        orientation: rendered.orientation || img.orientation,
                        ...(rendered.compositeBase64
                          ? {
                              compositeBase64: rendered.compositeBase64,
                              compositeMimeType: rendered.compositeMimeType ?? 'image/jpeg',
                            }
                          : {}),
                      }
                    : img,
                ),
              }
            : tp,
        ),
      );
    };

    const handleTopicStepImagesSelected = async (
      topicNumber: number,
      fileList: FileList | null,
    ) => {
      if (!fileList || fileList.length === 0) return;
      const topicDraft = imageStepwiseTopicDrafts.find(t => t.topicNumber === topicNumber);
      const existingLen = topicDraft?.stepImages.length ?? 0;
      const files = Array.from(fileList).slice(0, Math.max(0, 8 - existingLen));
      if (files.length === 0) return;
      const batchTs = Date.now();
      const pendingEntries: ResourceStepImageDraft[] = files.map((file, idx) => ({
        id: `simg-${topicNumber}-${batchTs}-${idx}`,
        name: file.name,
        status: 'uploading',
        fileUrl: '',
        previewUrl:
          typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined,
        orientation: 'landscape',
        pins: [],
      }));
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp =>
          tp.topicNumber === topicNumber
            ? { ...tp, stepImages: [...tp.stepImages, ...pendingEntries].slice(0, 8) }
            : tp,
        ),
      );

      await Promise.all(
        files.map(async (file, idx) => {
          const entryId = pendingEntries[idx].id;
          const stepNumber = existingLen + idx + 1;
          const localPreview = pendingEntries[idx].previewUrl;
          try {
            const uploadedUrl = onUploadPresentImage
              ? await onUploadPresentImage(file)
              : localPreview || `https://local.aura/${encodeURIComponent(file.name)}`;
            const rendered = await renderPinnedStepImageComposite(
              localPreview || uploadedUrl,
              [],
              stepNumber,
            );
            setImageStepwiseTopicDrafts(prev =>
              prev.map(tp =>
                tp.topicNumber === topicNumber
                  ? {
                      ...tp,
                      stepImages: tp.stepImages.map(img =>
                        img.id === entryId
                          ? {
                              ...img,
                              status: 'ready',
                              fileUrl: uploadedUrl,
                              orientation: rendered.orientation || img.orientation,
                              ...(rendered.compositeBase64
                                ? {
                                    compositeBase64: rendered.compositeBase64,
                                    compositeMimeType:
                                      rendered.compositeMimeType ?? 'image/jpeg',
                                  }
                                : {}),
                            }
                          : img,
                      ),
                    }
                  : tp,
              ),
            );
          } catch (err: any) {
            setImageStepwiseTopicDrafts(prev =>
              prev.map(tp =>
                tp.topicNumber === topicNumber
                  ? {
                      ...tp,
                      stepImages: tp.stepImages.map(img =>
                        img.id === entryId
                          ? {
                              ...img,
                              status: 'error',
                              errorMessage: err?.message || 'Step image upload failed',
                            }
                          : img,
                      ),
                    }
                  : tp,
              ),
            );
          }
        }),
      );
    };

    const handlePlacePinOnStepImage = (
      topicNumber: number,
      imageId: string,
      stepIndex: number,
      e: React.MouseEvent<HTMLDivElement>,
    ) => {
      if (disabled) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const pctX = Math.max(1, Math.min(99, ((e.clientX - rect.left) / rect.width) * 100));
      const pctY = Math.max(1, Math.min(99, ((e.clientY - rect.top) / rect.height) * 100));

      let updatedSourceUrl = '';
      let updatedPins: EngineResourceStepPin[] = [];
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp => {
          if (tp.topicNumber !== topicNumber) return tp;
          return {
            ...tp,
            stepImages: tp.stepImages.map(img => {
              if (img.id !== imageId || img.pins.length >= 12) return img;
              const grid = resourcePinGrid(img.orientation === 'portrait');
              const col = Math.min(
                grid.cols,
                Math.max(1, Math.round(1 + ((pctX - 1) / 98) * (grid.cols - 1))),
              );
              const row = Math.min(
                grid.rows,
                Math.max(1, Math.round(1 + ((pctY - 1) / 98) * (grid.rows - 1))),
              );
              const nextPins: EngineResourceStepPin[] = [
                ...img.pins,
                {
                  exp_index: img.pins.length + 1,
                  col,
                  row,
                  cols: grid.cols,
                  rows: grid.rows,
                },
              ];
              updatedSourceUrl = img.previewUrl || img.fileUrl;
              updatedPins = nextPins;
              return { ...img, pins: nextPins };
            }),
          };
        }),
      );
      if (updatedSourceUrl) {
        void refreshStepImageComposite(
          topicNumber,
          imageId,
          updatedSourceUrl,
          updatedPins,
          stepIndex + 1,
        );
      }
    };

    const handleRemovePinFromStepImage = (
      topicNumber: number,
      imageId: string,
      stepIndex: number,
      pinArrayIdx: number,
    ) => {
      if (disabled) return;
      let updatedSourceUrl = '';
      let updatedPins: EngineResourceStepPin[] = [];
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp => {
          if (tp.topicNumber !== topicNumber) return tp;
          return {
            ...tp,
            stepImages: tp.stepImages.map(img => {
              if (img.id !== imageId) return img;
              const nextPins = img.pins
                .filter((_, idx) => idx !== pinArrayIdx)
                .map((p, idx) => ({ ...p, exp_index: idx + 1 }));
              updatedSourceUrl = img.previewUrl || img.fileUrl;
              updatedPins = nextPins;
              return { ...img, pins: nextPins };
            }),
          };
        }),
      );
      if (updatedSourceUrl) {
        void refreshStepImageComposite(
          topicNumber,
          imageId,
          updatedSourceUrl,
          updatedPins,
          stepIndex + 1,
        );
      }
    };

    const handleClearPinsOnStepImage = (
      topicNumber: number,
      imageId: string,
      stepIndex: number,
    ) => {
      if (disabled) return;
      let updatedSourceUrl = '';
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp => {
          if (tp.topicNumber !== topicNumber) return tp;
          return {
            ...tp,
            stepImages: tp.stepImages.map(img => {
              if (img.id !== imageId) return img;
              updatedSourceUrl = img.previewUrl || img.fileUrl;
              return { ...img, pins: [] };
            }),
          };
        }),
      );
      if (updatedSourceUrl) {
        void refreshStepImageComposite(topicNumber, imageId, updatedSourceUrl, [], stepIndex + 1);
      }
    };

    const handleMoveStepImage = (
      topicNumber: number,
      fromIdx: number,
      toIdx: number,
    ) => {
      if (disabled) return;
      setImageStepwiseTopicDrafts(prev =>
        prev.map(tp => {
          if (tp.topicNumber !== topicNumber) return tp;
          if (toIdx < 0 || toIdx >= tp.stepImages.length) return tp;
          const copy = [...tp.stepImages];
          const [moved] = copy.splice(fromIdx, 1);
          copy.splice(toIdx, 0, moved);
          return {
            ...tp,
            stepImages: copy.map(img => ({ ...img, compositeBase64: undefined })),
          };
        }),
      );
    };

    const submitImageStepwiseInputs = () => {
      if (!isImageStepwiseReady || disabled) return;
      const cleanedTopics: EngineResourceImageStepwiseTopicInput[] = imageStepwiseTopicDrafts.map(
        tp => ({
          topicNumber: tp.topicNumber,
          topicTitle: tp.topicTitle,
          problemFormat: tp.problemFormat,
          problemContent: tp.problemContent.trim(),
          stepImages: tp.stepImages
            .filter(img => img.status === 'ready' && img.fileUrl.trim().length > 0)
            .map(img => ({
              id: img.id,
              name: img.name,
              fileUrl: img.fileUrl,
              previewUrl: img.previewUrl,
              orientation: img.orientation,
              pins: img.pins.map((p, idx) => ({ ...p, exp_index: idx + 1 })),
              ...(img.compositeBase64
                ? {
                    compositeBase64: img.compositeBase64,
                    compositeMimeType: img.compositeMimeType ?? 'image/jpeg',
                  }
                : {}),
            })),
        }),
      );
      const totalImages = cleanedTopics.reduce((sum, tp) => sum + tp.stepImages.length, 0);
      const totalPins = cleanedTopics.reduce(
        (sum, tp) => sum + tp.stepImages.reduce((s, img) => s + img.pins.length, 0),
        0,
      );
      const promptText = `Submitted Image Stepwise problems and ${totalImages} step image${totalImages === 1 ? '' : 's'} across ${cleanedTopics.length} topic${cleanedTopics.length === 1 ? '' : 's'} for "${prompt.chapterTitle || 'Selected Chapter'}".`;
      const summaryLabel = `${cleanedTopics.length} topic${cleanedTopics.length === 1 ? '' : 's'}, ${totalImages} step image${totalImages === 1 ? '' : 's'}${totalPins > 0 ? `, ${totalPins} pin${totalPins === 1 ? '' : 's'}` : ''}`;
      onSubmit({
        promptText,
        summaryLabel,
        questionLanguage: normalizeQuestionLanguage(questionLanguage),
        imageStepwiseTopics: cleanedTopics,
      });
    };

    return (
      <InlineInputShell
        kind="resource_image_stepwise_input"
        pill="Resource · Required Response"
        title="Provide topic problems and step images"
        subtitle={prompt.chapterTitle || 'Selected Chapter'}
        introduction="Enter the starting problem and upload ordered step images with optional numbered pins for each chapter topic before Aura builds your Image Stepwise blueprint."
        summary={[
          'Locks your exact starting problem into each topic worked example.',
          'Uploads ordered step images for each topic and stamps numbered pins for AI visual analysis.',
          'Click anywhere on a step image to place numbered pins 1, 2, 3, or click a pin to remove it.',
        ]}
        disabled={disabled}
        canSubmit={isImageStepwiseReady}
        onSubmit={submitImageStepwiseInputs}
        onCancel={() => cancel('Image Stepwise setup cancelled')}
        submitHint="Analyze uploaded step images for Phase 3 Blueprint"
        cancelHint="Close without submitting step images"
        submitDataAttrs={{ 'data-engine-resource-image-stepwise-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 1 Resource Blueprint for this chapter' }
            : undefined
        }
      >
        <div className="space-y-4">
          {imageStepwiseTopicDrafts.map(tpDraft => (
            <div
              key={tpDraft.topicNumber}
              data-engine-image-stepwise-topic={tpDraft.topicNumber}
              className="space-y-3 rounded-xl border border-white/12 bg-black/25 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 flex-1 text-xs font-semibold text-slate-100">
                  Topic {tpDraft.topicNumber}: {tpDraft.topicTitle}
                </p>
                <div
                  role="group"
                  aria-label={`Problem format for Topic ${tpDraft.topicNumber}`}
                  className="inline-flex rounded-lg border border-white/15 bg-black/40 p-0.5"
                >
                  {(['text', 'equation'] as const).map(fmt => {
                    const active = tpDraft.problemFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        disabled={disabled}
                        data-engine-problem-format-toggle={`${tpDraft.topicNumber}:${fmt}`}
                        onClick={() =>
                          setImageStepwiseTopicDrafts(prev =>
                            prev.map(item =>
                              item.topicNumber === tpDraft.topicNumber
                                ? { ...item, problemFormat: fmt }
                                : item,
                            ),
                          )
                        }
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-violet-500/25 text-violet-100 ring-1 ring-inset ring-violet-400/50'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {fmt === 'equation' ? 'Equation' : 'Text'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <InlineInputFieldLabel
                  label="Starting Problem"
                  hint={tpDraft.problemFormat === 'equation' ? 'Required equation' : 'Required prompt'}
                />
                <input
                  type="text"
                  disabled={disabled}
                  data-engine-image-stepwise-problem={tpDraft.topicNumber}
                  aria-label={`Starting problem for Topic ${tpDraft.topicNumber}: ${tpDraft.topicTitle}`}
                  placeholder={
                    tpDraft.problemFormat === 'equation'
                      ? 'e.g. 47 + 25'
                      : 'Enter the exact starting problem for this topic...'
                  }
                  value={tpDraft.problemContent}
                  onChange={e =>
                    setImageStepwiseTopicDrafts(prev =>
                      prev.map(item =>
                        item.topicNumber === tpDraft.topicNumber
                          ? { ...item, problemContent: e.target.value }
                          : item,
                      ),
                    )
                  }
                  className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-3 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
              </div>

              <div>
                <InlineInputFieldLabel
                  label={`Step Images (${tpDraft.stepImages.length})`}
                  hint="At least 1 required, click image to place pins"
                />
                {tpDraft.stepImages.length > 0 && (
                  <div className="space-y-2.5">
                    {tpDraft.stepImages.map((stepImg, sIdx) => {
                      const grid = resourcePinGrid(stepImg.orientation === 'portrait');
                      const imgSrc = stepImg.previewUrl || stepImg.fileUrl;
                      return (
                        <div
                          key={stepImg.id}
                          data-engine-image-stepwise-card={stepImg.name}
                          className="overflow-hidden rounded-xl border border-white/15 bg-slate-950/80"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="shrink-0 rounded border border-violet-400/45 bg-transparent px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                                Step {sIdx + 1}
                              </span>
                              <span className="truncate text-[11px] text-slate-300">
                                {stepImg.name}
                              </span>
                              {stepImg.pins.length > 0 && (
                                <span className="shrink-0 text-[10.5px] font-medium text-violet-300">
                                  ({stepImg.pins.length} pin{stepImg.pins.length === 1 ? '' : 's'})
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {stepImg.pins.length > 0 && (
                                <button
                                  type="button"
                                  disabled={disabled}
                                  data-engine-clear-step-pins={stepImg.id}
                                  onClick={() =>
                                    handleClearPinsOnStepImage(tpDraft.topicNumber, stepImg.id, sIdx)
                                  }
                                  className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white"
                                >
                                  Clear pins
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={disabled || sIdx === 0}
                                aria-label={`Move Step ${sIdx + 1} up`}
                                onClick={() =>
                                  handleMoveStepImage(tpDraft.topicNumber, sIdx, sIdx - 1)
                                }
                                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={disabled || sIdx === tpDraft.stepImages.length - 1}
                                aria-label={`Move Step ${sIdx + 1} down`}
                                onClick={() =>
                                  handleMoveStepImage(tpDraft.topicNumber, sIdx, sIdx + 1)
                                }
                                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                              >
                                <ArrowDown size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={disabled}
                                aria-label={`Delete ${stepImg.name}`}
                                title="Delete step image"
                                data-engine-step-image-delete={stepImg.id}
                                onClick={() =>
                                  setImageStepwiseTopicDrafts(prev =>
                                    prev.map(tp =>
                                      tp.topicNumber === tpDraft.topicNumber
                                        ? {
                                            ...tp,
                                            stepImages: tp.stepImages.filter(
                                              img => img.id !== stepImg.id,
                                            ),
                                          }
                                        : tp,
                                    ),
                                  )
                                }
                                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          {imgSrc ? (
                            <div
                              data-engine-step-image-pin-canvas={stepImg.id}
                              onClick={e =>
                                handlePlacePinOnStepImage(tpDraft.topicNumber, stepImg.id, sIdx, e)
                              }
                              title="Click anywhere on this step image to place the next numbered pin"
                              className={`relative w-full select-none bg-white ${
                                disabled ? 'cursor-default' : 'cursor-crosshair'
                              }`}
                            >
                              <img
                                src={imgSrc}
                                alt={`Step ${sIdx + 1} (${stepImg.name})`}
                                onLoad={e => {
                                  const natW = e.currentTarget.naturalWidth || 800;
                                  const natH = e.currentTarget.naturalHeight || 600;
                                  const detected: 'landscape' | 'portrait' =
                                    natH > natW ? 'portrait' : 'landscape';
                                  if (detected !== stepImg.orientation) {
                                    setImageStepwiseTopicDrafts(prev =>
                                      prev.map(tp =>
                                        tp.topicNumber === tpDraft.topicNumber
                                          ? {
                                              ...tp,
                                              stepImages: tp.stepImages.map(img =>
                                                img.id === stepImg.id
                                                  ? { ...img, orientation: detected }
                                                  : img,
                                              ),
                                            }
                                          : tp,
                                      ),
                                    );
                                  }
                                }}
                                className={`block max-h-60 w-full object-contain ${
                                  stepImg.status === 'uploading' ? 'opacity-45' : ''
                                }`}
                              />
                              {stepImg.pins.map((pin, pIdx) => (
                                <button
                                  key={`${stepImg.id}-pin-${pIdx}`}
                                  type="button"
                                  disabled={disabled}
                                  data-engine-step-image-pin={pin.exp_index || pIdx + 1}
                                  title={`Pin ${pin.exp_index || pIdx + 1} (click to remove)`}
                                  aria-label={`Remove pin ${pin.exp_index || pIdx + 1}`}
                                  onClick={e => {
                                    e.stopPropagation();
                                    handleRemovePinFromStepImage(
                                      tpDraft.topicNumber,
                                      stepImg.id,
                                      sIdx,
                                      pIdx,
                                    );
                                  }}
                                  style={{
                                    left: `${resourcePinPosPercent(pin.col, pin.cols || grid.cols)}%`,
                                    top: `${resourcePinPosPercent(pin.row, pin.rows || grid.rows)}%`,
                                  }}
                                  className="absolute -translate-x-1/2 -translate-y-1/2 grid h-6 w-6 place-items-center rounded-full bg-violet-600 text-[11px] font-bold text-white shadow-md ring-2 ring-white transition-transform hover:scale-110"
                                >
                                  {pin.exp_index || pIdx + 1}
                                </button>
                              ))}
                              {stepImg.status === 'uploading' && (
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                                  <Loader2 size={18} className="animate-spin text-violet-300" />
                                </div>
                              )}
                            </div>
                          ) : null}

                          {stepImg.status === 'error' && (
                            <p className="px-2.5 py-1.5 text-[11px] text-red-300">
                              {stepImg.errorMessage || 'Upload failed'}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <input
                  ref={el => {
                    stepImageInputRefs.current[tpDraft.topicNumber] = el;
                  }}
                  type="file"
                  multiple
                  accept={PRESENT_IMAGE_ACCEPT}
                  className="hidden"
                  onChange={e => {
                    void handleTopicStepImagesSelected(tpDraft.topicNumber, e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className={tpDraft.stepImages.length > 0 ? 'mt-2 flex items-center gap-1.5' : 'flex items-center gap-1.5'}>
                  <button
                    type="button"
                    disabled={disabled || tpDraft.stepImages.length >= 8}
                    data-engine-upload-stepwise-image={tpDraft.topicNumber}
                    onClick={() => stepImageInputRefs.current[tpDraft.topicNumber]?.click()}
                    className="flex h-8.5 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload size={13} className="shrink-0 text-violet-300" />
                    <span className="truncate">
                      {tpDraft.stepImages.length > 0 ? 'Add next step image' : 'Upload step image(s)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </InlineInputShell>
    );
  }

  if (prompt.kind === 'resource_phase3_topic_input') {
    const parsedNum = Number(domainQuestionCountRaw.trim());
    const isValidTopicMcqCount =
      domainQuestionCountRaw.trim().length > 0 &&
      Number.isInteger(parsedNum) &&
      parsedNum >= 1 &&
      parsedNum <= 5;
    const isUploadingLegacyImages = Object.values(legacyTopicImageDrafts).some(
      img => img.status === 'uploading',
    );
    const topicMcqPresets = [
      { count: 2, hint: 'Compact' },
      { count: 3, hint: 'Standard' },
      { count: 4, hint: 'Thorough' },
      { count: 5, hint: 'Extended' },
    ];
    const cartridgeLabel = formatResourceCartridgeLabel(prompt.selectedCartridge);

    const handleLegacyTopicImageSelected = async (
      topicNumber: number,
      topicTitle: string,
      fileList: FileList | null,
    ) => {
      const file = fileList?.[0];
      if (!file) return;
      const localPreview =
        typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined;
      setLegacyTopicImageDrafts(prev => ({
        ...prev,
        [topicNumber]: {
          topicNumber,
          topicTitle,
          name: file.name,
          status: 'uploading',
          fileUrl: '',
          previewUrl: localPreview,
        },
      }));
      try {
        const uploadedUrl = onUploadPresentImage
          ? await onUploadPresentImage(file)
          : localPreview || `https://local.aura/${encodeURIComponent(file.name)}`;
        setLegacyTopicImageDrafts(prev => ({
          ...prev,
          [topicNumber]: {
            topicNumber,
            topicTitle,
            name: file.name,
            status: 'ready',
            fileUrl: uploadedUrl,
            previewUrl: localPreview || uploadedUrl,
          },
        }));
      } catch (err: any) {
        setLegacyTopicImageDrafts(prev => ({
          ...prev,
          [topicNumber]: {
            topicNumber,
            topicTitle,
            name: file.name,
            status: 'error',
            fileUrl: '',
            previewUrl: localPreview,
            errorMessage: err?.message || 'Image upload failed',
          },
        }));
      }
    };

    const submitPhase3TopicSetup = () => {
      if (!isValidTopicMcqCount || isUploadingLegacyImages || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const readyLegacyImages: EngineResourceLegacyTopicImage[] =
        prompt.selectedCartridge === 'legacy'
          ? Object.values(legacyTopicImageDrafts)
              .filter(img => img.status === 'ready' && img.fileUrl.trim().length > 0)
              .sort((a, b) => a.topicNumber - b.topicNumber)
              .map(img => ({
                topicNumber: img.topicNumber,
                topicTitle: img.topicTitle,
                name: img.name,
                fileUrl: img.fileUrl,
                previewUrl: img.previewUrl,
              }))
          : [];
      const promptText = `Generate Step-by-Step Understanding for "${prompt.chapterTitle || 'Selected Chapter'}" with ${parsedNum} question${parsedNum === 1 ? '' : 's'} per topic${readyLegacyImages.length > 0 ? ` (${readyLegacyImages.length} topic image${readyLegacyImages.length === 1 ? '' : 's'} uploaded)` : ''}.`;
      const summaryLabel = `${parsedNum} MCQ${parsedNum === 1 ? '' : 's'} per topic${readyLegacyImages.length > 0 ? `, ${readyLegacyImages.length} topic image${readyLegacyImages.length === 1 ? '' : 's'}` : ''}, ${cartridgeLabel}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedNum,
        questionLanguage: normalizedLang,
        ...(readyLegacyImages.length > 0 ? { legacyTopicImages: readyLegacyImages } : {}),
      });
    };

    return (
      <InlineInputShell
        kind="resource_phase3_topic_input"
        pill="Resource · Required Response"
        title="Configure topic step-by-step generation"
        subtitle={prompt.chapterTitle || 'Selected Chapter'}
        introduction={
          prompt.selectedCartridge === 'legacy'
            ? 'Confirm the checkpoint question count per topic and optionally upload an illustration for any topic before Aura generates Step-by-Step Understanding.'
            : 'Confirm the checkpoint question count per topic before Aura generates each topic in Step-by-Step Understanding.'
        }
        summary={[
          `Generates ${prompt.phase3Report.topicPlans.length} topic${prompt.phase3Report.topicPlans.length === 1 ? '' : 's'} one by one using the ${cartridgeLabel}.`,
          'Sends only the active topic content and selected cartridge prompt on each step for fast, focused generation.',
          prompt.selectedCartridge === 'legacy'
            ? 'Reconciles any optional uploaded topic illustration directly into that topic study guide card.'
            : 'Preserves your saved Base Knowledge sections and leaves Exercise and Assignment untouched for Phase 4.',
        ]}
        disabled={disabled}
        canSubmit={isValidTopicMcqCount && !isUploadingLegacyImages}
        onSubmit={submitPhase3TopicSetup}
        onCancel={() => cancel('Step-by-step topic generation cancelled')}
        submitHint="Generate Step-by-Step Understanding topic by topic"
        cancelHint="Close without generating topics"
        submitDataAttrs={{ 'data-engine-resource-phase3-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 3 Blueprint for this chapter' }
            : undefined
        }
      >
        <InlineInputField label="Checkpoints per Topic" hint="Topic MCQs (1 to 5)">
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={5}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-resource-phase3-mcq-input
            aria-label="Checkpoints per topic"
            placeholder="e.g. 3"
            value={domainQuestionCountRaw}
            onChange={e => setDomainQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Quick Select" hint="MCQs / topic">
          <InlineCountPresets
            presets={topicMcqPresets}
            rawValue={domainQuestionCountRaw}
            disabled={disabled}
            dataAttr="data-engine-resource-phase3-mcq-preset"
            onPick={count => {
              setDomainQuestionCountRaw(String(count));
              primaryInputRef.current?.focus();
            }}
          />
        </InlineInputField>

        {prompt.selectedCartridge === 'legacy' && (
          <div data-engine-legacy-topic-images-section="true" className="space-y-2.5">
            <InlineInputFieldLabel
              label="Topic Illustrations"
              hint="Optional, 1 per topic"
            />
            {prompt.phase3Report.topicPlans.map(tpPlan => {
              const draftImg = legacyTopicImageDrafts[tpPlan.topicNumber];
              const rec = tpPlan.imageRecommendation;
              const copyStatus =
                copiedLegacyTopicPromptNum?.topicNumber === tpPlan.topicNumber
                  ? copiedLegacyTopicPromptNum.state
                  : 'idle';
              return (
                <div
                  key={tpPlan.topicNumber}
                  data-engine-legacy-topic-slot={tpPlan.topicNumber}
                  className="space-y-2 rounded-xl border border-white/12 bg-black/25 p-2.5"
                >
                  <p className="text-xs font-medium text-slate-200">
                    Topic {tpPlan.topicNumber}: {tpPlan.topicTitle}
                  </p>
                  {draftImg && (
                    <div className="overflow-hidden rounded-lg border border-white/15 bg-slate-950/80">
                      {(draftImg.previewUrl || draftImg.fileUrl) && (
                        <img
                          src={draftImg.previewUrl || draftImg.fileUrl}
                          alt={draftImg.name}
                          className={`block max-h-44 w-full object-contain bg-white ${
                            draftImg.status === 'uploading' ? 'opacity-45' : ''
                          }`}
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="truncate text-[11px] text-slate-300">{draftImg.name}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {draftImg.status === 'ready' && (
                            <span className="rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Ready
                            </span>
                          )}
                          {draftImg.status === 'error' && (
                            <span className="text-[10px] text-red-300">
                              {draftImg.errorMessage || 'Upload failed'}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={disabled}
                            aria-label={`Remove image for Topic ${tpPlan.topicNumber}`}
                            data-engine-legacy-topic-image-delete={tpPlan.topicNumber}
                            onClick={() =>
                              setLegacyTopicImageDrafts(prev => {
                                const next = { ...prev };
                                delete next[tpPlan.topicNumber];
                                return next;
                              })
                            }
                            className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  <input
                    ref={el => {
                      legacyTopicImageInputRefs.current[tpPlan.topicNumber] = el;
                    }}
                    type="file"
                    accept={PRESENT_IMAGE_ACCEPT}
                    className="hidden"
                    onChange={e => {
                      void handleLegacyTopicImageSelected(
                        tpPlan.topicNumber,
                        tpPlan.topicTitle,
                        e.target.files,
                      );
                      e.target.value = '';
                    }}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={disabled}
                      data-engine-upload-legacy-topic-image={tpPlan.topicNumber}
                      onClick={() => legacyTopicImageInputRefs.current[tpPlan.topicNumber]?.click()}
                      className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Upload size={12} className="shrink-0 text-violet-300" />
                      <span className="truncate">
                        {draftImg ? 'Replace image' : 'Upload image'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!rec?.imagePrompt}
                      data-engine-copy-legacy-topic-suggestion={tpPlan.topicNumber}
                      title={
                        rec?.imagePrompt
                          ? `Copy image prompt suggestion for Topic ${tpPlan.topicNumber}`
                          : 'No image prompt suggestion available'
                      }
                      onClick={async () => {
                        if (!rec?.imagePrompt) return;
                        const formatted = [
                          `Topic ${tpPlan.topicNumber}: ${tpPlan.topicTitle}`,
                          `Title: ${rec.title}`,
                          `Orientation: ${rec.orientation}`,
                          `Prompt: ${rec.imagePrompt}`,
                          `Purpose: ${rec.description}`,
                        ].join('\n');
                        const ok = await copyTextToClipboard(formatted);
                        setCopiedLegacyTopicPromptNum({
                          topicNumber: tpPlan.topicNumber,
                          state: ok ? 'copied' : 'failed',
                        });
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 text-xs font-medium text-violet-200 transition-colors hover:border-violet-400/45 hover:bg-violet-500/12 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Lightbulb size={12} className="shrink-0 text-violet-300" />
                      <span aria-live="polite">
                        {copyStatus === 'copied'
                          ? 'Copied'
                          : copyStatus === 'failed'
                            ? 'Copy failed'
                            : 'Suggestions'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </InlineInputShell>
    );
  }

  if (prompt.kind === 'present_setup') {
    const parsedNum = Number(questionCountRaw.trim());
    const isValidCount =
      questionCountRaw.trim().length > 0 &&
      Number.isInteger(parsedNum) &&
      parsedNum >= 0 &&
      parsedNum <= 20;
    const presentPresets = [
      { count: 0, hint: 'Slides Only' },
      { count: 2, hint: 'Brief' },
      { count: 3, hint: 'Standard' },
      { count: 4, hint: 'Thorough' },
    ];

    const submitPresentSetup = () => {
      if (!isValidCount || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const promptText = `Set ${parsedNum} checkpoint question${parsedNum === 1 ? '' : 's'} per segment (Language: ${normalizedLang})`;
      const summaryLabel = `${parsedNum === 0 ? 'Slides only (0 checkpoints)' : `${parsedNum} checkpoint${parsedNum === 1 ? '' : 's'} per segment`}, ${normalizedLang}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedNum,
        questionLanguage: normalizedLang,
      });
    };

    return (
      <InlineInputShell
        kind="present_setup"
        pill="Present · Required Response"
        title="Configure segment presentation setup"
        subtitle={prompt.partTitle}
        introduction="Set how many checkpoint questions each segment gets and the language for slides and annotations."
        summary={[
          'Enter 0 to build slides without checkpoints.',
          'Each segment can take up to 20 checkpoints.',
          'Images and videos are added per segment in Phase 2.',
        ]}
        disabled={disabled}
        canSubmit={isValidCount}
        onSubmit={submitPresentSetup}
        onCancel={() => cancel('Presentation setup cancelled')}
        submitHint="Save this presentation setup"
        cancelHint="Close without saving a setup"
        submitDataAttrs={{ 'data-engine-present-setup-submit': 'true' }}
      >
        <InlineInputField label="Checkpoint Questions per Segment">
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={0}
            max={20}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-present-checkpoint-input
            aria-label="Checkpoint questions per segment"
            placeholder="e.g. 3 (or 0 for slides only)"
            value={questionCountRaw}
            onChange={e => setQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Quick Select" hint="Checkpoints">
          <InlineCountPresets
            presets={presentPresets}
            rawValue={questionCountRaw}
            disabled={disabled}
            dataAttr="data-engine-present-checkpoint-preset"
            onPick={count => {
              setQuestionCountRaw(String(count));
              primaryInputRef.current?.focus();
            }}
          />
        </InlineInputField>

        <InlineInputField label="Slide & Annotation Language" hint="Points, pins & stems">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  // Variant 1d: Present Phase 2 — Approved Segment Multimedia & Checkpoint Input
  if (prompt.kind === 'present_segment_count') {
    // The [Suggestions] button copies the Phase 1 report's image suggestions and prompts.
    const imageSuggestionCount = presentImageSuggestions(prompt.segmentReport).length;
    const copyImageSuggestions = async () => {
      const text = formatPresentImageSuggestionsForCopy(prompt.segmentReport);
      if (!text) return;
      setImageSuggestionCopyState((await copyTextToClipboard(text)) ? 'copied' : 'failed');
    };
    const embedSuggestionCount = presentEmbedSuggestions(prompt.segmentReport).length;
    const copyEmbedSuggestions = async () => {
      const text = formatPresentEmbedSuggestionsForCopy(prompt.segmentReport);
      if (!text) return;
      setEmbedSuggestionCopyState((await copyTextToClipboard(text)) ? 'copied' : 'failed');
    };
    const parsedSegNum = Number(domainQuestionCountRaw.trim());
    const draftUrlTrimmed = videoUrlDraft.trim();
    const hasInvalidDraftUrl =
      draftUrlTrimmed.length > 0 && !/^https?:\/\/\S+\.\S+/i.test(draftUrlTrimmed);
    // A failed upload has no saved URL, so Submit waits until it is deleted or re-uploaded
    // instead of silently generating without it.
    const hasFailedPresentMedia =
      presentImageEntries.some(img => img.status === 'error') ||
      presentVideoEntries.some(vid => vid.status === 'error') ||
      presentEmbedEntries.some(emb => emb.status === 'error');
    const isValidSegCount =
      domainQuestionCountRaw.trim().length > 0 &&
      Number.isInteger(parsedSegNum) &&
      parsedSegNum >= 0 &&
      parsedSegNum <= 20 &&
      !isUploadingPresentMedia &&
      !hasFailedPresentMedia &&
      !hasInvalidDraftUrl;

    const submitSegmentCount = () => {
      if (!isValidSegCount || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const readyImages: EnginePresentUploadedImage[] = presentImageEntries
        .filter(img => img.status === 'ready' && img.fileUrl.trim().length > 0)
        .map(img => ({
          id: img.id,
          name: img.name,
          fileUrl: img.fileUrl.trim(),
          gridLayout: img.gridLayout,
          gridReference: img.gridReference,
          ...(img.compositeBase64 ? { compositeBase64: img.compositeBase64 } : {}),
          ...(img.compositeMimeType ? { compositeMimeType: img.compositeMimeType } : {}),
          ...(img.previewUrl ? { previewUrl: img.previewUrl } : {}),
          ...(img.compositePreviewUrl ? { compositePreviewUrl: img.compositePreviewUrl } : {}),
        }));
      const readyVideos: EnginePresentUploadedVideo[] = presentVideoEntries
        .filter(
          vid =>
            vid.status === 'ready' &&
            (vid.fileUrl.trim().length > 0 || vid.url.trim().length > 0),
        )
        .map(vid => ({
          id: vid.id,
          name: vid.name,
          sourceKind: vid.sourceKind,
          fileUrl: vid.fileUrl.trim(),
          url: vid.url.trim(),
          ...(vid.durationSeconds !== undefined ? { durationSeconds: vid.durationSeconds } : {}),
          ...(vid.posterFrameBase64 ? { posterFrameBase64: vid.posterFrameBase64 } : {}),
          ...(vid.posterMimeType ? { posterMimeType: vid.posterMimeType } : {}),
        }));
      if (draftUrlTrimmed && /^https?:\/\/\S+\.\S+/i.test(draftUrlTrimmed)) {
        readyVideos.push({
          id: `pvid-url-${Date.now()}`,
          name: deriveVideoLabelFromUrl(draftUrlTrimmed),
          sourceKind: 'url',
          fileUrl: '',
          url: draftUrlTrimmed,
        });
      }
      const readyEmbeds: EnginePresentUploadedEmbed[] = presentEmbedEntries
        .filter(emb => emb.status === 'ready' && emb.fileUrl.trim().length > 0)
        .map(emb => ({
          id: emb.id,
          name: emb.name,
          fileUrl: emb.fileUrl.trim(),
          ...(emb.htmlExcerpt ? { htmlExcerpt: emb.htmlExcerpt } : {}),
          ...(emb.previewHtml ? { previewHtml: emb.previewHtml } : {}),
        }));

      const mediaParts: string[] = [];
      if (readyImages.length > 0) {
        mediaParts.push(
          `${readyImages.length} image${readyImages.length === 1 ? '' : 's'} (${readyImages
            .map(i => `${i.name} [${i.gridReference}]`)
            .join(', ')})`,
        );
      }
      if (readyVideos.length > 0) {
        mediaParts.push(
          `${readyVideos.length} video${readyVideos.length === 1 ? '' : 's'} (${readyVideos
            .map(v => v.name)
            .join(', ')})`,
        );
      }
      if (readyEmbeds.length > 0) {
        mediaParts.push(
          `${readyEmbeds.length} embed${readyEmbeds.length === 1 ? '' : 's'} (${readyEmbeds
            .map(e => e.name)
            .join(', ')})`,
        );
      }
      const mediaNote = mediaParts.length > 0 ? ` · Media: ${mediaParts.join('; ')}` : '';
      const promptText = `Generate Present slides with ${parsedSegNum} checkpoint question${parsedSegNum === 1 ? '' : 's'} for Segment "${prompt.segmentTitle}" (Language: ${normalizedLang}${mediaNote})`;
      const summaryMediaBadge = [
        readyImages.length > 0 ? `${readyImages.length} image${readyImages.length === 1 ? '' : 's'}` : '',
        readyVideos.length > 0 ? `${readyVideos.length} video${readyVideos.length === 1 ? '' : 's'}` : '',
        readyEmbeds.length > 0 ? `${readyEmbeds.length} embed${readyEmbeds.length === 1 ? '' : 's'}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      const summaryLabel = `Generating slides (${parsedSegNum} checkpoint${parsedSegNum === 1 ? '' : 's'}${summaryMediaBadge ? `, ${summaryMediaBadge}` : ''}) for “${prompt.segmentTitle}”, ${normalizedLang}`;
      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedSegNum,
        questionLanguage: normalizedLang,
        ...(readyImages.length > 0 ? { presentImages: readyImages } : {}),
        ...(readyVideos.length > 0 ? { presentVideos: readyVideos } : {}),
        ...(readyEmbeds.length > 0 ? { presentEmbeds: readyEmbeds } : {}),
      });
    };

    return (
      <InlineInputShell
        kind="present_segment_count"
        pill="Present · Phase 2 Input"
        title="Phase 2: Checkpoint Count"
        subtitle={prompt.segmentTitle}
        introduction={
          <>
            Aura suggests{' '}
            <span className="font-semibold text-violet-300">{prompt.suggestedCount}</span>{' '}
            checkpoint{prompt.suggestedCount === 1 ? '' : 's'} for this segment. Confirm the count
            and language, and add any images, videos, or interactive HTML embeds the slides should
            use.
          </>
        }
        summary={[
          'Enter 0 to build slides without checkpoints.',
          'Images get a Col × Row reference map for annotation pins.',
          'Videos can be uploaded as files or linked by URL.',
          'Embeds accept self-contained .html interactive simulators for this segment.',
        ]}
        disabled={disabled}
        canSubmit={isValidSegCount}
        onSubmit={submitSegmentCount}
        onCancel={() => cancel(`Checkpoint count for “${prompt.segmentTitle}” cancelled`)}
        submitHint={
          hasFailedPresentMedia
            ? 'Delete or re-upload the media that failed'
            : 'Generate slides for this segment'
        }
        cancelHint="Close without generating slides"
        submitDataAttrs={{ 'data-engine-present-segment-count-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 1 report for this segment' }
            : undefined
        }
      >
        <InlineInputField label="Checkpoint Questions">
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={0}
            max={20}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-present-segment-count-input
            aria-label={`Checkpoint questions for ${prompt.segmentTitle}`}
            value={domainQuestionCountRaw}
            onChange={e => setDomainQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Slide & Annotation Language" hint="Points, pins & stems">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>

        {/* Multimedia Sample 1: Segment Image(s) with Col × Row Composite Reference Map */}
        <div data-engine-present-images-section>
          <InlineInputFieldLabel label="Image(s)" hint="Optional, AI auto-annotates Col × Row pins" />

          <input
            ref={presentImageInputRef}
            type="file"
            multiple
            accept={PRESENT_IMAGE_ACCEPT}
            className="hidden"
            onChange={e => {
              void handlePresentImagesSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {presentImageEntries.length > 0 && (
            <div className="space-y-2">
              {presentImageEntries.map(img => (
                <div
                  key={img.id}
                  data-engine-present-image-card={img.name}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                >
                  {/* Reference map, always visible: the AI composite once mapped, else the clean original. */}
                  <div data-engine-present-image-map className="bg-slate-950 p-1">
                    {img.compositePreviewUrl || img.previewUrl || img.fileUrl ? (
                      <img
                        src={img.compositePreviewUrl || img.previewUrl || img.fileUrl}
                        alt={`${img.name} ${img.gridReference} reference map`}
                        className={`max-h-56 w-full rounded object-contain transition-opacity ${
                          img.status === 'uploading' ? 'opacity-40' : ''
                        }`}
                      />
                    ) : (
                      <div className="grid h-28 place-items-center rounded text-orange-300">
                        <ImageIcon size={18} />
                      </div>
                    )}
                  </div>

                  <dl
                    data-engine-present-image-details
                    className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                  >
                    {/* The uploaded file's name only; the AI writes the image title in the presenter content. */}
                    <dt className="text-[11px] font-medium text-slate-400">File name</dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span
                        title={img.name}
                        className="min-w-0 flex-1 truncate font-medium text-slate-200"
                      >
                        {img.name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Delete ${img.name}`}
                        title="Delete image"
                        data-engine-present-image-delete
                        onClick={() =>
                          setPresentImageEntries(prev => prev.filter(item => item.id !== img.id))
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Orientation</dt>
                    <dd className="relative min-w-0">
                      <select
                        aria-label={`Orientation for ${img.name}`}
                        data-engine-present-image-orientation={img.gridLayout}
                        value={img.gridLayout}
                        disabled={disabled || img.status === 'uploading'}
                        onChange={e =>
                          void handlePresentImageLayoutChange(
                            img.id,
                            e.target.value as PresentGridLayout,
                          )
                        }
                        className="h-8 w-full appearance-none rounded-lg border border-white/15 bg-black/45 pl-2.5 pr-8 text-xs font-medium text-white [color-scheme:dark] transition-colors hover:border-violet-400/45 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="landscape" data-engine-orientation-option="landscape">
                          Landscape (40×28)
                        </option>
                        <option value="portrait" data-engine-orientation-option="portrait">
                          Portrait (28×40)
                        </option>
                      </select>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Reference</dt>
                    <dd data-engine-present-image-reference className="min-w-0">
                      {img.status === 'uploading' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-orange-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-orange-300">
                          <Loader2 size={11} className="animate-spin" />
                          Mapping
                        </span>
                      ) : img.status === 'error' ? (
                        <span className="text-[11px] text-red-300">
                          {img.errorMessage || 'Upload failed'}
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-emerald-300">
                            <Grid3X3 size={11} />
                            {img.gridReference}
                          </span>
                          {img.mapError && (
                            <span
                              data-engine-present-image-map-note
                              className="mt-1 block text-[10.5px] leading-snug text-slate-500"
                            >
                              {img.mapError}
                            </span>
                          )}
                        </>
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          )}

          {/* Once images exist, the add and Suggestions buttons follow the last image card. */}
          <div
            className={`${presentImageEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}
          >
            <button
              type="button"
              disabled={disabled || presentImageEntries.length >= MAX_PRESENT_IMAGES}
              data-engine-upload-present-image
              onClick={() => presentImageInputRef.current?.click()}
              className="flex h-8.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-orange-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImageIcon size={13} className="shrink-0 text-orange-300" />
              <span className="truncate">
                {presentImageEntries.length > 0 ? 'Add another image' : 'Upload image(s)'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || imageSuggestionCount === 0}
              data-engine-copy-image-suggestions
              onClick={() => void copyImageSuggestions()}
              title={
                imageSuggestionCount > 0
                  ? `Copy the ${imageSuggestionCount} image suggestion${imageSuggestionCount === 1 ? '' : 's'} and prompts from the Phase 1 report`
                  : 'The Phase 1 report has no image suggestions for this segment'
              }
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {imageSuggestionCopyState === 'copied' ? (
                <Check size={12} strokeWidth={2.75} className="text-emerald-300" />
              ) : (
                <Lightbulb size={12} className="text-violet-300" />
              )}
              <span aria-live="polite">
                {imageSuggestionCopyState === 'copied'
                  ? 'Copied'
                  : imageSuggestionCopyState === 'failed'
                    ? 'Copy failed'
                    : 'Suggestions'}
              </span>
            </button>
          </div>
        </div>

        {/* Multimedia Sample 2: Segment Video(s) via File Upload or URL */}
        <div data-engine-present-videos-section>
          <InlineInputFieldLabel label="Video(s)" hint="Optional, file upload or URL" />

          <input
            ref={presentVideoInputRef}
            type="file"
            multiple
            accept={PRESENT_VIDEO_ACCEPT}
            className="hidden"
            onChange={e => {
              void handlePresentVideosSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {presentVideoEntries.length > 0 && (
            <div className="space-y-2">
              {presentVideoEntries.map(vid => (
                <div
                  key={vid.id}
                  data-engine-present-video-card={vid.name}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                >
                  <div data-engine-present-video-preview className="bg-slate-950 p-1">
                    <PresentVideoPreview video={vid} />
                  </div>

                  <dl
                    data-engine-present-video-details
                    className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                  >
                    {/* The uploaded file's (or link's) name only; the AI writes the video title. */}
                    <dt className="text-[11px] font-medium text-slate-400">File name</dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span
                        title={vid.sourceKind === 'url' ? vid.url : vid.name}
                        className="min-w-0 flex-1 truncate font-medium text-slate-200"
                      >
                        {vid.name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Delete ${vid.name}`}
                        title="Delete video"
                        data-engine-present-video-delete
                        onClick={() =>
                          setPresentVideoEntries(prev => prev.filter(item => item.id !== vid.id))
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Type</dt>
                    <dd data-engine-present-video-type className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-300">
                        {vid.sourceKind === 'url' ? <Link2 size={11} /> : <VideoIcon size={11} />}
                        {presentVideoTypeLabel(vid)}
                      </span>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Status</dt>
                    <dd data-engine-present-video-status className="min-w-0">
                      {vid.status === 'uploading' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-300">
                          <Loader2 size={11} className="animate-spin" />
                          Uploading
                        </span>
                      ) : vid.status === 'error' ? (
                        <span className="text-[11px] text-red-300">
                          {vid.errorMessage || 'Upload failed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                          <Check size={11} strokeWidth={2.75} />
                          Ready
                        </span>
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          )}

          {/* Once videos exist, Upload video and Add URL follow the last video card. */}
          <div className={`${presentVideoEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}>
            <button
              type="button"
              disabled={disabled || presentVideoEntries.length >= MAX_PRESENT_VIDEOS}
              data-engine-upload-present-video
              onClick={() => presentVideoInputRef.current?.click()}
              className="flex h-8.5 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <VideoIcon size={13} className="shrink-0 text-rose-300" />
              <span className="truncate">Upload video</span>
            </button>
            <button
              type="button"
              disabled={disabled || presentVideoEntries.length >= MAX_PRESENT_VIDEOS}
              data-engine-present-video-url-toggle
              onClick={() => {
                setVideoUrlInputOpen(open => !open);
                setVideoUrlError(null);
              }}
              className={`inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                videoUrlInputOpen || videoUrlDraft.trim()
                  ? 'border-violet-400/45 bg-violet-500/12 text-violet-200'
                  : 'border-white/12 bg-black/30 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <Link2 size={12} />
              <span>Add URL</span>
            </button>
          </div>

          {videoUrlInputOpen && (
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  disabled={disabled}
                  data-engine-present-video-url-input
                  value={videoUrlDraft}
                  onChange={e => {
                    setVideoUrlDraft(e.target.value);
                    if (videoUrlError) setVideoUrlError(null);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitVideoUrlDraft();
                    }
                  }}
                  placeholder="https://www.youtube.com/watch?v=... or Vimeo / .mp4 URL"
                  className="h-8.5 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={disabled || !videoUrlDraft.trim()}
                  data-engine-present-video-url-add
                  onClick={() => {
                    commitVideoUrlDraft();
                  }}
                  className="h-8.5 shrink-0 rounded-lg bg-violet-500/20 px-2.5 text-xs font-semibold text-violet-200 ring-1 ring-inset ring-violet-400/35 transition-colors hover:bg-violet-500/30 disabled:opacity-45"
                >
                  Add
                </button>
              </div>
              {videoUrlError && (
                <p className="text-[10.5px] text-red-300">{videoUrlError}</p>
              )}
            </div>
          )}
        </div>

        {/* Multimedia Sample 3: Segment Interactive .html Simulator Embed(s) */}
        <div data-engine-present-embeds-section>
          <InlineInputFieldLabel
            label="Embed(s)"
            hint="Optional, self-contained .html simulator(s)"
          />

          <input
            ref={presentEmbedInputRef}
            type="file"
            multiple
            accept={PRESENT_EMBED_ACCEPT}
            className="hidden"
            onChange={e => {
              void handlePresentEmbedsSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {presentEmbedEntries.length > 0 && (
            <div className="space-y-2">
              {presentEmbedEntries.map(emb => (
                <div
                  key={emb.id}
                  data-engine-present-embed-card={emb.name}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                >
                  <div data-engine-present-embed-preview className="bg-slate-950 p-1">
                    <PresentEmbedPreview embed={emb} />
                  </div>

                  <dl
                    data-engine-present-embed-details
                    className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                  >
                    {/* The uploaded .html file's name only; the AI writes the learner-facing embed title. */}
                    <dt className="text-[11px] font-medium text-slate-400">File name</dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span
                        title={emb.name}
                        className="min-w-0 flex-1 truncate font-medium text-slate-200"
                      >
                        {emb.name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Delete ${emb.name}`}
                        title="Delete embed"
                        data-engine-present-embed-delete
                        onClick={() =>
                          setPresentEmbedEntries(prev => prev.filter(item => item.id !== emb.id))
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Type</dt>
                    <dd data-engine-present-embed-type className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-300">
                        <Code2 size={11} />
                        HTML simulator
                      </span>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Status</dt>
                    <dd data-engine-present-embed-status className="min-w-0">
                      {emb.status === 'uploading' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-violet-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-300">
                          <Loader2 size={11} className="animate-spin" />
                          Uploading
                        </span>
                      ) : emb.status === 'error' ? (
                        <span className="text-[11px] text-red-300">
                          {emb.errorMessage || 'Upload failed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                          <Check size={11} strokeWidth={2.75} />
                          Ready
                        </span>
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          )}

          {/* Mirrors Image(s): once embeds exist, Add another embed and Suggestions follow the last card. */}
          <div
            className={`${presentEmbedEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}
          >
            <button
              type="button"
              disabled={disabled || presentEmbedEntries.length >= MAX_PRESENT_EMBEDS}
              data-engine-upload-present-embed
              onClick={() => presentEmbedInputRef.current?.click()}
              className="flex h-8.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Code2 size={13} className="shrink-0 text-violet-300" />
              <span className="truncate">
                {presentEmbedEntries.length > 0 ? 'Add another embed' : 'Upload embed(s)'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || embedSuggestionCount === 0}
              data-engine-copy-embed-suggestions
              onClick={() => void copyEmbedSuggestions()}
              title={
                embedSuggestionCount > 0
                  ? `Copy the ${embedSuggestionCount} embed suggestion${embedSuggestionCount === 1 ? '' : 's'} and prompts from the Phase 1 report`
                  : 'The Phase 1 report has no embed suggestions for this segment'
              }
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {embedSuggestionCopyState === 'copied' ? (
                <Check size={12} strokeWidth={2.75} className="text-emerald-300" />
              ) : (
                <Lightbulb size={12} className="text-violet-300" />
              )}
              <span aria-live="polite">
                {embedSuggestionCopyState === 'copied'
                  ? 'Copied'
                  : embedSuggestionCopyState === 'failed'
                    ? 'Copy failed'
                    : 'Suggestions'}
              </span>
            </button>
          </div>
        </div>
      </InlineInputShell>
    );
  }

  // Variant 1e: Lesson Phase 1 Setup — Upload Video(s) with Automatic Audio Transcription + Language
  if (prompt.kind === 'lesson_setup') {
    const partDisplay = prompt.partTitle || 'Selected Topic';
    const hasFailedVideo = lessonVideoEntries.some(v => v.status === 'error');
    const hasMissingTranscript = lessonVideoEntries.some(
      v => v.status === 'ready' && !v.transcribing && !v.transcript.trim(),
    );
    const canSubmitLessonSetup =
      lessonVideoEntries.length >= 1 &&
      !isProcessingLessonVideos &&
      !hasFailedVideo &&
      !hasMissingTranscript;

    const submitLessonSetup = () => {
      if (!canSubmitLessonSetup || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const readyVideos: EngineLessonUploadedVideo[] = lessonVideoEntries.map(v => ({
        id: v.id,
        name: v.name,
        sourceKind: v.sourceKind,
        fileUrl: v.fileUrl.trim(),
        url: v.url.trim(),
        transcript: v.transcript.trim(),
        ...(v.durationSeconds !== undefined ? { durationSeconds: v.durationSeconds } : {}),
        ...(v.posterFrameBase64 ? { posterFrameBase64: v.posterFrameBase64 } : {}),
        ...(v.posterMimeType ? { posterMimeType: v.posterMimeType } : {}),
      }));
      const videoLabels = readyVideos.map((v, i) => `Video ${i + 1}: ${v.name}`).join('; ');
      const promptText = `Analyze ${readyVideos.length} transcribed lesson video${readyVideos.length === 1 ? '' : 's'} for Topic "${partDisplay}" (Language: ${normalizedLang} · Videos: ${videoLabels})`;
      const summaryLabel = `${readyVideos.length} transcribed lesson video${readyVideos.length === 1 ? '' : 's'} for “${partDisplay}”, ${normalizedLang}`;
      onSubmit({
        promptText,
        summaryLabel,
        questionLanguage: normalizedLang,
        lessonVideos: readyVideos,
      });
    };

    const submitHint =
      lessonVideoEntries.length === 0
        ? 'Upload at least 1 lesson video to transcribe and analyze'
        : isProcessingLessonVideos
          ? 'Uploading and transcribing video audio…'
          : hasFailedVideo
            ? 'Delete or re-upload the video that failed'
            : hasMissingTranscript
              ? 'Complete or paste the transcript for each video'
              : 'Analyze video transcripts and topic content in Phase 1';

    return (
      <InlineInputShell
        kind="lesson_setup"
        pill="Lesson · Required Response"
        title="Phase 1: Required Lesson Setup"
        subtitle={partDisplay}
        introduction="Upload one or more lesson videos so Aura can transcribe their audio and analyze each video alongside the topic content."
        summary={[
          'Uploaded video files are automatically transcribed for Phase 1 analysis.',
          'Each video gets checkpoint questions strictly from its own transcript.',
          'Image, simulator embed, and overall practice plans combine all transcripts and topic content.',
        ]}
        disabled={disabled}
        canSubmit={canSubmitLessonSetup}
        onSubmit={submitLessonSetup}
        onCancel={() => cancel(`Lesson setup for “${partDisplay}” cancelled`)}
        submitHint={submitHint}
        cancelHint="Close without starting Phase 1"
        submitOnEnter={false}
        submitDataAttrs={{ 'data-engine-lesson-setup-submit': 'true' }}
      >
        <div data-engine-lesson-videos-section>
          <InlineInputFieldLabel
            label="Video(s)"
            hint="Required, audio auto-transcribed per video"
          />

          <input
            ref={lessonVideoInputRef}
            type="file"
            multiple
            accept={PRESENT_VIDEO_ACCEPT}
            className="hidden"
            onChange={e => {
              void handleLessonVideosSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {lessonVideoEntries.length > 0 && (
            <div className="space-y-2">
              {lessonVideoEntries.map((vid, vIdx) => {
                const wordCount = vid.transcript.trim()
                  ? vid.transcript.trim().split(/\s+/).length
                  : 0;
                const transcriptOpen = Boolean(expandedLessonTranscriptIds[vid.id]);
                const canRetryTranscribe =
                  Boolean(onTranscribeLessonVideo) &&
                  !vid.transcribing &&
                  Boolean((vid.fileUrl || vid.url).trim());
                return (
                  <div
                    key={vid.id}
                    data-engine-lesson-video-card={vid.name}
                    className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                  >
                    <div data-engine-lesson-video-preview className="bg-slate-950 p-1">
                      <PresentVideoPreview video={vid} />
                    </div>

                    <dl
                      data-engine-lesson-video-details
                      className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                    >
                      <dt className="text-[11px] font-medium text-slate-400">
                        Video {vIdx + 1}
                      </dt>
                      <dd className="flex min-w-0 items-center gap-1.5">
                        <span
                          title={vid.sourceKind === 'url' ? vid.url : vid.name}
                          className="min-w-0 flex-1 truncate font-medium text-slate-200"
                        >
                          {vid.name}
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          aria-label={`Delete ${vid.name}`}
                          title="Delete video"
                          data-engine-lesson-video-delete
                          onClick={() =>
                            setLessonVideoEntries(prev => prev.filter(item => item.id !== vid.id))
                          }
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </dd>

                      <dt className="text-[11px] font-medium text-slate-400">Transcript</dt>
                      <dd
                        data-engine-lesson-video-status
                        className="flex min-w-0 flex-wrap items-center gap-1.5"
                      >
                        {vid.status === 'uploading' ? (
                          <span className="inline-flex items-center gap-1 rounded border border-rose-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-300">
                            <Loader2 size={11} className="animate-spin" />
                            Uploading
                          </span>
                        ) : vid.transcribing ? (
                          <span className="inline-flex items-center gap-1 rounded border border-violet-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-300">
                            <Loader2 size={11} className="animate-spin" />
                            Transcribing
                          </span>
                        ) : vid.status === 'error' ? (
                          <span className="text-[11px] text-red-300">
                            {vid.errorMessage || 'Upload failed'}
                          </span>
                        ) : wordCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                            <Check size={11} strokeWidth={2.75} />
                            Transcribed ({wordCount} words)
                          </span>
                        ) : (
                          <span className="text-[11px] text-red-300">
                            {vid.transcriptError || 'Transcript required'}
                          </span>
                        )}

                        {vid.status === 'ready' && !vid.transcribing && (
                          <>
                            <button
                              type="button"
                              disabled={disabled}
                              data-engine-toggle-lesson-transcript
                              onClick={() =>
                                setExpandedLessonTranscriptIds(prev => ({
                                  ...prev,
                                  [vid.id]: !prev[vid.id],
                                }))
                              }
                              className="rounded border border-white/15 bg-transparent px-1.5 py-0.5 text-[10.5px] font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white"
                            >
                              {transcriptOpen
                                ? 'Hide transcript'
                                : wordCount > 0
                                  ? 'View / edit'
                                  : 'Paste transcript'}
                            </button>
                            {canRetryTranscribe && wordCount === 0 && (
                              <button
                                type="button"
                                disabled={disabled}
                                data-engine-retry-transcribe-lesson-video
                                onClick={() =>
                                  void runLessonVideoTranscription(
                                    vid.id,
                                    vid.fileUrl || vid.url,
                                  )
                                }
                                className="rounded border border-violet-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-medium text-violet-300 transition-colors hover:border-violet-400/65 hover:text-white"
                              >
                                Transcribe
                              </button>
                            )}
                          </>
                        )}
                      </dd>
                    </dl>

                    {transcriptOpen && vid.status === 'ready' && (
                      <div className="border-t border-white/[0.08] p-2.5">
                        <textarea
                          rows={3}
                          disabled={disabled}
                          data-engine-lesson-video-transcript-input
                          aria-label={`Transcript for ${vid.name}`}
                          value={vid.transcript}
                          onChange={e => {
                            const val = e.target.value;
                            setLessonVideoEntries(prev =>
                              prev.map(item =>
                                item.id === vid.id
                                  ? { ...item, transcript: val, transcriptError: undefined }
                                  : item,
                              ),
                            );
                          }}
                          placeholder={`Audio transcript for Video ${vIdx + 1} (${vid.name})…`}
                          className="w-full rounded-lg border border-white/15 bg-black/45 p-2 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className={`${lessonVideoEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}>
            <button
              type="button"
              disabled={disabled || lessonVideoEntries.length >= MAX_PRESENT_VIDEOS}
              data-engine-upload-lesson-video
              onClick={() => lessonVideoInputRef.current?.click()}
              className="flex h-8.5 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <VideoIcon size={13} className="shrink-0 text-rose-300" />
              <span className="truncate">
                {lessonVideoEntries.length > 0 ? 'Add another video' : 'Upload video(s)'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || lessonVideoEntries.length >= MAX_PRESENT_VIDEOS}
              data-engine-lesson-video-url-toggle
              onClick={() => {
                setVideoUrlInputOpen(open => !open);
                setVideoUrlError(null);
              }}
              className={`inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                videoUrlInputOpen || videoUrlDraft.trim()
                  ? 'border-violet-400/45 bg-violet-500/12 text-violet-200'
                  : 'border-white/12 bg-black/30 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <Link2 size={12} />
              <span>Add URL</span>
            </button>
          </div>

          {videoUrlInputOpen && (
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  disabled={disabled}
                  data-engine-lesson-video-url-input
                  value={videoUrlDraft}
                  onChange={e => {
                    setVideoUrlDraft(e.target.value);
                    if (videoUrlError) setVideoUrlError(null);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitLessonVideoUrlDraft();
                    }
                  }}
                  placeholder="https://... direct .mp4 URL or YouTube/Vimeo link"
                  className="h-8.5 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={disabled || !videoUrlDraft.trim()}
                  data-engine-lesson-video-url-add
                  onClick={commitLessonVideoUrlDraft}
                  className="h-8.5 shrink-0 rounded-lg bg-violet-500/20 px-2.5 text-xs font-semibold text-violet-200 ring-1 ring-inset ring-violet-400/35 transition-colors hover:bg-violet-500/30 disabled:opacity-45"
                >
                  Add
                </button>
              </div>
              {videoUrlError && <p className="text-[10.5px] text-red-300">{videoUrlError}</p>}
            </div>
          )}
        </div>

        <InlineInputField label="Lesson & Question Language" hint="Titles, pins & stems">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  // Variant 1f: Lesson Phase 2 — Auto-Captured Videos + Read Image(s) + HTML Embed(s) + Practice Count
  if (prompt.kind === 'lesson_phase2_input') {
    const imageSuggestionCount = lessonImageSuggestions(prompt.lessonReport).length;
    const embedSuggestionCount = lessonEmbedSuggestions(prompt.lessonReport).length;
    const copyImageSuggestions = async () => {
      const text = formatLessonImageSuggestionsForCopy(prompt.lessonReport);
      if (!text) return;
      setImageSuggestionCopyState((await copyTextToClipboard(text)) ? 'copied' : 'failed');
    };
    const copyEmbedSuggestions = async () => {
      const text = formatLessonEmbedSuggestionsForCopy(prompt.lessonReport);
      if (!text) return;
      setEmbedSuggestionCopyState((await copyTextToClipboard(text)) ? 'copied' : 'failed');
    };

    const parsedPracticeNum = Number(lessonPracticeCountRaw.trim());
    const parsedReadNum = Number(lessonReadQuestionCountRaw.trim());
    const parsedVideoNums = lessonVideoEntries.map(v => Number((v.questionCountRaw ?? '3').trim()));
    const hasValidVideoNums = parsedVideoNums.every(
      (n, idx) =>
        (lessonVideoEntries[idx]?.questionCountRaw ?? '3').trim().length > 0 &&
        Number.isInteger(n) &&
        n >= 0 &&
        n <= 20,
    );
    const hasFailedLessonMedia =
      presentImageEntries.some(img => img.status === 'error') ||
      presentEmbedEntries.some(emb => emb.status === 'error');
    const canSubmitLessonPhase2 =
      lessonPracticeCountRaw.trim().length > 0 &&
      Number.isInteger(parsedPracticeNum) &&
      parsedPracticeNum >= 0 &&
      parsedPracticeNum <= 30 &&
      (presentImageEntries.length === 0 ||
        (lessonReadQuestionCountRaw.trim().length > 0 &&
          Number.isInteger(parsedReadNum) &&
          parsedReadNum >= 0 &&
          parsedReadNum <= 10)) &&
      hasValidVideoNums &&
      !isUploadingPresentMedia &&
      !hasFailedLessonMedia;

    const submitLessonPhase2 = () => {
      if (!canSubmitLessonPhase2 || disabled) return;
      const normalizedLang = normalizeQuestionLanguage(questionLanguage);
      const confirmedVideos: EngineLessonUploadedVideo[] = lessonVideoEntries.map((v, idx) => ({
        id: v.id,
        name: v.name,
        sourceKind: v.sourceKind,
        fileUrl: v.fileUrl.trim(),
        url: v.url.trim(),
        transcript: v.transcript.trim(),
        questionCount: parsedVideoNums[idx],
        ...(v.durationSeconds !== undefined ? { durationSeconds: v.durationSeconds } : {}),
        ...(v.posterFrameBase64 ? { posterFrameBase64: v.posterFrameBase64 } : {}),
        ...(v.posterMimeType ? { posterMimeType: v.posterMimeType } : {}),
      }));
      const readyImages: EnginePresentUploadedImage[] = presentImageEntries
        .filter(img => img.status === 'ready' && img.fileUrl.trim().length > 0)
        .map(img => ({
          id: img.id,
          name: img.name,
          fileUrl: img.fileUrl.trim(),
          gridLayout: img.gridLayout,
          gridReference: img.gridReference,
          ...(img.compositeBase64 ? { compositeBase64: img.compositeBase64 } : {}),
          ...(img.compositeMimeType ? { compositeMimeType: img.compositeMimeType } : {}),
          ...(img.previewUrl ? { previewUrl: img.previewUrl } : {}),
          ...(img.compositePreviewUrl ? { compositePreviewUrl: img.compositePreviewUrl } : {}),
        }));
      const readyEmbeds: EnginePresentUploadedEmbed[] = presentEmbedEntries
        .filter(emb => emb.status === 'ready' && emb.fileUrl.trim().length > 0)
        .map(emb => ({
          id: emb.id,
          name: emb.name,
          fileUrl: emb.fileUrl.trim(),
          ...(emb.htmlExcerpt ? { htmlExcerpt: emb.htmlExcerpt } : {}),
          ...(emb.previewHtml ? { previewHtml: emb.previewHtml } : {}),
        }));

      const totalVidQs = parsedVideoNums.reduce((a, b) => a + b, 0);
      const mediaParts: string[] = [
        `${confirmedVideos.length} auto-captured video${confirmedVideos.length === 1 ? '' : 's'}`,
      ];
      if (readyImages.length > 0) {
        mediaParts.push(
          `${readyImages.length} read image${readyImages.length === 1 ? '' : 's'} (${readyImages
            .map(i => `${i.name} [${i.gridReference}]`)
            .join(', ')})`,
        );
      }
      if (readyEmbeds.length > 0) {
        mediaParts.push(
          `${readyEmbeds.length} embed${readyEmbeds.length === 1 ? '' : 's'} (${readyEmbeds
            .map(e => e.name)
            .join(', ')})`,
        );
      }
      const promptText = `Generate Lesson for Topic "${prompt.partTitle}" with ${totalVidQs} video question${totalVidQs === 1 ? '' : 's'} and ${parsedPracticeNum} practice question${parsedPracticeNum === 1 ? '' : 's'} (Language: ${normalizedLang} · Media: ${mediaParts.join('; ')})`;
      const summaryLabel = `Generating Lesson (${confirmedVideos.length} video${confirmedVideos.length === 1 ? '' : 's'}, ${totalVidQs} video Qs${readyImages.length > 0 ? `, ${readyImages.length} image${readyImages.length === 1 ? '' : 's'}` : ''}${readyEmbeds.length > 0 ? `, ${readyEmbeds.length} embed${readyEmbeds.length === 1 ? '' : 's'}` : ''}, ${parsedPracticeNum} practice Qs) for “${prompt.partTitle}”, ${normalizedLang}`;

      onSubmit({
        promptText,
        summaryLabel,
        numericValue: parsedPracticeNum,
        readQuestionsPerImage: Number.isInteger(parsedReadNum) ? parsedReadNum : 2,
        questionLanguage: normalizedLang,
        lessonVideos: confirmedVideos,
        ...(readyImages.length > 0 ? { presentImages: readyImages } : {}),
        ...(readyEmbeds.length > 0 ? { presentEmbeds: readyEmbeds } : {}),
      });
    };

    return (
      <InlineInputShell
        kind="lesson_phase2_input"
        pill="Lesson · Phase 2 Input"
        title="Phase 2: Lesson Multimedia & Questions"
        subtitle={prompt.partTitle}
        introduction="Your transcribed lesson videos are captured below. Confirm question counts and upload optional Read images or interactive HTML simulator embeds."
        summary={[
          'Each video keeps its captured link and generates questions strictly from its own transcript.',
          'Images get a Col × Row reference map for Read Slide pins and questions.',
          'Embeds accept self-contained .html interactive simulators for this topic.',
        ]}
        disabled={disabled}
        canSubmit={canSubmitLessonPhase2}
        onSubmit={submitLessonPhase2}
        onCancel={() => cancel(`Lesson generation for “${prompt.partTitle}” cancelled`)}
        submitHint={
          hasFailedLessonMedia
            ? 'Delete or re-upload the media that failed'
            : 'Generate interactive Lesson for this topic'
        }
        cancelHint="Close without generating Lesson"
        submitDataAttrs={{ 'data-engine-lesson-phase2-submit': 'true' }}
        openReport={
          onOpenReport
            ? { onOpen: onOpenReport, hint: 'View the Phase 1 Lesson Blueprint for this topic' }
            : undefined
        }
      >
        {/* 1. Auto-Captured Pre-Phase-1 Videos + Per-Video Transcript Question Counts */}
        {lessonVideoEntries.length > 0 && (
          <div data-engine-lesson-captured-videos-section>
            <InlineInputFieldLabel
              label="Auto-Captured Video(s)"
              hint="From Phase 1, questions isolated per transcript"
            />
            <div className="space-y-2">
              {lessonVideoEntries.map((vid, vIdx) => {
                const wordCount = vid.transcript.trim()
                  ? vid.transcript.trim().split(/\s+/).length
                  : 0;
                return (
                  <div
                    key={vid.id}
                    data-engine-lesson-captured-video-card={vid.name}
                    className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                  >
                    <div className="bg-slate-950 p-1">
                      <PresentVideoPreview video={vid} />
                    </div>
                    <dl className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5">
                      <dt className="text-[11px] font-medium text-slate-400">
                        Video {vIdx + 1}
                      </dt>
                      <dd className="flex min-w-0 items-center gap-1.5">
                        <span
                          title={vid.sourceKind === 'url' ? vid.url : vid.name}
                          className="min-w-0 flex-1 truncate font-medium text-slate-200"
                        >
                          {vid.name}
                        </span>
                        <span className="shrink-0 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Captured ({wordCount}w)
                        </span>
                      </dd>

                      <dt className="text-[11px] font-medium text-slate-400">Questions</dt>
                      <dd className="min-w-0">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          step={1}
                          disabled={disabled}
                          data-engine-lesson-video-qcount-input={vIdx}
                          aria-label={`Questions for Video ${vIdx + 1}`}
                          value={vid.questionCountRaw ?? '3'}
                          onChange={e => {
                            const val = e.target.value.replace(/[^\d]/g, '');
                            setLessonVideoEntries(prev =>
                              prev.map((item, idx) =>
                                idx === vIdx ? { ...item, questionCountRaw: val } : item,
                              ),
                            );
                          }}
                          className="h-8 w-full rounded-lg border border-violet-400/45 bg-black/45 px-2.5 text-xs font-medium tabular-nums text-white [appearance:textfield] focus:border-violet-400 focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </dd>
                    </dl>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Read Slide Image(s) with Col × Row Map + Suggestions */}
        <div data-engine-present-images-section>
          <InlineInputFieldLabel
            label="Image(s)"
            hint="Optional, Col × Row pins + Read Slide questions"
          />

          <input
            ref={presentImageInputRef}
            type="file"
            multiple
            accept={PRESENT_IMAGE_ACCEPT}
            className="hidden"
            onChange={e => {
              void handlePresentImagesSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {presentImageEntries.length > 0 && (
            <div className="space-y-2">
              {presentImageEntries.map(img => (
                <div
                  key={img.id}
                  data-engine-present-image-card={img.name}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                >
                  <div data-engine-present-image-map className="bg-slate-950 p-1">
                    {img.compositePreviewUrl || img.previewUrl || img.fileUrl ? (
                      <img
                        src={img.compositePreviewUrl || img.previewUrl || img.fileUrl}
                        alt={`${img.name} ${img.gridReference} reference map`}
                        className={`max-h-56 w-full rounded object-contain transition-opacity ${
                          img.status === 'uploading' ? 'opacity-40' : ''
                        }`}
                      />
                    ) : (
                      <div className="grid h-28 place-items-center rounded text-orange-300">
                        <ImageIcon size={18} />
                      </div>
                    )}
                  </div>

                  <dl
                    data-engine-present-image-details
                    className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                  >
                    <dt className="text-[11px] font-medium text-slate-400">File name</dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span
                        title={img.name}
                        className="min-w-0 flex-1 truncate font-medium text-slate-200"
                      >
                        {img.name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Delete ${img.name}`}
                        title="Delete image"
                        data-engine-present-image-delete
                        onClick={() =>
                          setPresentImageEntries(prev => prev.filter(item => item.id !== img.id))
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Orientation</dt>
                    <dd className="relative min-w-0">
                      <select
                        aria-label={`Orientation for ${img.name}`}
                        data-engine-present-image-orientation={img.gridLayout}
                        value={img.gridLayout}
                        disabled={disabled || img.status === 'uploading'}
                        onChange={e =>
                          void handlePresentImageLayoutChange(
                            img.id,
                            e.target.value as PresentGridLayout,
                          )
                        }
                        className="h-8 w-full appearance-none rounded-lg border border-white/15 bg-black/45 pl-2.5 pr-8 text-xs font-medium text-white [color-scheme:dark] transition-colors hover:border-violet-400/45 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="landscape" data-engine-orientation-option="landscape">
                          Landscape (40×28)
                        </option>
                        <option value="portrait" data-engine-orientation-option="portrait">
                          Portrait (28×40)
                        </option>
                      </select>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Reference</dt>
                    <dd data-engine-present-image-reference className="min-w-0">
                      {img.status === 'uploading' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-orange-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-orange-300">
                          <Loader2 size={11} className="animate-spin" />
                          Mapping
                        </span>
                      ) : img.status === 'error' ? (
                        <span className="text-[11px] text-red-300">
                          {img.errorMessage || 'Upload failed'}
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-emerald-300">
                            <Grid3X3 size={11} />
                            {img.gridReference}
                          </span>
                          {img.mapError && (
                            <span
                              data-engine-present-image-map-note
                              className="mt-1 block text-[10.5px] leading-snug text-slate-500"
                            >
                              {img.mapError}
                            </span>
                          )}
                        </>
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          )}

          <div
            className={`${presentImageEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}
          >
            <button
              type="button"
              disabled={disabled || presentImageEntries.length >= MAX_PRESENT_IMAGES}
              data-engine-upload-present-image
              onClick={() => presentImageInputRef.current?.click()}
              className="flex h-8.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-orange-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImageIcon size={13} className="shrink-0 text-orange-300" />
              <span className="truncate">
                {presentImageEntries.length > 0 ? 'Add another image' : 'Upload image(s)'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || imageSuggestionCount === 0}
              data-engine-copy-image-suggestions
              onClick={() => void copyImageSuggestions()}
              title={
                imageSuggestionCount > 0
                  ? `Copy the ${imageSuggestionCount} image suggestion${imageSuggestionCount === 1 ? '' : 's'} and prompts from the Phase 1 report`
                  : 'The Phase 1 report has no image suggestions for this topic'
              }
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {imageSuggestionCopyState === 'copied' ? (
                <Check size={12} strokeWidth={2.75} className="text-emerald-300" />
              ) : (
                <Lightbulb size={12} className="text-violet-300" />
              )}
              <span aria-live="polite">
                {imageSuggestionCopyState === 'copied'
                  ? 'Copied'
                  : imageSuggestionCopyState === 'failed'
                    ? 'Copy failed'
                    : 'Suggestions'}
              </span>
            </button>
          </div>

          {presentImageEntries.length > 0 && (
            <div className="mt-2">
              <InlineInputFieldLabel
                label="Questions per Read Image"
                hint="Comprehension checks for each uploaded diagram"
              />
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={10}
                step={1}
                disabled={disabled}
                data-engine-lesson-read-qcount-input
                aria-label="Questions per Read Image"
                value={lessonReadQuestionCountRaw}
                onChange={e => setLessonReadQuestionCountRaw(e.target.value.replace(/[^\d]/g, ''))}
                className={COUNT_INPUT_CLASS}
              />
            </div>
          )}
        </div>

        {/* 3. Interactive .html Simulator Embed(s) + Suggestions */}
        <div data-engine-present-embeds-section>
          <InlineInputFieldLabel
            label="Embed(s)"
            hint="Optional, self-contained .html simulator(s)"
          />

          <input
            ref={presentEmbedInputRef}
            type="file"
            multiple
            accept={PRESENT_EMBED_ACCEPT}
            className="hidden"
            onChange={e => {
              void handlePresentEmbedsSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {presentEmbedEntries.length > 0 && (
            <div className="space-y-2">
              {presentEmbedEntries.map(emb => (
                <div
                  key={emb.id}
                  data-engine-present-embed-card={emb.name}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/35 text-xs"
                >
                  <div data-engine-present-embed-preview className="bg-slate-950 p-1">
                    <PresentEmbedPreview embed={emb} />
                  </div>

                  <dl
                    data-engine-present-embed-details
                    className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-white/[0.08] p-2.5"
                  >
                    <dt className="text-[11px] font-medium text-slate-400">File name</dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span
                        title={emb.name}
                        className="min-w-0 flex-1 truncate font-medium text-slate-200"
                      >
                        {emb.name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Delete ${emb.name}`}
                        title="Delete embed"
                        data-engine-present-embed-delete
                        onClick={() =>
                          setPresentEmbedEntries(prev => prev.filter(item => item.id !== emb.id))
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Type</dt>
                    <dd data-engine-present-embed-type className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-300">
                        <Code2 size={11} />
                        HTML simulator
                      </span>
                    </dd>

                    <dt className="text-[11px] font-medium text-slate-400">Status</dt>
                    <dd data-engine-present-embed-status className="min-w-0">
                      {emb.status === 'uploading' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-violet-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-300">
                          <Loader2 size={11} className="animate-spin" />
                          Uploading
                        </span>
                      ) : emb.status === 'error' ? (
                        <span className="text-[11px] text-red-300">
                          {emb.errorMessage || 'Upload failed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                          <Check size={11} strokeWidth={2.75} />
                          Ready
                        </span>
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          )}

          <div
            className={`${presentEmbedEntries.length > 0 ? 'mt-2 ' : ''}flex items-center gap-1.5`}
          >
            <button
              type="button"
              disabled={disabled || presentEmbedEntries.length >= MAX_PRESENT_EMBEDS}
              data-engine-upload-present-embed
              onClick={() => presentEmbedInputRef.current?.click()}
              className="flex h-8.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-white/18 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Code2 size={13} className="shrink-0 text-violet-300" />
              <span className="truncate">
                {presentEmbedEntries.length > 0 ? 'Add another embed' : 'Upload embed(s)'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || embedSuggestionCount === 0}
              data-engine-copy-embed-suggestions
              onClick={() => void copyEmbedSuggestions()}
              title={
                embedSuggestionCount > 0
                  ? `Copy the ${embedSuggestionCount} embed suggestion${embedSuggestionCount === 1 ? '' : 's'} and prompts from the Phase 1 report`
                  : 'The Phase 1 report has no embed suggestions for this topic'
              }
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {embedSuggestionCopyState === 'copied' ? (
                <Check size={12} strokeWidth={2.75} className="text-emerald-300" />
              ) : (
                <Lightbulb size={12} className="text-violet-300" />
              )}
              <span aria-live="polite">
                {embedSuggestionCopyState === 'copied'
                  ? 'Copied'
                  : embedSuggestionCopyState === 'failed'
                    ? 'Copy failed'
                    : 'Suggestions'}
              </span>
            </button>
          </div>
        </div>

        {/* 4. Overall End-of-Lesson Practice Question Count */}
        <InlineInputField
          label="Overall Practice Questions"
          hint="Synthesized across all video transcripts & topic content"
        >
          <input
            ref={primaryInputRef}
            type="number"
            inputMode="numeric"
            min={0}
            max={30}
            step={1}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-lesson-practice-count-input
            aria-label={`Practice questions for ${prompt.partTitle}`}
            value={lessonPracticeCountRaw}
            onChange={e => setLessonPracticeCountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className={COUNT_INPUT_CLASS}
          />
        </InlineInputField>

        <InlineInputField label="Lesson & Question Language" hint="Titles, pins & stems">
          <QuestionLanguagePicker
            value={questionLanguage}
            onChange={setQuestionLanguage}
            disabled={disabled}
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  // Variant 2: Outline Phase 1 — Textbook Source Document Permission
  if (prompt.kind === 'source_doc_permission') {
    const sourceDocNames = (prompt.sourceDocNames ?? []).filter(Boolean);
    const sourceDocNoun = sourceDocNames.length > 1 ? 'Source Documents' : 'Source Document';
    const submitSourcePermission = () => {
      if (choiceId === 'mark_first') {
        onTriggerAction?.('open_source_stage', 'Opened Source stage to mark the textbook first');
        return;
      }
      onSubmit({
        promptText: 'Yes, you have permission to use the Source Document(s) for Phase 1.',
        summaryLabel: 'Approved using Source Document(s) for Phase 1',
      });
    };
    return (
      <InlineInputShell
        kind="source_doc_permission"
        pill="Outline · Required Response"
        title="Confirm Textbook Source Permission"
        subtitle={sourceDocNames[0]}
        introduction={`No Marked Documents exist for this subject yet, so Aura needs your permission before Phase 1 can use the ${sourceDocNoun}.`}
        summary={[
          `Using the ${sourceDocNoun} starts Phase 1 right away.`,
          'Marking the textbook first opens the Source stage.',
        ]}
        disabled={disabled}
        canSubmit={choiceId === 'use_source' || choiceId === 'mark_first'}
        onSubmit={submitSourcePermission}
        onCancel={() => cancel('Source permission cancelled')}
        submitHint={
          choiceId === 'mark_first'
            ? 'Open the Source stage first'
            : `Use the ${sourceDocNoun} for Phase 1`
        }
        cancelHint="Close without granting permission"
      >
        <InlineInputChoiceList
          label="Textbook source"
          value={choiceId}
          onChange={setChoiceId}
          disabled={disabled}
          options={[
            {
              id: 'use_source',
              marker: 'A',
              label: `Yes, use the ${sourceDocNoun} for Phase 1`,
              dataAttr: 'data-engine-source-permission-approve',
            },
            {
              id: 'mark_first',
              marker: 'B',
              label: 'Open Source stage to mark the textbook first',
              dataAttr: 'data-engine-source-permission-mark-first',
            },
          ]}
        />
      </InlineInputShell>
    );
  }

  // Variant 3: Outline Phase 1 — Missing Official Syllabus Upload
  if (prompt.kind === 'syllabus_upload') {
    const syllabusRoute =
      choiceId === 'pick_saved_file' && hasSavedFiles ? 'pick_saved_file' : 'upload_file';
    return (
      <InlineInputShell
        kind="syllabus_upload"
        pill="Outline · Required File"
        title="Attach Official Syllabus"
        introduction="Phase 1 aligns the outline to your Official Syllabus, so attach it before Aura continues."
        summary={[
          'Upload the syllabus file from your computer.',
          ...(hasSavedFiles ? ['Files you saved earlier can be attached directly.'] : []),
          'Phase 1 alignment unlocks once the syllabus is attached.',
        ]}
        disabled={disabled}
        canSubmit
        onSubmit={() => onTriggerAction?.(syllabusRoute)}
        onCancel={() => cancel('Syllabus upload cancelled')}
        submitHint={syllabusRoute === 'pick_saved_file' ? 'Open your Saved Files' : 'Open your file picker'}
        cancelHint="Close without attaching a syllabus"
      >
        <InlineInputChoiceList
          label="Syllabus source"
          value={syllabusRoute}
          onChange={setChoiceId}
          disabled={disabled}
          options={[
            {
              id: 'upload_file',
              marker: <Upload size={13} />,
              label: 'Upload from computer',
              hint: 'Opens your file picker',
              dataAttr: 'data-engine-inline-upload-syllabus',
            },
            ...(hasSavedFiles
              ? [
                  {
                    id: 'pick_saved_file',
                    marker: <BookMarked size={13} />,
                    label: 'Attach from Saved Files',
                    hint: 'Choose a file you saved earlier',
                    dataAttr: 'data-engine-inline-pick-saved-syllabus',
                  },
                ]
              : []),
          ]}
        />
      </InlineInputShell>
    );
  }

  // Variant 4: Outline Phase 1 — Missing Textbook Document
  if (prompt.kind === 'textbook_upload') {
    return (
      <InlineInputShell
        kind="textbook_upload"
        pill="Outline · Required File"
        title="Add Textbook Document"
        introduction="Phase 1 needs a textbook document, and this subject's library does not have one yet."
        summary={[
          'The Subject Library opens so you can upload or mark a textbook.',
          'Phase 1 can proceed once a textbook document is in the library.',
        ]}
        disabled={disabled}
        canSubmit
        onSubmit={() =>
          onTriggerAction?.('open_library_modal', 'Opened Subject Library to upload textbook')
        }
        onCancel={() => cancel('Textbook upload cancelled')}
        submitHint="Open the Subject Library"
        cancelHint="Close without adding a textbook"
      >
        <InlineInputChoiceList
          label="Textbook source"
          value="open_library_modal"
          onChange={setChoiceId}
          disabled={disabled}
          options={[
            {
              id: 'open_library_modal',
              marker: <BookMarked size={13} />,
              label: 'Open Subject Library',
              hint: 'Upload or mark a textbook document',
              dataAttr: 'data-engine-inline-open-library',
            },
          ]}
        />
      </InlineInputShell>
    );
  }

  // Variant 4b: Source Stage — Confirm Permanent File Deletion
  if (prompt.kind === 'confirm_file_delete') {
    return (
      <InlineInputShell
        kind="confirm_file_delete"
        tone="red"
        pill="Source · Confirm Action"
        title="Confirm Permanent Deletion"
        subtitle={prompt.fileName}
        introduction="Deleting this source document is permanent and cannot be undone."
        summary={[
          'The file, its Marked document, and its heading index are removed.',
          'Extracted images linked to the file are removed too.',
          'Cancel keeps everything exactly as it is.',
        ]}
        disabled={disabled}
        canSubmit={deleteAcknowledged}
        onSubmit={() => onTriggerAction?.('confirm_delete_file', `Deleted "${prompt.fileName}"`)}
        onCancel={() => cancel(`Cancelled deletion of "${prompt.fileName}"`)}
        submitOnEnter={false}
        submitHint="Permanently delete this file"
        cancelHint="Keep the file"
        submitDataAttrs={{ 'data-engine-inline-confirm-delete': 'true' }}
        cancelDataAttrs={{ 'data-engine-inline-cancel-delete': 'true' }}
      >
        <label
          data-engine-inline-delete-acknowledge
          className={`flex w-full items-center gap-3 rounded-xl border bg-transparent px-3 py-2.5 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-400/30 ${
            deleteAcknowledged ? 'border-red-400/55' : 'border-white/[0.09] hover:border-white/20'
          } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
        >
          <input
            type="checkbox"
            checked={deleteAcknowledged}
            disabled={disabled}
            onChange={e => setDeleteAcknowledged(e.target.checked)}
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={`grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors ${
              deleteAcknowledged
                ? 'border-red-400 bg-red-400 text-slate-950'
                : 'border-white/30 text-transparent'
            }`}
          >
            <Check size={11} strokeWidth={3} />
          </span>
          <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-slate-200">
            Yes, permanently delete this file
          </span>
        </label>
      </InlineInputShell>
    );
  }

  // Variant 5: Outline Phase 2 — Custom Unit Title & Chapter List
  if (prompt.kind === 'custom_phase2_structure') {
    const cleanUnit = customUnitTitle.trim();
    const cleanChapters = customChapters.map(c => c.trim()).filter(Boolean);
    const canSubmit = cleanUnit.length > 0 && cleanChapters.length >= 2 && !disabled;

    const submitPhase2Custom = () => {
      if (!canSubmit) return;
      const tree = [
        `- **Unit 1: ${cleanUnit}**`,
        ...cleanChapters.map((ch, idx) => `  - Chapter 1.${idx + 1}: ${ch}`),
      ].join('\n');
      const promptText = `Approved Domain "${prompt.domainTitle}". Proceed to Phase 2: Course Structure (Units & Chapters) using my custom Unit and Chapter list:\n\n${tree}`;
      onSubmit({
        promptText,
        summaryLabel: `${cleanUnit} (${cleanChapters.length} Chapters)`,
      });
    };

    return (
      <InlineInputShell
        kind="custom_phase2_structure"
        pill="Outline · Phase 2 Input"
        title="Enter Unit title and Chapter list"
        subtitle={prompt.domainTitle}
        introduction="Enter the Unit title and the Chapters Aura should use to build the Phase 2 course structure."
        summary={[
          'Add between 2 and 10 Chapters.',
          'Chapters keep the order you enter them in.',
          'Empty Chapter rows are ignored.',
        ]}
        disabled={disabled}
        canSubmit={canSubmit}
        onSubmit={submitPhase2Custom}
        onCancel={() => cancel('Custom Unit and Chapters cancelled')}
        submitOnEnter={false}
        submitHint="Continue to Phase 2 with this list"
        cancelHint="Close without a custom structure"
        openReport={onOpenReport ? { onOpen: onOpenReport, hint: 'View the previous phase report for this domain' } : undefined}
      >
        <InlineInputField label="Unit Title">
          <input
            ref={primaryInputRef}
            type="text"
            autoFocus={autoFocus}
            disabled={disabled}
            aria-label="Unit title"
            value={customUnitTitle}
            onChange={e => setCustomUnitTitle(e.target.value)}
            placeholder={`e.g. ${prompt.domainTitle}`}
            className="h-8.5 w-full rounded-lg border border-violet-400/40 bg-black/40 px-2.5 text-xs font-medium text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </InlineInputField>

        <InlineInputField label={`Chapters (${customChapters.length})`}>
          <div className="space-y-1.5">
            {customChapters.map((val, cIdx) => (
              <div key={cIdx} className="flex items-center gap-1.5">
                <span className="grid h-5 min-w-[20px] shrink-0 place-items-center rounded border border-violet-400/35 bg-transparent px-1 text-[10px] font-bold tabular-nums text-violet-300">
                  {cIdx + 1}
                </span>
                <input
                  type="text"
                  disabled={disabled}
                  value={val}
                  onChange={e =>
                    setCustomChapters(prev =>
                      prev.map((item, idx) => (idx === cIdx ? e.target.value : item)),
                    )
                  }
                  placeholder={`Chapter ${cIdx + 1} title`}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                {customChapters.length > 2 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setCustomChapters(prev => prev.filter((_, idx) => idx !== cIdx))
                    }
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"
                    aria-label={`Remove Chapter ${cIdx + 1}`}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={disabled || customChapters.length >= 10}
            onClick={() => setCustomChapters(prev => [...prev, ''])}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-violet-200 disabled:opacity-40"
          >
            <Plus size={12} />
            Add Chapter
          </button>
        </InlineInputField>
      </InlineInputShell>
    );
  }

  // Variant 6: Outline Phase 3 — Custom Topic Titles (2–5 per Chapter)
  if (prompt.kind === 'custom_phase3_topics') {
    const allValid =
      prompt.chapters.length > 0 &&
      customTopicsByChapter.every(list => {
        const nonEmpty = list.map(t => t.trim()).filter(Boolean);
        return nonEmpty.length >= 2 && nonEmpty.length <= 5;
      });

    const submitPhase3Custom = () => {
      if (!allValid || disabled) return;
      const tree = prompt.chapters
        .map((ch, cIdx) => {
          const topics = customTopicsByChapter[cIdx].map(t => t.trim()).filter(Boolean);
          return [
            `- **Chapter ${cIdx + 1}: ${ch.title}**`,
            ...topics.map((tp, tIdx) => `  - Topic ${cIdx + 1}.${tIdx + 1}: ${tp}`),
          ].join('\n');
        })
        .join('\n');
      const totalTopics = customTopicsByChapter.reduce(
        (sum, list) => sum + list.filter(t => t.trim()).length,
        0,
      );
      onSubmit({
        promptText: `Confirmed Course Structure for Unit "${prompt.unitTitle}". Proceed to Phase 3: Chapter Pedagogical Contents using my custom Topic titles:\n\n${tree}`,
        summaryLabel: `${totalTopics} custom Topics across ${prompt.chapters.length} Chapters`,
      });
    };

    return (
      <InlineInputShell
        kind="custom_phase3_topics"
        pill="Outline · Phase 3 Input"
        title="Enter Topic titles for each Chapter"
        subtitle={prompt.unitTitle}
        introduction="Enter the Topic titles Aura should use under each Chapter when it builds the Phase 3 contents."
        summary={[
          'Each Chapter needs 2 to 5 Topics.',
          'Topics keep the order you enter them in.',
          'Empty Topic rows are ignored.',
        ]}
        disabled={disabled}
        canSubmit={allValid}
        onSubmit={submitPhase3Custom}
        onCancel={() => cancel('Custom Topics cancelled')}
        submitOnEnter={false}
        submitHint="Continue to Phase 3 with these Topics"
        cancelHint="Close without custom Topics"
        openReport={onOpenReport ? { onOpen: onOpenReport, hint: 'View the Phase 2 report for this Unit' } : undefined}
      >
        <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
          {prompt.chapters.map((ch, cIdx) => {
            const list = customTopicsByChapter[cIdx] ?? ['', ''];
            return (
              <div key={cIdx} className="rounded-xl border border-white/[0.08] bg-black/25 p-2.5">
                <p className="mb-2 text-xs font-semibold text-slate-200">
                  Chapter {cIdx + 1}: {ch.title}
                </p>
                <div className="space-y-1.5">
                  {list.map((tpVal, tIdx) => (
                    <div key={tIdx} className="flex items-center gap-1.5">
                      <span className="grid h-5 min-w-[24px] shrink-0 place-items-center rounded border border-violet-400/35 bg-transparent px-1 text-[10px] font-bold tabular-nums text-violet-300">
                        {cIdx + 1}.{tIdx + 1}
                      </span>
                      <input
                        ref={cIdx === 0 && tIdx === 0 ? primaryInputRef : undefined}
                        type="text"
                        autoFocus={autoFocus && cIdx === 0 && tIdx === 0}
                        disabled={disabled}
                        value={tpVal}
                        onChange={e =>
                          setCustomTopicsByChapter(prev =>
                            prev.map((arr, idx) =>
                              idx === cIdx
                                ? arr.map((v, j) => (j === tIdx ? e.target.value : v))
                                : arr,
                            ),
                          )
                        }
                        placeholder={`Topic ${cIdx + 1}.${tIdx + 1} title`}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                      {list.length > 2 && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setCustomTopicsByChapter(prev =>
                              prev.map((arr, idx) =>
                                idx === cIdx ? arr.filter((_, j) => j !== tIdx) : arr,
                              ),
                            )
                          }
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {list.length < 5 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setCustomTopicsByChapter(prev =>
                        prev.map((arr, idx) => (idx === cIdx ? [...arr, ''] : arr)),
                      )
                    }
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-violet-200"
                  >
                    <Plus size={12} />
                    Add Topic (max 5)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </InlineInputShell>
    );
  }

  // Variant 7: Outline Phase 5 — Custom Segment Titles (1–3 per Topic)
  if (prompt.kind === 'report_feedback') {
    const stageLabel =
      prompt.stage && prompt.stage !== 'Chat' ? prompt.stage : 'Outline';
    const cleanReportTitle =
      stripCountsFromBubbleHeading(sanitizeBubbleTextNoEmDash(prompt.reportTitle), stageLabel) ||
      'Report Feedback';
    const cleanTargetSubtitle =
      extractStrictSingleSubtitle(prompt.targetTitle, cleanReportTitle) || undefined;
    const trimmedFeedback = feedbackMessage.trim();
    const canSubmitFeedback = trimmedFeedback.length > 0;

    const submitFeedback = () => {
      if (!canSubmitFeedback || disabled) return;
      onSubmit({
        promptText: trimmedFeedback,
        summaryLabel: summarizeReportFeedbackSubmission(trimmedFeedback),
      });
    };

    return (
      <InlineInputShell
        kind="report_feedback"
        pill={`${stageLabel} · Feedback`}
        title={cleanReportTitle}
        subtitle={cleanTargetSubtitle}
        introduction="Describe the specific edit you would like Aura to apply to this report."
        summary={
          prompt.feedbackPhase === 'proposal'
            ? [
                'Applies your requested edit to update this proposal for review.',
                'Keeps your saved workspace content unchanged until you approve the proposal.',
              ]
            : [
                'Applies your requested edit only to this report while keeping other items untouched.',
                'Updates the report in place so you can review it before continuing.',
              ]
        }
        disabled={disabled}
        canSubmit={canSubmitFeedback}
        onSubmit={submitFeedback}
        onCancel={() => cancel('Report feedback cancelled')}
        submitOnEnter={false}
        submitHint="Send your requested edit to Aura"
        cancelHint="Close without requesting an edit"
        openReport={
          onOpenReport
            ? {
                onOpen: onOpenReport,
                hint:
                  prompt.feedbackPhase === 'proposal'
                    ? 'View the proposal report being edited'
                    : 'View the phase report being edited',
              }
            : undefined
        }
      >
        <InlineInputField
          label="Requested Edit"
          hint="Press Enter to submit, or Shift+Enter for a new line"
        >
          <textarea
            ref={primaryTextareaRef}
            rows={3}
            autoFocus={autoFocus}
            disabled={disabled}
            data-engine-feedback-message-input
            aria-label="Requested edit"
            placeholder="Type your requested edit for this report…"
            value={feedbackMessage}
            onChange={e => setFeedbackMessage(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSubmitFeedback && !disabled) submitFeedback();
              }
            }}
            className="min-h-[76px] max-h-48 w-full resize-y rounded-xl border border-violet-400/45 bg-black/40 px-3 py-2.5 text-[13px] leading-relaxed text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25 disabled:opacity-50"
          />
        </InlineInputField>
      </InlineInputShell>
    );
  }

  const allSegmentsValid =
    prompt.topics.length > 0 &&
    customSegmentsByTopic.every(list => {
      const nonEmpty = list.map(s => s.trim()).filter(Boolean);
      return nonEmpty.length >= 1 && nonEmpty.length <= 3;
    });

  const submitPhase5Custom = () => {
    if (!allSegmentsValid || disabled) return;
    const tree = prompt.topics
      .map((tp, idx) => {
        const segs = customSegmentsByTopic[idx].map(s => s.trim()).filter(Boolean);
        return [
          `- **Topic ${idx + 1}: ${tp.topicTitle}**`,
          ...segs.map((seg, sIdx) => `  - Segment ${idx + 1}.${sIdx + 1}: ${seg}`),
        ].join('\n');
      })
      .join('\n');
    const totalSegs = customSegmentsByTopic.reduce(
      (sum, list) => sum + list.filter(s => s.trim()).length,
      0,
    );
    onSubmit({
      promptText: `Confirmed Content Mapping for Unit "${prompt.unitTitle}". Proceed to Phase 5: Segmentation using my custom Segment titles:\n\n${tree}`,
      summaryLabel: `${totalSegs} custom Segments across ${prompt.topics.length} Topics`,
    });
  };

  return (
    <InlineInputShell
      kind="custom_phase5_segments"
      pill="Outline · Phase 5 Input"
      title="Enter Segment titles for each Topic"
      subtitle={prompt.unitTitle}
      introduction="Enter the Segment titles Aura should use under each Topic when it builds Phase 5 segmentation."
      summary={[
        'Each Topic needs 1 to 3 Segments.',
        'List Segments in chronological teaching order.',
        'Empty Segment rows are ignored.',
      ]}
      disabled={disabled}
      canSubmit={allSegmentsValid}
      onSubmit={submitPhase5Custom}
      onCancel={() => cancel('Custom Segments cancelled')}
      submitOnEnter={false}
      submitHint="Continue to Phase 5 with these Segments"
      cancelHint="Close without custom Segments"
      openReport={onOpenReport ? { onOpen: onOpenReport, hint: 'View the Phase 4 report for this Unit' } : undefined}
    >
      <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
        {prompt.topics.map((tp, idx) => {
          const list = customSegmentsByTopic[idx] ?? [''];
          return (
            <div key={idx} className="rounded-xl border border-white/[0.08] bg-black/25 p-2.5">
              <p className="mb-2 text-xs font-semibold text-slate-200">
                {tp.topicTitle}
              </p>
              <div className="space-y-1.5">
                {list.map((segVal, sIdx) => (
                  <div key={sIdx} className="flex items-center gap-1.5">
                    <span className="grid h-5 min-w-[20px] shrink-0 place-items-center rounded border border-violet-400/35 bg-transparent px-1 text-[10px] font-bold tabular-nums text-violet-300">
                      {sIdx + 1}
                    </span>
                    <input
                      ref={idx === 0 && sIdx === 0 ? primaryInputRef : undefined}
                      type="text"
                      autoFocus={autoFocus && idx === 0 && sIdx === 0}
                      disabled={disabled}
                      value={segVal}
                      onChange={e =>
                        setCustomSegmentsByTopic(prev =>
                          prev.map((arr, i) =>
                            i === idx
                              ? arr.map((v, j) => (j === sIdx ? e.target.value : v))
                              : arr,
                          ),
                        )
                      }
                      placeholder={`Segment ${sIdx + 1} title`}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                    />
                    {list.length > 1 && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setCustomSegmentsByTopic(prev =>
                            prev.map((arr, i) =>
                              i === idx ? arr.filter((_, j) => j !== sIdx) : arr,
                            ),
                          )
                        }
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {list.length < 3 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setCustomSegmentsByTopic(prev =>
                      prev.map((arr, i) => (i === idx ? [...arr, ''] : arr)),
                    )
                  }
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-violet-200"
                >
                  <Plus size={12} />
                  Add Segment (max 3)
                </button>
              )}
            </div>
          );
        })}
      </div>
    </InlineInputShell>
  );
};

/**
 * Inline input bubbles are forms the system builds for the teacher (the AI does not structure
 * them), so they always belong to the Mediator, shown outside the bubble with their chat row's time.
 */
export const EngineInlineInputBubble: React.FC<EngineInlineInputBubbleProps> = props => {
  const rowSender = useAuraMessageSender();
  if (props.prompt.status === 'dismissed') return null;
  return (
    <AuraMessageBubbleFrame
      className="mt-3 first:mt-0"
      sender={rowSender ? { kind: 'mediator', name: 'Mediator', seconds: 0, time: rowSender.time } : null}
    >
      <EngineInlineInputBubbleBody {...props} />
    </AuraMessageBubbleFrame>
  );
};
