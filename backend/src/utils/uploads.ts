import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { badRequest } from './appError.js';

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

if (env.UPLOAD_STORAGE === 'cloudinary') {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const r2Client =
  env.UPLOAD_STORAGE === 'r2'
    ? new S3Client({
        endpoint: env.R2_ENDPOINT,
        region: 'auto',
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID!,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
        },
      })
    : null;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const RECEIPT_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

function hasValidMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 5) return false;

  if (ext === 'pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (buf.length < 12) return false;

  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }

  if (ext === 'png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }

  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

function getSafeStorageKey(key: string): string | null {
  const normalized = path.posix.normalize(key.replace(/\\/g, '/'));

  if (
    !normalized ||
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.startsWith('/')
  ) {
    return null;
  }

  return normalized;
}

async function uploadToCloudinary(
  buffer: Buffer,
  folder: string,
  resourceType: 'image' | 'raw',
  publicId: string
): Promise<{ secureUrl: string; publicId: string }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result) {
          reject(new Error('Cloudinary returned no upload result'));
          return;
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
}

async function storeUpload(
  storageKey: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  if (r2Client) {
    await r2Client.send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: storageKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return;
  }

  const fullFilePath = path.join(UPLOADS_ROOT, ...storageKey.split('/'));

  await mkdir(path.dirname(fullFilePath), { recursive: true });
  await writeFile(fullFilePath, buffer);
}

/**
 * Saves a receipt image or PDF and returns its URL and metadata.
 */
export async function saveReceiptDataUrl(
  dataUrl: string,
  originalFileName?: string | null
): Promise<{
  receiptUrl: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
}> {
  const match =
    /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      dataUrl.trim()
    );

  if (!match) {
    throw badRequest(
      'Unsupported receipt format. Please upload a JPEG, PNG, WebP image, or PDF document.'
    );
  }

  const mime = match[1].toLowerCase();
  const ext = RECEIPT_MIME_TO_EXT[mime];

  if (!ext) {
    throw badRequest('Unsupported receipt MIME type');
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw badRequest('Receipt file must be between 1 byte and 5 MB');
  }

  if (!hasValidMagicBytes(buffer, ext)) {
    throw badRequest(
      'Uploaded receipt file contents do not match the declared file format'
    );
  }

  const monthFolder = new Date().toISOString().slice(0, 7);
  const fileName = `${randomUUID()}.${ext}`;

  let receiptUrl: string;
  let storageKey: string;

  if (env.UPLOAD_STORAGE === 'cloudinary') {
    const resourceType = ext === 'pdf' ? 'raw' : 'image';

    const uploaded = await uploadToCloudinary(
      buffer,
      `agfms/receipts/${monthFolder}`,
      resourceType,
      fileName
    );

    receiptUrl = uploaded.secureUrl;
    storageKey = `cloudinary:${resourceType}:${uploaded.publicId}`;
  } else {
    const relativePath = path.posix.join(
      'receipts',
      monthFolder,
      fileName
    );

    await storeUpload(relativePath, buffer, mime);

    receiptUrl = `/uploads/${relativePath}`;
    storageKey = relativePath;
  }

  const safeDisplayName = originalFileName
    ? path.basename(originalFileName)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 120)
    : `receipt.${ext}`;

  return {
    receiptUrl,
    storageKey,
    fileName: safeDisplayName || `receipt.${ext}`,
    mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
  };
}

/**
 * Saves a goat photo and returns its public URL and storage key.
 */
export async function saveGoatPhotoDataUrl(
  goatKey: string,
  dataUrl: string
): Promise<{ photoUrl: string; storageKey: string }> {
  const match =
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      dataUrl.trim()
    );

  if (!match) {
    throw badRequest(
      'Unsupported image format. Please upload a JPEG, PNG, or WebP image.'
    );
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];

  if (!ext) {
    throw badRequest('Unsupported image MIME type');
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw badRequest('Image file must be between 1 byte and 5 MB');
  }

  if (!hasValidMagicBytes(buffer, ext)) {
    throw badRequest(
      'Uploaded file contents do not match the declared image format'
    );
  }

  const safeFolder = goatKey.replace(/[^a-zA-Z0-9_-]/g, '');

  if (!safeFolder) {
    throw badRequest('Invalid goat folder key');
  }

  const fileName = `${randomUUID()}.${ext}`;

  if (env.UPLOAD_STORAGE === 'cloudinary') {
    const uploaded = await uploadToCloudinary(
      buffer,
      `agfms/goats/${safeFolder}`,
      'image',
      fileName
    );

    return {
      photoUrl: uploaded.secureUrl,
      storageKey: `cloudinary:image:${uploaded.publicId}`,
    };
  }

  const relativePath = path.posix.join(
    'goats',
    safeFolder,
    fileName
  );

  await storeUpload(relativePath, buffer, mime);

  return {
    photoUrl: `/uploads/${relativePath}`,
    storageKey: relativePath,
  };
}

/**
 * Deletes a previously stored upload from Cloudinary, R2, or local storage.
 */
export async function deleteStoredGoatPhoto(
  storageKey: string | null | undefined
): Promise<void> {
  if (!storageKey) return;

  // Cloudinary files
  const cloudinaryMatch =
    /^cloudinary:(image|raw):(.+)$/.exec(storageKey);

  if (cloudinaryMatch) {
    const resourceType = cloudinaryMatch[1] as 'image' | 'raw';
    const publicId = cloudinaryMatch[2];

    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true,
    });

    return;
  }

  // Existing local or R2 files
  const safeKey = getSafeStorageKey(storageKey);

  if (!safeKey) return;

  if (r2Client) {
    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: safeKey,
      })
    );

    return;
  }

  const resolved = path.resolve(UPLOADS_ROOT, ...safeKey.split('/'));

  try {
    await unlink(resolved);
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !('code' in error) ||
      error.code !== 'ENOENT'
    ) {
      throw error;
    }
  }
}

/**
 * Reads existing local or R2 uploads.
 */
export async function readStoredUpload(
  storageKey: string
): Promise<{ contentType: string; body: Buffer } | null> {
  const safeKey = getSafeStorageKey(storageKey);

  if (!safeKey) return null;

  if (r2Client) {
    try {
      const object = await r2Client.send(
        new GetObjectCommand({
          Bucket: env.R2_BUCKET,
          Key: safeKey,
        })
      );

      if (!object.Body) {
        throw new Error('Stored upload response did not contain a file body');
      }

      return {
        contentType: object.ContentType ?? 'application/octet-stream',
        body: Buffer.from(await object.Body.transformToByteArray()),
      };
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      ) {
        return null;
      }

      throw error;
    }
  }

  const resolved = path.resolve(UPLOADS_ROOT, ...safeKey.split('/'));

  if (!resolved.startsWith(`${UPLOADS_ROOT}${path.sep}`)) {
    return null;
  }

  try {
    return {
      contentType:
        EXT_TO_MIME[path.extname(resolved).slice(1).toLowerCase()] ??
        'application/octet-stream',
      body: await readFile(resolved),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return null;
    }

    throw error;
  }
}

export function getUploadsRoot(): string {
  return UPLOADS_ROOT;
}