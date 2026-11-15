import type { PersonDto } from './types-learning';
import type { ReportReason, ReportTarget } from './schemas/moderation';

export interface ConversationDto {
  id: string;
  /** The other participant. */
  with: PersonDto & { role: 'LEARNER' | 'INSTRUCTOR' | 'ADMIN' };
  myRole: 'learner' | 'instructor';
  /** Paid courses that connect the two people. */
  courses: { slug: string; title: string }[];
  lastMessage: { body: string; fromMe: boolean; createdAt: string } | null;
  unread: number;
  canSend: boolean;
}

export interface MessageDto {
  id: string;
  body: string;
  fromMe: boolean;
  hidden: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface MyReportDto {
  id: string;
  targetType: ReportTarget;
  reason: ReportReason;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolution: string | null;
  createdAt: string;
  summary: string;
}
