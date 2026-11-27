import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { ENV, type Env } from '../../config/env';

/**
 * S3-compatible object storage (Cloudflare R2 in production, MinIO locally). Two buckets: the public one
 * (avatars, thumbnails, portfolio photos) is read straight from the CDN; the private one is only ever read
 * through the API, which checks who is asking.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    });
  }

  async putObject(key: string, body: Buffer, contentType: string, cacheControl?: string) {
    await this.s3.send(
      new PutObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }),
    );
  }

  /** Best-effort delete: a leftover object is not worth failing a request over. */
  async deleteObject(key: string) {
    try {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }));
    } catch (e) {
      this.logger.warn(`Failed to delete ${key}: ${(e as Error).message}`);
    }
  }

  publicUrl(key: string | null | undefined): string | null {
    return key ? `${this.env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}` : null;
  }

  async putPrivate(key: string, body: Buffer, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.env.S3_PRIVATE_BUCKET, Key: key, Body: body, ContentType: contentType }));
  }

  async getPrivate(key: string): Promise<Readable> {
    const res = await this.s3.send(new GetObjectCommand({ Bucket: this.env.S3_PRIVATE_BUCKET, Key: key }));
    return res.Body as Readable;
  }

  /** Publishes a private object under a new public key (e.g. a portfolio photo at approval). */
  async copyPrivateToPublic(privateKey: string, publicKey: string, contentType: string) {
    const chunks: Buffer[] = [];
    for await (const c of await this.getPrivate(privateKey)) chunks.push(Buffer.from(c as Uint8Array));
    await this.putObject(publicKey, Buffer.concat(chunks), contentType, 'public, max-age=31536000, immutable');
  }

  /** Best-effort, like deleteObject. */
  async deletePrivate(key: string) {
    try {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_PRIVATE_BUCKET, Key: key }));
    } catch (e) {
      this.logger.warn(`Failed to delete private ${key}: ${(e as Error).message}`);
    }
  }
}
