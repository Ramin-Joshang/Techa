import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import Busboy from 'busboy';
import { Request } from 'express';
import { QaUploadImageResponseDto, StorageKeySchema } from '@techa/shared';
import { BadRequestError } from '../../core/errors/app-error';
import { localMediaStorage } from '../admin/media/media-storage.service';
import { mediaGridFsStorage } from '../admin/media/media-gridfs.service';
import {
  FORBIDDEN_MIME_OR_EXT,
  sanitizeOriginalFilename,
  verifyMagicBytes,
} from '../admin/media/media-validation';

export const QA_IMAGE_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

interface AllowedQaImageSpec {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extensions: readonly string[];
  canonicalExt: 'jpg' | 'png' | 'webp';
}

const ALLOWED_QA_IMAGE_SPECS: readonly AllowedQaImageSpec[] = [
  { mimeType: 'image/jpeg', extensions: ['.jpg', '.jpeg'], canonicalExt: 'jpg' },
  { mimeType: 'image/png', extensions: ['.png'], canonicalExt: 'png' },
  { mimeType: 'image/webp', extensions: ['.webp'], canonicalExt: 'webp' },
];

export function buildPublicQaImageUrl(storageKey: string): string {
  return `/api/v1/public/qa-images/${storageKey}`;
}

export function resolveQaImageMimeByExt(
  storageKey: string
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const ext = path.extname(storageKey).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return null;
}

export function resolveAllowedQaImageSpec(
  claimedMimeType: string,
  ext: string
): AllowedQaImageSpec | null {
  const normalizedMime = (claimedMimeType || '').split(';')[0].trim().toLowerCase();
  const byMime = ALLOWED_QA_IMAGE_SPECS.find((s) => s.mimeType === normalizedMime);
  if (byMime) return byMime;

  if (
    (!normalizedMime ||
      normalizedMime === 'application/octet-stream' ||
      normalizedMime === 'binary/octet-stream') &&
    ext
  ) {
    return ALLOWED_QA_IMAGE_SPECS.find((s) => s.extensions.includes(ext)) || null;
  }

  return null;
}

export class QaImageStorageService {
  /**
   * Streams and validates a single Q&A screenshot upload from multipart/form-data.
   * Security controls:
   * - Strictly allows ONLY jpg/jpeg, png, webp (blocks svg, html, gif, scripts, executables)
   * - Hard 2MB streaming byte limit
   * - Magic Bytes verification against claimed MIME type
   * - Random UUID filename inside `qa-images/YYYY/MM/<uuid>.<ext>` confined to storage root
   * - Dual persistence: local disk + MongoDB GridFS backup
   */
  public async storeFromMultipartRequest(req: Request): Promise<QaUploadImageResponseDto> {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new BadRequestError('درخواست بارگذاری تصویر باید از نوع multipart/form-data باشد');
    }

    const stored = await new Promise<{
      storageKey: string;
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      sizeBytes: number;
      checksumSha256: string;
    }>((resolve, reject) => {
      let filePromise: Promise<{
        storageKey: string;
        mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
        sizeBytes: number;
        checksumSha256: string;
      }> | null = null;
      let fileCount = 0;
      let settled = false;

      const failOnce = (err: unknown) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      let bb: ReturnType<typeof Busboy>;
      try {
        bb = Busboy({
          headers: req.headers,
          limits: {
            files: 1,
            fields: 5,
            fieldSize: 1024,
          },
        });
      } catch (err) {
        return failOnce(new BadRequestError('هدر multipart/form-data نامعتبر است', err));
      }

      bb.on('file', (_fieldname: string, fileStream, info) => {
        fileCount += 1;
        if (fileCount > 1) {
          fileStream.resume();
          return;
        }

        filePromise = this.storeImageStream(
          fileStream,
          info.filename || 'qa-screenshot',
          info.mimeType || 'application/octet-stream'
        );
        filePromise.catch((err) => failOnce(err));
      });

      bb.on('filesLimit', () => {
        failOnce(new BadRequestError('در هر درخواست فقط یک تصویر قابل بارگذاری است'));
      });

      bb.on('error', (err) => {
        failOnce(new BadRequestError('خطا در پردازش جریان بارگذاری تصویر', err));
      });

      bb.on('finish', async () => {
        if (settled) return;
        if (!filePromise) {
          return failOnce(new BadRequestError('هیچ تصویری برای بارگذاری ارسال نشده است'));
        }
        try {
          const result = await filePromise;
          settled = true;
          resolve(result);
        } catch (err) {
          failOnce(err);
        }
      });

      req.pipe(bb);
    });

    try {
      const diskPath = localMediaStorage.resolveSafePath(stored.storageKey);
      await mediaGridFsStorage.saveFromFile({
        storageKey: stored.storageKey,
        filePath: diskPath,
        metadata: {
          mimeType: stored.mimeType,
          mediaType: 'image',
          category: 'qa_attachment',
          checksumSha256: stored.checksumSha256,
        },
      });
    } catch {
      // Disk copy already exists; GridFS fallback is best-effort if DB unavailable in unit tests
    }

