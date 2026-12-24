import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import { dirname, join, normalize } from 'path';
import sharp, { Metadata, Sharp } from 'sharp';
import { AppConfig } from '../../config/app-config';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const LOCAL_UPLOAD_DIR = join(process.cwd(), 'uploads');

const SIZES = [
  { suffix: '', width: 1600 },
  { suffix: '-640', width: 640 },
];

export interface StoredImage {
  url: string;
  storagePath: string;
  width: number;
  height: number;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(private readonly config: AppConfig) {}

  private get remote() {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = this.config.env;
    return SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY ? { url: SUPABASE_URL.replace(/\/$/, ''), key: SUPABASE_SERVICE_ROLE_KEY } : null;
  }

  async storeImage(bucket: 'product-media' | 'store-media' | 'payment-receipts', folder: string, file: { buffer: Buffer; mimetype: string; size: number }): Promise<StoredImage> {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) throw new BadRequestException('Only JPEG, PNG, WebP and AVIF images are allowed.');
    if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException('Images must be 8 MB or smaller.');

    let image: Sharp;
    let meta: Metadata;
    try {
      image = sharp(file.buffer, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate();
      meta = await image.metadata();
    } catch {
      throw new BadRequestException('The uploaded file is not a valid image.');
    }
    if (!meta.width || !meta.height) throw new BadRequestException('The uploaded file is not a valid image.');

    const base = `${folder.replace(/[^a-z0-9/-]/gi, '')}/${randomUUID()}`;
    let main: { width: number; height: number } | null = null;
    for (const size of SIZES) {
      const { data, info } = await image
        .clone()
        .resize({ width: size.width, withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      await this.put(bucket, `${base}${size.suffix}.webp`, data, 'image/webp');
      if (!size.suffix) main = { width: info.width, height: info.height };
    }
    const storagePath = `${base}.webp`;
    return { url: this.publicUrl(bucket, storagePath), storagePath, width: main!.width, height: main!.height };
  }

  async removeImage(bucket: string, storagePath: string) {
    const paths = SIZES.map((s) => storagePath.replace(/\.webp$/, `${s.suffix}.webp`));
    const remote = this.remote;
    try {
      if (remote) {
        await fetch(`${remote.url}/storage/v1/object/${bucket}`, {
          method: 'DELETE',
          headers: { authorization: `Bearer ${remote.key}`, apikey: remote.key, 'content-type': 'application/json' },
          body: JSON.stringify({ prefixes: paths }),
        });
      } else {
        await Promise.all(paths.map((p) => rm(this.localPath(bucket, p), { force: true })));
      }
    } catch (error) {
      this.logger.warn(`Failed to remove ${storagePath}: ${(error as Error).message}`);
    }
  }

  async read(bucket: string, path: string): Promise<Buffer> {
    const remote = this.remote;
    if (!remote) return readFile(this.localPath(bucket, path));
    const response = await fetch(`${remote.url}/storage/v1/object/${bucket}/${path}`, {
      headers: { authorization: `Bearer ${remote.key}`, apikey: remote.key },
    });
    if (!response.ok) throw new BadRequestException('The file could not be loaded.');
    return Buffer.from(await response.arrayBuffer());
  }

  publicUrl(bucket: string, path: string) {
    const remote = this.remote;
    return remote ? `${remote.url}/storage/v1/object/public/${bucket}/${path}` : `${this.config.env.API_URL}/uploads/${bucket}/${path}`;
  }

  private async put(bucket: string, path: string, data: Buffer, contentType: string) {
    const remote = this.remote;
    if (!remote) {
      if (this.config.isProduction) throw new ServiceUnavailableException('Storage is not configured.');
      const target = this.localPath(bucket, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
      return;
    }
    const response = await fetch(`${remote.url}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${remote.key}`,
        apikey: remote.key,
        'content-type': contentType,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-upsert': 'false',
      },
      body: new Uint8Array(data),
    });
    if (!response.ok) {
      this.logger.error(`Storage upload failed ${response.status}: ${await response.text()}`);
      throw new ServiceUnavailableException('Image upload failed. Please try again.');
    }
  }

  private localPath(bucket: string, path: string) {
    const target = normalize(join(LOCAL_UPLOAD_DIR, bucket, path));
    if (!target.startsWith(LOCAL_UPLOAD_DIR)) throw new BadRequestException('Invalid path');
    return target;
  }
}
