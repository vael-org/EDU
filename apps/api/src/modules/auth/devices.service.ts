import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Device } from '@prisma/client';
import { DeviceDto, DeviceInfo, DeviceLimitDetails, ErrorCode } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import { ENV, type Env } from '../../config/env';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { decideDeviceAdmission } from './policies/device-policy';

const toDto = (d: Device): Omit<DeviceDto, 'current'> => ({
  id: d.id,
  platform: d.platform,
  name: d.name,
  appVersion: d.appVersion,
  lastSeenAt: d.lastSeenAt.toISOString(),
  createdAt: d.createdAt.toISOString(),
});

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Registers the device for a login, enforcing MAX_ACTIVE_DEVICES.
   * Must run inside a transaction; the user row is locked so two simultaneous
   * logins can't both take the last slot.
   */
  async admit(tx: Tx, userId: string, info: DeviceInfo, ip: string | null, replaceDeviceId?: string): Promise<Device> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const active = await tx.device.findMany({ where: { userId, revokedAt: null }, orderBy: { lastSeenAt: 'desc' } });
    const decision = decideDeviceAdmission(active, info.deviceKey, this.env.MAX_ACTIVE_DEVICES, replaceDeviceId);

    if (decision.kind === 'limit') {
      const details: DeviceLimitDetails = { maxDevices: this.env.MAX_ACTIVE_DEVICES, devices: active.map(toDto) };
      throw new AppException(ErrorCode.DEVICE_LIMIT_REACHED, HttpStatus.CONFLICT, 'Device limit reached', details);
    }
    if (decision.kind === 'replace') await this.revokeDevice(tx, decision.revokeDeviceId);

    const now = new Date();
    const fields = { platform: info.platform, name: info.name ?? null, appVersion: info.appVersion ?? null, lastSeenAt: now, lastIp: ip };
    return tx.device.upsert({
      where: { userId_deviceKey: { userId, deviceKey: info.deviceKey } },
      update: { ...fields, revokedAt: null },
      create: { userId, deviceKey: info.deviceKey, ...fields },
    });
  }

  async list(userId: string, currentDeviceId: string): Promise<DeviceDto[]> {
    const devices = await this.prisma.device.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastSeenAt: 'desc' },
    });
    return devices.map((d) => ({ ...toDto(d), current: d.id === currentDeviceId }));
  }

  /** Signs a device out: its sessions die and its slot is freed. */
  async revokeDevice(tx: Tx, deviceId: string) {
    const now = new Date();
    await tx.device.update({ where: { id: deviceId }, data: { revokedAt: now, pushToken: null } });
    await tx.session.updateMany({ where: { deviceId, revokedAt: null }, data: { revokedAt: now } });
  }

  async revokeOwnDevice(userId: string, deviceId: string) {
    const device = await this.prisma.device.findFirst({ where: { id: deviceId, userId, revokedAt: null } });
    if (!device) throw AppException.notFound('Device');
    await this.prisma.$transaction((tx) => this.revokeDevice(tx, deviceId));
  }

  async revokeAllForUser(tx: Tx, userId: string, opts: { exceptDeviceId?: string } = {}) {
    const now = new Date();
    const deviceFilter = opts.exceptDeviceId ? { id: { not: opts.exceptDeviceId } } : {};
    await tx.device.updateMany({
      where: { userId, revokedAt: null, ...deviceFilter },
      data: { revokedAt: now, pushToken: null },
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null, ...(opts.exceptDeviceId && { deviceId: { not: opts.exceptDeviceId } }) },
      data: { revokedAt: now },
    });
  }

  async updateCurrent(deviceId: string, data: { pushToken?: string | null; appVersion?: string }) {
    await this.prisma.device.update({ where: { id: deviceId }, data: { ...data, lastSeenAt: new Date() } });
  }
}
