import { HttpStatus, Injectable, StreamableFile } from '@nestjs/common';
import { type InstructorFile, type InstructorProfile, Prisma } from '@prisma/client';
import {
  AdminApplicationDetail,
  AdminApplicationListItem,
  ApplicationDraft,
  ApplicationDraftSchema,
  ApplicationFileDto,
  ApplicationFileKind,
  ErrorCode,
  FILE_LIMITS,
  InstructorStatus,
  MAX_SUBMITS_PER_DAY,
  missingForSubmit,
  MyApplicationDto,
  PortfolioEditInput,
  PORTFOLIO_FILE_KINDS,
  PublicPortfolioDto,
} from '@edu/shared';
import { randomBytes, randomInt } from 'node:crypto';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { StorageService } from '../../infra/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { InAppNotifications } from '../notifications/notifications.service';
import { allowedFor, safeFileName, sniffFile } from './file-sniff';
import { LecturerMail } from './lecturer-mail.service';

const DAY = 86_400_000;
const EDITABLE: InstructorStatus[] = ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED'];

/** The public part of an application, frozen at approval (and edited by the team on request). */
interface Portfolio {
  displayName: string;
  photoKey: string | null;
  headline: string;
  bio: string;
  categoryId: string | null;
  teachLanguage: string | null;
  languages: string[];
  years: number | null;
  currentRole: string;
  experience: { role: string; organisation: string; period: string }[];
  degree: string;
  institution: string;
  certifications: string;
  expertise: string[];
  website: string;
  linkedin: string;
  portfolioLinks: string[];
  portfolioFileKey: string | null;
}

/** The storage has no object under that key (S3 "NoSuchKey"). */
const isMissingObject = (e: unknown) => (e as { name?: string } | null)?.name === 'NoSuchKey';

const asDraft = (v: Prisma.JsonValue | null): ApplicationDraft => (v && typeof v === 'object' && !Array.isArray(v) ? (v as ApplicationDraft) : {});

/**
 * Instructor applications: the lecturer fills in a form (public + private fields) and uploads files; an admin
 * approves (the public fields become the portfolio), sends it back with per-field comments, or rejects it.
 */
