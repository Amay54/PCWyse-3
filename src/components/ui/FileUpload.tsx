import React, { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface FileUploadProps {
  onFileSelect: (file: File) => void;
  accept?: string;
  maxSizeMB?: number;
  disabled?: boolean;
  className?: string;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  onFileSelect,
  accept,
  maxSizeMB = 5,
  disabled = false,
  className,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const validateAndSelectFile = (file: File) => {
    if (disabled) return;
    setErrorMsg(null);
    setSelectedFileName(null);

    // Validate size
    if (file.size > maxSizeMB * 1024 * 1024) {
      setErrorMsg(`File size exceeds limit of ${maxSizeMB}MB.`);
      return;
    }

    setSelectedFileName(file.name);
    onFileSelect(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.target.files && e.target.files[0]) {
      validateAndSelectFile(e.target.files[0]);
    }
  };

  return (
    <div className={cn('w-full', className)}>
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => !disabled && fileInputRef.current?.click()}
        className={cn(
          'border-2 border-dashed rounded-lg p-6 text-center transition-colors flex flex-col items-center justify-center min-h-[120px]',
          disabled ? 'opacity-50 cursor-not-allowed bg-slate-100 border-slate-300' :
          dragActive ? 'border-primary bg-primary-light/10 cursor-pointer' : 'border-slate-300 bg-white hover:bg-slate-50 cursor-pointer'
        )}
      >
        <input
          type="file"
          disabled={disabled}
          ref={fileInputRef}
          onChange={handleChange}
          accept={accept}
          className="hidden"
        />
        
        <svg
          className="h-8 w-8 text-neutral-light mb-2"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
          />
        </svg>

        {selectedFileName ? (
          <span className="text-sm font-semibold text-slate-800 break-all">{selectedFileName}</span>
        ) : (
          <p className="text-sm text-neutral font-medium">
            {disabled ? 'Upload Disabled (Click Edit Profile to unlock)' : <>Drag & drop your file here, or <span className="text-primary font-bold">browse</span></>}
          </p>
        )}
        <p className="text-xs text-neutral-light/70 mt-1">
          Max size: {maxSizeMB}MB
        </p>
      </div>
      {errorMsg && <p className="text-xs text-danger mt-1 font-semibold">{errorMsg}</p>}
    </div>
  );
};