    return {
      url: buildPublicQaImageUrl(stored.storageKey),
      storageKey: stored.storageKey,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
    };
  }

  private async storeImageStream(
    fileStream: NodeJS.ReadableStream,
    originalFileName: string,
    claimedMimeType: string
  ): Promise<{
    storageKey: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    sizeBytes: number;
    checksumSha256: string;
  }> {
    const cleanOriginal = sanitizeOriginalFilename(originalFileName);
    const ext = path.extname(cleanOriginal).toLowerCase();

    if (ext && FORBIDDEN_MIME_OR_EXT.has(ext)) {
      fileStream.resume();
      throw new BadRequestError(
        'فرمت فایل ارسالی از نظر امنیتی مجاز نیست (فقط JPG، PNG و WebP مجاز است)'
      );
    }

    const spec = resolveAllowedQaImageSpec(claimedMimeType, ext);
    if (!spec) {
      fileStream.resume();
      throw new BadRequestError(
        'فرمت تصویر مجاز نیست. فقط فرمت‌های JPG، PNG و WebP پشتیبانی می‌شوند.'
      );
    }

    if (ext && !spec.extensions.includes(ext)) {
      fileStream.resume();
      throw new BadRequestError('پسوند تصویر با نوع محتوای فایل همخوانی ندارد.');
    }

    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const storageKey = `qa-images/${year}/${month}/${crypto.randomUUID()}.${spec.canonicalExt}`;
    const finalPath = localMediaStorage.resolveSafePath(storageKey);
    const tempPath = `${finalPath}.tmp-${crypto.randomUUID()}`;

    await fsp.mkdir(path.dirname(finalPath), { recursive: true });

    const hash = crypto.createHash('sha256');
    const headerChunks: Buffer[] = [];
    let headerBytes = 0;
    let totalBytes = 0;
    let aborted = false;

    const writeStream = fs.createWriteStream(tempPath, { flags: 'wx' });

    const cleanupTemp = async () => {
      try {
        await fsp.unlink(tempPath);
      } catch {
        // ignore
      }
    };

    try {
      await new Promise<void>((resolve, reject) => {
        const fail = (err: Error) => {
          if (aborted) return;
          aborted = true;
          if ('destroy' in fileStream && typeof fileStream.destroy === 'function') {
            fileStream.destroy();
          }
          writeStream.destroy();
          reject(err);
        };

        fileStream.on('data', (chunk: Buffer) => {
          if (aborted) return;
          totalBytes += chunk.length;
          if (totalBytes > QA_IMAGE_MAX_BYTES) {
            fail(new BadRequestError('حجم تصویر پیوست نمی‌تواند بیش از ۲ مگابایت باشد'));
            return;
          }

          if (headerBytes < 16) {
            const take = chunk.subarray(0, 16 - headerBytes);
            headerChunks.push(take);
            headerBytes += take.length;
          }

          hash.update(chunk);

          if (!writeStream.write(chunk)) {
            fileStream.pause();
            writeStream.once('drain', () => {
              if (!aborted) fileStream.resume();
            });
          }
        });

        fileStream.on('error', (err) => fail(err));
        writeStream.on('error', (err) => fail(err));

        fileStream.on('end', () => {
          if (aborted) return;
          writeStream.end(() => resolve());
        });
      });

      if (totalBytes === 0) {
        await cleanupTemp();
        throw new BadRequestError('فایل تصویر ارسالی خالی است');
      }

      const headerBuffer = Buffer.concat(headerChunks);
      if (!verifyMagicBytes(headerBuffer, spec.mimeType)) {
        await cleanupTemp();
        throw new BadRequestError('محتوای واقعی فایل تصویر معتبر نیست (عدم تطابق Magic Bytes)');
      }

      await fsp.rename(tempPath, finalPath);

      return {
        storageKey,
        mimeType: spec.mimeType,
        sizeBytes: totalBytes,
        checksumSha256: hash.digest('hex'),
      };
    } catch (err) {
      await cleanupTemp();
      throw err;
    }
  }

  /**
   * Safely deletes a Q&A image from disk and GridFS only if confined under `qa-images/`.
   */
  public async deleteQaImageSafely(storageKey?: string | null): Promise<void> {
    if (!storageKey || !storageKey.startsWith('qa-images/')) {
      return;
    }
    const parsed = StorageKeySchema.safeParse(storageKey);
    if (!parsed.success) {
      return;
    }
    try {
      await localMediaStorage.deleteFile(parsed.data);
    } catch {
      // Ignore missing file on disk
    }
    await mediaGridFsStorage.deleteByStorageKey(parsed.data);
  }
}

export const qaImageStorageService = new QaImageStorageService();