@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: InAppNotifications,
    private readonly mail: LecturerMail,
  ) {}

  // ------------------------------------------------------------- lecturer

  async mine(userId: string): Promise<MyApplicationDto> {
    const profile = await this.prisma.instructorProfile.findUnique({ where: { userId } });
    const files = await this.prisma.instructorFile.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    const application = asDraft(profile?.application ?? null);
    const used = await this.submitsToday(userId);
    // The lecturer's own timeline: what happened and when, never which admin.
    const logs = profile
      ? await this.prisma.auditLog.findMany({
          where: { targetType: 'user', targetId: userId, action: { in: ['instructor.application_submit', 'instructor.request_changes', 'instructor.approve', 'instructor.reject'] }, createdAt: { gte: profile.createdAt } },
          orderBy: { createdAt: 'asc' },
          select: { action: true, createdAt: true, metadata: true },
        })
      : [];
    return {
      ...this.base(profile, files, (f) => this.ownFileUrl(f)),
      history: logs.map((l) => {
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        return { action: l.action, at: l.createdAt.toISOString(), by: null, note: (l.action === 'instructor.reject' ? m.reason : l.action === 'instructor.request_changes' ? m.note : null) as string | null };
      }),
      application,
      missing: missingForSubmit(application, files),
      submitsLeftToday: Math.max(0, MAX_SUBMITS_PER_DAY - used),
    };
  }

  /** Saves part of the form; earlier fields are kept. Not while waiting for review or once approved. */
  async saveDraft(userId: string, input: ApplicationDraft): Promise<MyApplicationDto> {
    const profile = await this.editable(userId);
    const application = { ...asDraft(profile?.application ?? null), ...input } as Prisma.InputJsonObject;
    // Editing after a rejection starts a new application (new reference at the next submit).
    const restart =
      profile?.status === 'REJECTED'
        ? { status: 'DRAFT' as const, rejectionReason: null, reviewComments: Prisma.DbNull, reference: null, submittedAt: null, reviewedAt: null }
        : {};
    await this.prisma.instructorProfile.upsert({
      where: { userId },
      update: { application, ...restart },
      create: { userId, status: 'DRAFT', application },
    });
    return this.mine(userId);
  }

  async submit(user: AuthUser, ctx: RequestContext): Promise<MyApplicationDto> {
    const profile = await this.prisma.instructorProfile.findUnique({ where: { userId: user.id } });
    if (!profile || !['DRAFT', 'CHANGES_REQUESTED'].includes(profile.status)) {
      throw new AppException(ErrorCode.APPLICATION_LOCKED, HttpStatus.CONFLICT, profile ? `Application is ${profile.status.toLowerCase()}` : 'Nothing to submit yet');
    }
    const files = await this.prisma.instructorFile.findMany({ where: { userId: user.id } });
    // Re-validate the stored draft: it may predate a schema change.
    const application = ApplicationDraftSchema.safeParse(asDraft(profile.application));
    const missing = missingForSubmit(application.success ? application.data : {}, files);
    if (missing.length) throw new AppException(ErrorCode.APPLICATION_INCOMPLETE, HttpStatus.BAD_REQUEST, 'Some required parts are missing', { missing });
    if ((await this.submitsToday(user.id)) >= MAX_SUBMITS_PER_DAY) {
      throw new AppException(ErrorCode.APPLICATION_SUBMIT_LIMIT, HttpStatus.TOO_MANY_REQUESTS, `At most ${MAX_SUBMITS_PER_DAY} submissions a day`);
    }
    const reference = profile.reference ?? (await this.newReference());
    await this.prisma.$transaction(async (tx) => {
      // The status condition makes a double click (two submits at once) succeed only once.
      const updated = await tx.instructorProfile.updateMany({
        where: { userId: user.id, status: profile.status },
        data: { status: 'PENDING', submittedAt: new Date(), reference, reviewComments: Prisma.DbNull },
      });
      if (updated.count !== 1) throw new AppException(ErrorCode.APPLICATION_LOCKED, HttpStatus.CONFLICT, 'Application already submitted');
      await this.audit.log({ actorId: user.id, action: 'instructor.application_submit', targetType: 'user', targetId: user.id, metadata: { reference }, ip: ctx.ip }, tx);
    });
    await this.mail.send(user.id, `We received your EDU application (${reference})`, ['Thanks for applying to teach on EDU. The EDU team reviews your application; you get an email like this one and a notification on EDU when they decide.'], { label: 'See your application status', path: '/teach/status' });
    return this.mine(user.id);
  }

  async uploadFile(userId: string, kind: ApplicationFileKind, file: Express.Multer.File | undefined): Promise<ApplicationFileDto> {
    if (!file?.buffer?.length) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'No file uploaded');
    const limit = FILE_LIMITS[kind];
    if (file.size > limit.maxBytes) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, `File must be ${Math.round(limit.maxBytes / 1024 / 1024)} MB or smaller`);
    const type = sniffFile(file.buffer);
    if (!allowedFor(kind, type)) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, `Use ${limit.types}`);

    const profile = await this.editable(userId);
    if (!profile) await this.prisma.instructorProfile.create({ data: { userId, status: 'DRAFT', application: {} } });
    const existing = await this.prisma.instructorFile.findMany({ where: { userId, kind }, orderBy: { createdAt: 'asc' } });
    if (limit.maxCount > 1 && existing.length >= limit.maxCount) {
      throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, `At most ${limit.maxCount} files of this kind`);
    }

    // Every upload stays private until approval: the form promises public fields are published only then.
    const key = `instructor-applications/${userId}/${kind.toLowerCase()}-${randomBytes(12).toString('hex')}.${type!.ext}`;
    await this.storage.putPrivate(key, file.buffer, type!.mime);
    const row = await this.prisma.instructorFile.create({
      // Multer hands over the name as Latin-1; browsers send UTF-8 (a Burmese or Chinese name would arrive garbled).
      data: { userId, kind, key, mime: type!.mime, size: file.size, name: safeFileName(Buffer.from(file.originalname ?? '', 'latin1').toString('utf8'), `${kind.toLowerCase()}.${type!.ext}`) },
    });
    // Single-file kinds: the new upload replaces the old one.
    if (limit.maxCount === 1) for (const old of existing) await this.removeFile(old);
    return this.fileDto(row, this.ownFileUrl(row));
  }

  /**
   * Account deletion: the application (legal name, contact, KvK/VAT) and every uploaded file go. A published
   * portfolio is taken down too; the profile row of an approved instructor stays only for their course history.
   */
  async eraseForUser(userId: string) {
    const files = await this.prisma.instructorFile.findMany({ where: { userId } });
    for (const f of files) await this.removeFile(f);
    const profile = await this.prisma.instructorProfile.findUnique({ where: { userId } });
    if (!profile) return;
    if (profile.status !== 'APPROVED') {
      await this.prisma.instructorProfile.delete({ where: { userId } });
      return;
    }
    const p = profile.portfolio as unknown as Portfolio | null;
    for (const key of [p?.photoKey, p?.portfolioFileKey]) if (key?.startsWith('portfolios/')) await this.storage.deleteObject(key);
    await this.prisma.instructorProfile.update({
      where: { userId },
      data: { application: Prisma.DbNull, reviewComments: Prisma.DbNull, portfolio: Prisma.DbNull, slug: null, publishedAt: null, headline: null, bio: null, website: null, payoutDetails: Prisma.DbNull },
    });
  }

  async deleteFile(userId: string, fileId: string) {
    const row = await this.prisma.instructorFile.findFirst({ where: { id: fileId, userId } });
    if (!row) throw AppException.notFound('File');
    await this.editable(userId);
    await this.removeFile(row);
  }

  ownFile(userId: string, fileId: string) {
    return this.stream({ id: fileId, userId });
  }

  // ---------------------------------------------------------------- admin

  async list(status: InstructorStatus): Promise<AdminApplicationListItem[]> {
    const rows = await this.prisma.instructorProfile.findMany({
      where: { status },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ submittedAt: 'asc' }, { updatedAt: 'desc' }],
      take: 200,
    });
    const categories = await this.categoryNames(rows.map((r) => asDraft(r.application).categoryId));
    return rows.map((r) => {
      const a = asDraft(r.application);
      return {
        userId: r.userId,
        name: r.user.name,
        email: r.user.email,
        status: r.status,
        reference: r.reference,
        submittedAt: r.submittedAt?.toISOString() ?? null,
        displayName: a.displayName || null,
        headline: a.headline || r.headline,
        category: (a.categoryId && categories.get(a.categoryId)) || null,
      };
    });
  }

  async detail(userId: string): Promise<AdminApplicationDetail> {
    const profile = await this.prisma.instructorProfile.findUnique({
      where: { userId },
      include: { user: { select: { id: true, name: true, email: true, phone: true, role: true, status: true } } },
    });
    if (!profile) throw AppException.notFound('Application');
    const files = await this.prisma.instructorFile.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    const application = asDraft(profile.application);
    const categories = await this.categoryNames([application.categoryId]);
    const logs = await this.prisma.auditLog.findMany({
      where: { targetType: 'user', targetId: userId, action: { startsWith: 'instructor.' } },
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      ...this.base(profile, files, (f) => `/admin/applications/${userId}/files/${f.id}`),
      application,
      user: profile.user,
      categoryName: (application.categoryId && categories.get(application.categoryId)) || null,
      portfolio: profile.slug ? await this.publicPortfolio(profile.slug, { includeInactive: true }) : null,
      history: logs.map((l) => {
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        return { action: l.action, at: l.createdAt.toISOString(), by: l.actor?.name ?? null, note: (m.note ?? m.reason ?? null) as string | null };
      }),
    };
  }

  /** Admins opening a lecturer's private documents is recorded (who looked at whose CV, when). */
  async adminFile(actor: AuthUser, userId: string, fileId: string, ctx: RequestContext) {
    const file = await this.stream({ id: fileId, userId });
    await this.audit.log({ actorId: actor.id, action: 'application_file.view', targetType: 'user', targetId: userId, metadata: { fileId }, ip: ctx.ip });
    return file;
  }

  /** Approval publishes the public fields as the portfolio and makes a learner an instructor. */
  async approve(actor: AuthUser, userId: string, note: string | undefined, ctx: RequestContext) {
    await this.target(actor, userId);
    const current = await this.pending(this.prisma, userId);
    const application = asDraft(current.application);
    // Publishing needs the lecturer's consent to the terms (commission) and to publication of the public fields.
    const agreements = (['acceptTerms', 'acceptPrivacy', 'confirmTrue'] as const).filter((k) => !application[k]);
    if (agreements.length) {
      throw new AppException(ErrorCode.APPLICATION_INCOMPLETE, HttpStatus.CONFLICT, 'The lecturer has not accepted the agreements', { missing: agreements });
    }
    // Copy the portfolio files to the public bucket now (outside the transaction; removed again if it fails).
    const published: Partial<Record<ApplicationFileKind, string>> = {};
    for (const f of await this.prisma.instructorFile.findMany({ where: { userId, kind: { in: [...PORTFOLIO_FILE_KINDS] } } })) {
      const key = `portfolios/${userId}/${f.kind.toLowerCase()}-${randomBytes(12).toString('hex')}.${f.key.split('.').pop()}`;
      try {
        await this.storage.copyPrivateToPublic(f.key, key, f.mime);
      } catch (e) {
        for (const k of Object.values(published)) await this.storage.deleteObject(k);
        if (!isMissingObject(e)) throw e;
        throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, `The ${f.kind === 'PHOTO' ? 'profile photo' : 'portfolio file'} of this application is missing. Send it back and ask the lecturer to upload it again.`);
      }
      published[f.kind] = key;
    }
    try {
      await this.publish(actor, userId, note, published, ctx);
    } catch (e) {
      for (const key of Object.values(published)) await this.storage.deleteObject(key);
      throw e;
    }
    await this.mail.send(userId, 'You are approved as an EDU instructor', ['Welcome! Your application is approved.', 'Your portfolio is now public and Studio is open: you can create your first course.'], { label: 'Open My portfolio', path: '/studio/portfolio' });
  }

  private async publish(actor: AuthUser, userId: string, note: string | undefined, published: Partial<Record<ApplicationFileKind, string>>, ctx: RequestContext) {
    await this.prisma.$transaction(async (tx) => {
      const profile = await this.pending(tx, userId);
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, avatarKey: true } });
      const portfolio = this.buildPortfolio(asDraft(profile.application), profile, user, published);
      const slug = profile.slug ?? (await this.newSlug(tx, portfolio.displayName));
      await tx.instructorProfile.update({
        where: { userId },
        data: {
          status: 'APPROVED',
          reviewedAt: new Date(),
          rejectionReason: null,
          reviewComments: Prisma.DbNull,
          portfolio: portfolio as unknown as Prisma.InputJsonObject,
          slug,
          publishedAt: new Date(),
          headline: portfolio.headline || null,
          bio: portfolio.bio || null,
          website: portfolio.website || null,
        },
      });
      // Admins keep their role; learners become instructors.
      await tx.user.updateMany({ where: { id: userId, role: 'LEARNER' }, data: { role: 'INSTRUCTOR' } });
      await this.audit.log({ actorId: actor.id, action: 'instructor.approve', targetType: 'user', targetId: userId, metadata: note ? { note } : undefined, ip: ctx.ip }, tx);
      await this.notifications.notify(userId, 'INSTRUCTOR_APPLICATION', 'You are approved as an instructor', 'Your portfolio is published and Studio is open. Create your first course.', { slug }, tx);
    });
  }

  async requestChanges(actor: AuthUser, userId: string, input: { comments: Record<string, string>; note?: string }, ctx: RequestContext) {
    await this.target(actor, userId);
    const reviewComments = { ...input.comments, ...(input.note && { _general: input.note }) };
    await this.prisma.$transaction(async (tx) => {
      await this.pending(tx, userId);
      await tx.instructorProfile.update({ where: { userId }, data: { status: 'CHANGES_REQUESTED', reviewedAt: new Date(), reviewComments } });
      await this.audit.log({ actorId: actor.id, action: 'instructor.request_changes', targetType: 'user', targetId: userId, metadata: { comments: input.comments, note: input.note ?? null }, ip: ctx.ip }, tx);
      const n = Object.keys(input.comments).length;
      await this.notifications.notify(userId, 'INSTRUCTOR_APPLICATION', 'Your application needs changes', `The EDU team left ${n} comment${n === 1 ? '' : 's'}. Fix them and submit again.`, undefined, tx);
    });
    const n = Object.keys(input.comments).length;
    await this.mail.send(userId, 'Your EDU application needs changes', [`The EDU team looked at your application and left ${n} comment${n === 1 ? '' : 's'}.`, 'You see each comment at its field. Fix them and submit again.'], { label: 'See the comments', path: '/teach/status' });
  }

  async reject(actor: AuthUser, userId: string, reason: string, ctx: RequestContext) {
    await this.target(actor, userId);
    await this.prisma.$transaction(async (tx) => {
      await this.pending(tx, userId);
      await tx.instructorProfile.update({ where: { userId }, data: { status: 'REJECTED', reviewedAt: new Date(), rejectionReason: reason } });
      await this.audit.log({ actorId: actor.id, action: 'instructor.reject', targetType: 'user', targetId: userId, metadata: { reason }, ip: ctx.ip }, tx);
      await this.notifications.notify(userId, 'INSTRUCTOR_APPLICATION', 'Your application was not approved', reason, undefined, tx);
    });
    await this.mail.send(userId, 'Your EDU application was not approved', ['Your application to teach on EDU was not approved.', `Reason: ${reason}`, 'You can change your application and apply again.'], { label: 'See your application', path: '/teach/status' });
  }

  /** Change requests: the team edits the published portfolio. */
  async editPortfolio(actor: AuthUser, userId: string, input: PortfolioEditInput, ctx: RequestContext) {
    await this.target(actor, userId);
    const profile = await this.prisma.instructorProfile.findUnique({ where: { userId } });
    if (!profile || profile.status !== 'APPROVED' || !profile.portfolio) {
      throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, 'Only a published portfolio can be edited');
    }
    const portfolio = { ...(profile.portfolio as unknown as Portfolio), ...input } as Portfolio;
    await this.prisma.$transaction(async (tx) => {
      await tx.instructorProfile.update({
        where: { userId },
        data: { portfolio: portfolio as unknown as Prisma.InputJsonObject, headline: portfolio.headline || null, bio: portfolio.bio || null, website: portfolio.website || null },
      });
      await this.audit.log({ actorId: actor.id, action: 'instructor.portfolio_edit', targetType: 'user', targetId: userId, metadata: { fields: Object.keys(input) }, ip: ctx.ip }, tx);
    });
  }

  // --------------------------------------------------------------- public

  async publicPortfolio(slug: string, opts: { includeInactive?: boolean } = {}): Promise<PublicPortfolioDto> {
    const profile = await this.prisma.instructorProfile.findUnique({ where: { slug }, include: { user: { select: { id: true, status: true } } } });
    if (!profile || !profile.portfolio || (!opts.includeInactive && (profile.status !== 'APPROVED' || profile.user.status !== 'ACTIVE'))) {
      throw AppException.notFound('Instructor');
    }
    const p = profile.portfolio as unknown as Portfolio;
    const [categories, courses] = await Promise.all([
      this.categoryNames([p.categoryId ?? undefined]),
      this.prisma.course.findMany({
        where: { instructorId: profile.userId, status: 'PUBLISHED', deletedAt: null },
        select: { slug: true, title: true },
        orderBy: { publishedAt: 'desc' },
        take: 50,
      }),
    ]);
    const links = [
      ...(p.website ? [{ label: 'Website', url: p.website }] : []),
      ...(p.linkedin ? [{ label: 'LinkedIn', url: p.linkedin }] : []),
      ...(p.portfolioLinks ?? []).map((url) => ({ label: 'Portfolio', url })),
    ];
    return {
      slug,
      name: p.displayName,
      photoUrl: this.storage.publicUrl(p.photoKey),
      headline: p.headline,
      bio: p.bio,
      category: p.categoryId && categories.get(p.categoryId) ? { id: p.categoryId, name: categories.get(p.categoryId)! } : null,
      teachLanguage: p.teachLanguage,
      languages: p.languages ?? [],
      years: p.years ?? null,
      currentRole: p.currentRole ?? '',
      experience: p.experience ?? [],
      degree: p.degree ?? '',
      institution: p.institution ?? '',
      certifications: (p.certifications ?? '').split('\n').map((x) => x.trim()).filter(Boolean),
      expertise: p.expertise ?? [],
      links,
      portfolioFileUrl: this.storage.publicUrl(p.portfolioFileKey),
      courses,
      publishedAt: profile.publishedAt?.toISOString() ?? null,
    };
  }

  // -------------------------------------------------------------- helpers

  /** Deletes a file row and its object (used by replace, delete and the 4-week cleanup). */
  async removeFile(row: InstructorFile, tx: Tx = this.prisma) {
    await tx.instructorFile.delete({ where: { id: row.id } }).catch(() => undefined);
    await this.storage.deletePrivate(row.key);
  }

  private base(profile: InstructorProfile | null, files: InstructorFile[], url: (f: InstructorFile) => string) {
    return {
      status: profile?.status ?? null,
      reference: profile?.reference ?? null,
      submittedAt: profile?.submittedAt?.toISOString() ?? null,
      reviewedAt: profile?.reviewedAt?.toISOString() ?? null,
      files: files.map((f) => this.fileDto(f, url(f))),
      comments: (profile?.reviewComments as Record<string, string> | null) ?? null,
      rejectionReason: profile?.status === 'REJECTED' ? profile.rejectionReason : null,
      slug: profile?.slug ?? null,
      publishedAt: profile?.publishedAt?.toISOString() ?? null,
    };
  }

  private fileDto(f: InstructorFile, url: string): ApplicationFileDto {
    return { id: f.id, kind: f.kind, name: f.name, size: f.size, mime: f.mime, url };
  }

  private ownFileUrl(f: InstructorFile) {
    return `/me/instructor-application/files/${f.id}`;
  }

  private async stream(where: { id: string; userId: string }) {
    const row = await this.prisma.instructorFile.findFirst({ where });
    if (!row) throw AppException.notFound('File');
    const body = await this.storage.getPrivate(row.key).catch((e: unknown) => {
      if (isMissingObject(e)) throw AppException.notFound('File');
      throw e;
    });
    // Header values must be ASCII: an ASCII fallback plus the real name encoded (RFC 6266 / 5987).
    const ascii = row.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '');
    return new StreamableFile(body, { type: row.mime, disposition: `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.name)}` });
  }

  /** The profile if it may still be edited (none yet is fine). */
  private async editable(userId: string) {
    const profile = await this.prisma.instructorProfile.findUnique({ where: { userId } });
    if (profile && !EDITABLE.includes(profile.status)) {
      throw new AppException(ErrorCode.APPLICATION_LOCKED, HttpStatus.CONFLICT, profile.status === 'PENDING' ? 'Your application is being reviewed' : 'Your application is approved');
    }
    return profile;
  }

  private async pending(tx: Tx, userId: string) {
    const profile = await tx.instructorProfile.findUnique({ where: { userId } });
    if (!profile || profile.status !== 'PENDING') {
      throw new AppException(ErrorCode.INSTRUCTOR_APPLICATION_NOT_PENDING, HttpStatus.CONFLICT, 'No application waiting for review');
    }
    return profile;
  }

  private async target(actor: AuthUser, userId: string) {
    if (actor.id === userId) throw new AppException(ErrorCode.CANNOT_MODIFY_SELF, HttpStatus.BAD_REQUEST, 'Admins cannot review their own application');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (!user || user.status === 'DELETED') throw AppException.notFound('User');
  }

  private async submitsToday(userId: string) {
    return this.prisma.auditLog.count({ where: { actorId: userId, action: 'instructor.application_submit', createdAt: { gt: new Date(Date.now() - DAY) } } });
  }

  private async newReference() {
    for (let i = 0; i < 10; i++) {
      const ref = `APP-${randomInt(100000, 1000000)}`;
      if (!(await this.prisma.instructorProfile.findUnique({ where: { reference: ref }, select: { id: true } }))) return ref;
    }
    throw new AppException(ErrorCode.TRY_AGAIN, HttpStatus.SERVICE_UNAVAILABLE, 'Please try again');
  }

  private async newSlug(tx: Tx, name: string) {
    const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'instructor';
    for (let i = 0; i < 10; i++) {
      const slug = i === 0 ? base : `${base}-${randomBytes(2).toString('hex')}`;
      if (!(await tx.instructorProfile.findUnique({ where: { slug }, select: { id: true } }))) return slug;
    }
    return `${base}-${randomBytes(6).toString('hex')}`;
  }

  private buildPortfolio(a: ApplicationDraft, profile: InstructorProfile, user: { name: string; avatarKey: string | null }, published: Partial<Record<ApplicationFileKind, string>>): Portfolio {
    const file = (k: ApplicationFileKind) => published[k] ?? null;
    return {
      displayName: a.displayName || user.name,
      photoKey: file('PHOTO') ?? user.avatarKey,
      headline: a.headline || profile.headline || '',
      bio: a.bio || profile.bio || '',
      categoryId: a.categoryId || null,
      teachLanguage: a.teachLanguage ?? null,
      languages: a.languages ?? [],
      years: a.years ?? null,
      currentRole: a.currentRole ?? '',
      experience: a.experience ?? [],
      degree: a.degree ?? '',
      institution: a.institution ?? '',
      certifications: a.certifications ?? '',
      expertise: a.expertise ?? [],
      website: a.website || profile.website || '',
      linkedin: a.linkedin ?? '',
      portfolioLinks: a.portfolioMode === 'FILE' ? [] : (a.portfolioLinks ?? []),
      portfolioFileKey: a.portfolioMode === 'FILE' ? file('PORTFOLIO') : null,
    };
  }

  private async categoryNames(ids: (string | undefined | null)[]) {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length) return new Map<string, string>();
    const rows = await this.prisma.category.findMany({ where: { id: { in: wanted } }, select: { id: true, nameEn: true } });
    return new Map(rows.map((r) => [r.id, r.nameEn]));
  }
}
