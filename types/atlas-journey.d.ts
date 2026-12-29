import type { AllowEffects } from './allow-effects';

export interface JourneyOptions {
  bundle: string;
  author_id: string;
  design_id?: string;
  agent_id?: string;
  created_at?: string;
}

export interface Proposal {
  id: string;
  authorId: string;
  createdAt: string;
  agentId?: string;
}

export interface Attempt {
  mechanismId: string;
  code: string;
}

export interface Refusal {
  valid: false;
  errors: Array<{ code?: string }>;
  attempts?: Attempt[];
}

type Candidate = {
  legacyMechanismId: string;
  model: unknown;
} & (
  | { identityStatus: 'resolved'; canonicalMechanismId: string }
  | { identityStatus: 'unresolved'; canonicalMechanismId: null }
);

type Cursor = {
  snapshotId: string;
  offset: number;
  windowStart: number;
  windowEnd: number;
};

interface Page {
  valid: true;
  snapshotId: string;
  mechanism: { id: string };
  items: Record<string, unknown>[];
  totalItems: number;
  warnings: Record<string, unknown>[];
  nextCursor: Cursor | null;
  continuationCursor: Cursor | null;
  contextStatus: 'complete' | 'capped';
}

export interface CompleteContext extends Page {
  nextCursor: null;
  continuationCursor: null;
  contextStatus: 'complete';
}

type Design = Record<string, unknown>;
type Resolved = Extract<Candidate, { identityStatus: 'resolved' }>;

export interface JourneyService {
  discover: (query: {
    pageSize: number;
  }) => Refusal | { valid: true; candidates: Candidate[] };
  readContextSnapshot: (
    permission: AllowEffects,
    query: {
      mechanismId: string;
      maxDepth: number;
      pageSize: number;
      maxItems: number;
      cursor?: Cursor;
    }
  ) => Promise<Refusal | Page>;
  proposeDesign: (
    candidate: Resolved,
    context: CompleteContext,
    proposal: Proposal
  ) => Refusal | { valid: true; design: Design };
  submitExperimentDesign: (
    permission: AllowEffects,
    design: Design
  ) => Promise<Refusal | { valid: true }>;
}

export type JourneyResult =
  | Refusal
  | {
      valid: true;
      candidate: Resolved;
      context: {
        itemCount: number;
        snapshotId: string;
        warnings: Page['warnings'];
      };
      design: Design;
      submission: { valid: true; bundleVersion: 7 };
      discovery: { candidateCount: number };
    };
