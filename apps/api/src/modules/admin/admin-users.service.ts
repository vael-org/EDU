import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import { ErrorCode, Paginated, UserDto } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DevicesService } from '../auth/devices.service';
import { OtpService } from '../auth/otp.service';
import { UserPresenter, userWithProfile } from '../auth/user.presenter';

export interface AdminUserListItem extends UserDto {
  status: string;
  suspendedUntil: string | null;
  lastLoginAt: string | null;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UserPresenter,
    private readonly devices: DevicesService,
    private readonly otp: OtpService,
    private readonly audit: AuditService,
  ) {}

  async list(q: { page: number; pageSize: number; q?: string; role?: Role; status?: Prisma.UserWhereInput['status'] }): Promise<Paginated<AdminUserListItem>> {
    const where: Prisma.UserWhereInput = {
      ...(q.role && { role: q.role }),
      ...(q.status && { status: q.status }),
      ...(q.q && {
        OR: [
          { email: { contains: q.q, mode: 'insensitive' } },
          { phone: { contains: q.q } },
          { name: { contains: q.q, mode: 'insensitive' } },
        ],
      }),
    };
    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: userWithProfile,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: users.map((u) => ({
        ...this.presenter.toDto(u),
        status: u.status,
        suspendedUntil: u.suspendedUntil?.toISOString() ?? null,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      })),
    };
  }

  async detail(id: string) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      include: {
        instructorProfile: true,
        devices: { where: { revokedAt: null }, orderBy: { lastSeenAt: 'desc' } },
        identities: { select: { provider: true, createdAt: true } },
        _count: { select: { enrollments: true, orders: true, coursesTaught: true } },
      },
    });
    if (!u) throw AppException.notFound('User');
    return {
      ...this.presenter.toDto(u),
      status: u.status,
      statusReason: u.statusReason,
      suspendedUntil: u.suspendedUntil?.toISOString() ?? null,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      instructorProfile: u.instructorProfile,
      identities: u.identities,
      devices: u.devices.map((d) => ({ id: d.id, platform: d.platform, name: d.name, lastSeenAt: d.lastSeenAt, lastIp: d.lastIp })),
      counts: u._count,
    };
  }

  ban(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    return this.changeStatus(actor, id, ctx, 'user.ban', { status: 'BANNED', statusReason: reason, suspendedUntil: null }, { reason });
  }

  suspend(actor: AuthUser, id: string, until: Date, reason: string, ctx: RequestContext) {
    return this.changeStatus(actor, id, ctx, 'user.suspend', { status: 'SUSPENDED', statusReason: reason, suspendedUntil: until }, { reason, until: until.toISOString() });
  }

  restore(actor: AuthUser, id: string, ctx: RequestContext) {
    return this.changeStatus(actor, id, ctx, 'user.restore', { status: 'ACTIVE', statusReason: null, suspendedUntil: null });
  }

  async changeRole(actor: AuthUser, id: string, role: Role, ctx: RequestContext) {
    const target = await this.getTarget(actor, id);
    if (target.role === role) return this.detail(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { role } });
      // Promoting to instructor directly also approves their profile.
      if (role === 'INSTRUCTOR') {
        await tx.instructorProfile.upsert({
          where: { userId: id },
          update: { status: 'APPROVED', reviewedAt: new Date(), rejectionReason: null },
          create: { userId: id, status: 'APPROVED', reviewedAt: new Date() },
        });
      }
      await this.audit.log({ actorId: actor.id, action: 'user.change_role', targetType: 'user', targetId: id, metadata: { from: target.role, to: role }, ip: ctx.ip }, tx);
    });
    return this.detail(id);
  }

  /**
   * resetUserPassword: clears the password, signs out everywhere, and sends the user a
   * reset code to their verified email/phone. Admins never see or choose the new password.
   */
  async resetPassword(actor: AuthUser, id: string, ctx: RequestContext) {
    const target = await this.getTarget(actor, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { passwordHash: null, tokenVersion: { increment: 1 } } });
      await this.devices.revokeAllForUser(tx, id);
      await this.audit.log({ actorId: actor.id, action: 'user.reset_password', targetType: 'user', targetId: id, ip: ctx.ip }, tx);
    });
    const contact =
      target.email && target.emailVerifiedAt ? ({ type: 'email', value: target.email } as const)
      : target.phone && target.phoneVerifiedAt ? ({ type: 'phone', value: target.phone } as const)
      : null;
    if (contact) {
      await this.otp.send(contact, 'RESET_PASSWORD', target.locale, ctx.ip).catch(() => undefined);
    }
    return { resetCodeSent: !!contact };
  }

  async approveInstructor(actor: AuthUser, id: string, ctx: RequestContext) {
    await this.getTarget(actor, id);
    await this.prisma.$transaction(async (tx) => {
      const profile = await tx.instructorProfile.findUnique({ where: { userId: id } });
      if (!profile || profile.status !== 'PENDING') {
        throw new AppException(ErrorCode.INSTRUCTOR_APPLICATION_NOT_PENDING, HttpStatus.CONFLICT, 'No pending instructor application');
      }
      await tx.instructorProfile.update({ where: { userId: id }, data: { status: 'APPROVED', reviewedAt: new Date(), rejectionReason: null } });
      // Admins keep their role; learners become instructors.
      await tx.user.updateMany({ where: { id, role: 'LEARNER' }, data: { role: 'INSTRUCTOR' } });
      await this.audit.log({ actorId: actor.id, action: 'instructor.approve', targetType: 'user', targetId: id, ip: ctx.ip }, tx);
    });
    return this.detail(id);
  }

  async rejectInstructor(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    await this.getTarget(actor, id);
    await this.prisma.$transaction(async (tx) => {
      const profile = await tx.instructorProfile.findUnique({ where: { userId: id } });
      if (!profile || profile.status !== 'PENDING') {
        throw new AppException(ErrorCode.INSTRUCTOR_APPLICATION_NOT_PENDING, HttpStatus.CONFLICT, 'No pending instructor application');
      }
      await tx.instructorProfile.update({ where: { userId: id }, data: { status: 'REJECTED', reviewedAt: new Date(), rejectionReason: reason } });
      await this.audit.log({ actorId: actor.id, action: 'instructor.reject', targetType: 'user', targetId: id, metadata: { reason }, ip: ctx.ip }, tx);
    });
    return this.detail(id);
  }

  // ----------------------------------------------------------------------

  private async getTarget(actor: AuthUser, id: string) {
    if (actor.id === id) {
      throw new AppException(ErrorCode.CANNOT_MODIFY_SELF, HttpStatus.BAD_REQUEST, 'Admins cannot change their own account here');
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.status === 'DELETED') throw AppException.notFound('User');
    return user;
  }

  private async changeStatus(
    actor: AuthUser,
    id: string,
    ctx: RequestContext,
    action: string,
    data: Prisma.UserUpdateInput,
    metadata?: Prisma.InputJsonValue,
  ) {
    await this.getTarget(actor, id);
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.user.update({ where: { id }, data });
      if (data.status !== 'ACTIVE') await this.devices.revokeAllForUser(tx, id);
      await this.audit.log({ actorId: actor.id, action, targetType: 'user', targetId: id, metadata, ip: ctx.ip }, tx);
    });
    return this.detail(id);
  }
}
