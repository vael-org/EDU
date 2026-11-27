import type { InstructorStatus } from './enums';
import type { ApplicationDraft, ApplicationFileKind, ApplicationRequirement } from './schemas/applications';
import type { SupportCategory, SupportStatus } from './schemas/support';

export interface ApplicationFileDto {
  id: string;
  kind: ApplicationFileKind;
  name: string;
  size: number;
  mime: string;
  /** API path (without /v1); every application file is private and served only to its owner and admins. */
  url: string;
}

/** The lecturer's own application. */
export interface MyApplicationDto {
  status: InstructorStatus | null;
  reference: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  application: ApplicationDraft;
  files: ApplicationFileDto[];
  /** Per-field comments from the last "send back" (`_general` holds an optional overall note). */
  comments: Record<string, string> | null;
  rejectionReason: string | null;
  missing: ApplicationRequirement[];
  submitsLeftToday: number;
  /** Submissions and decisions, oldest first (for the lecturer: without admin names). */
  history: ApplicationHistoryEntry[];
  /** Set once approved. */
  slug: string | null;
  publishedAt: string | null;
}

export interface PublicPortfolioDto {
  slug: string;
  name: string;
  photoUrl: string | null;
  headline: string;
  bio: string;
  category: { id: string; name: string } | null;
  teachLanguage: string | null;
  languages: string[];
  years: number | null;
  currentRole: string;
  experience: { role: string; organisation: string; period: string }[];
  degree: string;
  institution: string;
  certifications: string[];
  expertise: string[];
  links: { label: string; url: string }[];
  portfolioFileUrl: string | null;
  courses: { slug: string; title: string }[];
  publishedAt: string | null;
}

export interface AdminApplicationListItem {
  userId: string;
  name: string;
  email: string | null;
  status: InstructorStatus;
  reference: string | null;
  submittedAt: string | null;
  displayName: string | null;
  headline: string | null;
  category: string | null;
}

export interface ApplicationHistoryEntry {
  action: string;
  at: string;
  by: string | null;
  note: string | null;
}

export interface AdminApplicationDetail extends Omit<MyApplicationDto, 'missing' | 'submitsLeftToday'> {
  user: { id: string; name: string; email: string | null; phone: string | null; role: string; status: string };
  categoryName: string | null;
  portfolio: PublicPortfolioDto | null;
  history: ApplicationHistoryEntry[];
}

export interface SupportTicketDto {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  field: string | null;
  course: { id: string; title: string } | null;
  createdAt: string;
  lastMessageAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  /** Messages from the other side not read yet. */
  unread: number;
  /** Admin views only. */
  instructor?: { id: string; name: string; email: string | null };
}

export interface SupportMessageDto {
  id: string;
  body: string;
  createdAt: string;
  fromTeam: boolean;
  /** "EDU Support" for the team, the lecturer's name otherwise. */
  senderName: string;
}

export interface SupportThreadDto {
  ticket: SupportTicketDto;
  messages: SupportMessageDto[];
}
