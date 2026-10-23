import { UnprocessableEntityException } from '@nestjs/common';
import type { FieldValidationError } from '../common/http/api-response';

export const LEARNING_READINESS_MESSAGES = {
  TOPIC_NOT_PUBLISHED: 'This topic is not available for practice.',
  NOT_ENOUGH_PLAYABLE_VOCABULARY:
    'This topic does not yet have enough distinct playable words.',
  MISSING_APPROVED_IMAGES:
    'Some words do not yet have an approved illustration.',
  MISSING_APPROVED_AUDIO:
    'Some words do not yet have approved pronunciation audio.',
  CONTENT_REVIEW_PENDING:
    'Some learning content is still being prepared for publication.',
  CONTENT_LEVEL_MISMATCH: 'The learning content needs a level review.',
  MEDIA_NOT_READY: 'Some images or audio are not yet suitable for practice.',
  CONTENT_QUALITY_REVIEW_REQUIRED:
    'This topic needs a content quality review before practice.',
  ACTIVITY_MEDIA_NOT_READY:
    'The images or audio need to be prepared for these activities.',
} as const;
export type LearningReadinessReason = keyof typeof LEARNING_READINESS_MESSAGES;

export type SelectionRejectionCode =
  'duplicateHeadword' | 'sharedImage' | 'sharedAudio';
/** Internal only: ordinal positions and counts, never identities, answers or URLs. */
export interface PlayableSelectionDiagnostics {
  linked: number;
  eligibleStatus: number;
  mediaApproved: number;
  uniqueHeadwords: number;
  uniqueImages: number;
  uniqueAudio: number;
  selected: number;
  required: number;
  rejections: { index: number; codes: SelectionRejectionCode[] }[];
  rejectionsTruncated: boolean;
}

/** Only checked content-readiness failures use this error. Never wrap DB/config errors. */
export class LearningTopicNotReadyException extends UnprocessableEntityException {
  readonly code = 'LEARNING_TOPIC_NOT_READY';
  readonly reasonCodes: LearningReadinessReason[];
  readonly details: FieldValidationError[];
  constructor(
    reasons: readonly LearningReadinessReason[],
    readonly selection?: PlayableSelectionDiagnostics,
  ) {
    super(
      'This topic is not ready for practice. Please choose another topic or try again later.',
    );
    const selected = new Set(reasons);

    this.reasonCodes = (
      Object.keys(LEARNING_READINESS_MESSAGES) as LearningReadinessReason[]
    ).filter((code) => selected.has(code));
    this.details = this.reasonCodes.map((code) => ({
      field: 'topic',
      codes: [code],
      messages: [LEARNING_READINESS_MESSAGES[code]],
    }));
    // Refine an existing safe reason; no new learner enum or response fields.
    if (selection) {
      const images = selection.uniqueImages < selection.required;
      const audio = selection.uniqueAudio < selection.required;
      const detail = this.details.find((d) =>
        d.codes.includes('ACTIVITY_MEDIA_NOT_READY'),
      );
      if (detail && (images || audio))
        detail.messages = [
          images && audio
            ? 'Some words share the same practice images and pronunciation audio.'
            : images
              ? 'Some words share the same practice image.'
              : 'Some words share the same pronunciation audio.',
        ];
    }
  }
}
