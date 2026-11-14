import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';

/**
 * S3-compatible object storage (Cloudflare R2 in production, MinIO locally).
 * Phase 1 only needs public objects (avatars). Signed/private URLs for videos
 * and PDFs are added in Phase 3.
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
}
