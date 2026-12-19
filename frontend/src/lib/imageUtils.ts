export const MAX_GOAT_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_RAW_INPUT_IMAGE_BYTES = 20 * 1024 * 1024;
export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export interface PreparedPhotoPreview {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
  fileName: string;
}

export function formatImageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateDataUrlByteLength(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Validates format and file size, resizes large mobile/camera photographs,
 * and returns a preview object containing the compressed Data URL plus image metadata.
 */
export async function prepareGoatPhotoPreview(
  file: File,
  maxDimension = 1200,
  quality = 0.82
): Promise<PreparedPhotoPreview> {
  const mime = file.type.toLowerCase();
  const allowedByMime = (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(
    mime
  );
  const allowedByExtension = /\.(jpe?g|png|webp)$/i.test(file.name);

  if (!allowedByMime && !(mime === '' && allowedByExtension)) {
    throw new Error(
      'Unsupported image format. Please upload or capture a JPEG, PNG, or WebP photograph.'
    );
  }

  if (file.size <= 0) {
    throw new Error('The selected image file is empty.');
  }

  if (file.size > MAX_RAW_INPUT_IMAGE_BYTES) {
    throw new Error(
      `Image file is too large (${formatImageBytes(file.size)}). Maximum input file size is 20 MB.`
    );
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Selected file could not be decoded as a valid photograph.'));
    image.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const outputMime = mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
  let outputDataUrl = rawDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.drawImage(img, 0, 0, width, height);
    outputDataUrl = canvas.toDataURL(outputMime, quality);
    if (estimateDataUrlByteLength(outputDataUrl) > MAX_GOAT_PHOTO_BYTES) {
      outputDataUrl = canvas.toDataURL('image/jpeg', 0.65);
    }
  }

  const compressedBytes = estimateDataUrlByteLength(outputDataUrl);
  if (compressedBytes > MAX_GOAT_PHOTO_BYTES) {
    throw new Error(
      `Processed image exceeds the 5 MB storage limit (${formatImageBytes(compressedBytes)}). Please choose a smaller photo.`
    );
  }

  return {
    dataUrl: outputDataUrl,
    width,
    height,
    originalBytes: file.size,
    compressedBytes,
    mimeType: outputMime,
    fileName: file.name,
  };
}

/**
 * Compresses and resizes a selected or camera-captured image file into a JPEG data URL.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1200,
  quality = 0.82
): Promise<string> {
  const prepared = await prepareGoatPhotoPreview(file, maxDimension, quality);
  return prepared.dataUrl;
}
