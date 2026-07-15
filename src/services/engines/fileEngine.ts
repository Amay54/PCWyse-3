/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type FileBucketName =
  | 'profile-images'
  | 'repair-images'
  | 'repair-videos'
  | 'technician-documents'
  | 'delivery-documents'
  | 'consultation-files'
  | 'support-attachments';

export interface FileMetadata {
  name: string;
  size: number;
  type: string;
  extension: string;
}

/**
 * File Engine
 *
 * Responsibilities:
 * - Validate file types and size constraints before dispatching uploads.
 * - Handles file upload routing directly to the appropriate Supabase storage buckets.
 * - Compresses images & videos (mock placeholder).
 * - Extracts and logs file metadata.
 * - Requests signed access URLs for protected assets.
 * - Handles remote file deletion calls.
 * - Future AI scanning & virus checking abstractions.
 *
 * Dependencies:
 * - Supabase Client
 *
 * Usage Example:
 * ```typescript
 * const meta = fileEngine.extractMetadata(file);
 * const uploadRes = await fileEngine.uploadFile('profile-images', 'user-123/avatar.jpg', file);
 * ```
 */
export const fileEngine = {
  /**
   * Validates size boundaries and allowed extensions for files.
   */
  validateFile(
    file: File,
    allowedTypes: string[],
    maxSizeMB: number = 5
  ): { isValid: boolean; error?: string } {
    const fileType = file.type;
    const fileSizeMB = file.size / (1024 * 1024);

    const isTypeAllowed = allowedTypes.some((type) => {
      if (type.endsWith('/*')) {
        const category = type.split('/')[0];
        return fileType.startsWith(`${category}/`);
      }
      return fileType === type;
    });

    if (!isTypeAllowed) {
      return { isValid: false, error: 'File format is not supported.' };
    }

    if (fileSizeMB > maxSizeMB) {
      return { isValid: false, error: `File exceeds maximum size limits of ${maxSizeMB}MB.` };
    }

    return { isValid: true };
  },

  /**
   * Extracts layout, extension, and weight stats from standard File objects.
   */
  extractMetadata(file: File): FileMetadata {
    const dotIdx = file.name.lastIndexOf('.');
    const extension = dotIdx !== -1 ? file.name.substring(dotIdx + 1).toLowerCase() : '';
    
    return {
      name: file.name,
      size: file.size,
      type: file.type,
      extension,
    };
  },

  /**
   * Performs mock image compression algorithms.
   */
  compressImage(file: File): Promise<File> {
    console.log(`[File Engine] Compressing image: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    // Return the original file back in mock simulation
    return Promise.resolve(file);
  },

  /**
   * Performs mock video transcoder compression algorithms.
   */
  compressVideo(file: File): Promise<File> {
    console.log(`[File Engine] Re-encoding video target: ${file.name}`);
    return Promise.resolve(file);
  },

  /**
   * Scans uploads for viruses (Security Placeholder).
   */
  scanForVirus(file: File): Promise<{ isSafe: boolean }> {
    console.log(`[File Engine] Virus scanner triggered on: ${file.name}`);
    return Promise.resolve({ isSafe: true });
  },

  /**
   * Performs AI Image verification checks (Metadata Placeholder).
   */
  analyzeImageWithAI(file: File): Promise<{ labels: string[] }> {
    console.log(`[File Engine] AI Image labelling analyze requested on: ${file.name}`);
    return Promise.resolve({ labels: ['electronics', 'laptop', 'hardware_damage'] });
  },

  /**
   * Uploads file to Supabase storage with validation and compression routes.
   */
  async uploadFile(
    bucket: FileBucketName,
    path: string,
    file: File
  ): Promise<{ success: boolean; filePath?: string; error?: string }> {
    // 1. Run virus checks
    const scan = await this.scanForVirus(file);
    if (!scan.isSafe) {
      return { success: false, error: 'File safety scan failed. Virus detected.' };
    }

    // 2. Run compression depending on type
    let processedFile = file;
    if (file.type.startsWith('image/')) {
      processedFile = await this.compressImage(file);
    } else if (file.type.startsWith('video/')) {
      processedFile = await this.compressVideo(file);
    }

    try {
      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(path, processedFile, {
          cacheControl: '3600',
          upsert: true,
        });

      if (error) throw error;

      return { success: true, filePath: data.path };
    } catch (err: any) {
      console.error('File upload execution failed:', err);
      return { success: false, error: err.message || 'Storage upload error.' };
    }
  },

  /**
   * Generates secure temp signed links for private storage buckets.
   */
  async getSignedUrl(
    bucket: FileBucketName,
    path: string,
    expiresInSeconds: number = 3600
  ): Promise<{ url?: string; error?: string }> {
    try {
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, expiresInSeconds);

      if (error) throw error;
      return { url: data.signedUrl };
    } catch (err: any) {
      console.error('Signed url allocation failed:', err);
      return { error: err.message || 'Signature allocation error.' };
    }
  },

  /**
   * Removes files from storage system.
   */
  async deleteFile(
    bucket: FileBucketName,
    paths: string[]
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      console.error('File deletion failed:', err);
      return { success: false, error: err.message || 'Storage delete error.' };
    }
  },
};
export default fileEngine;
