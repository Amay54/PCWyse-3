import React from 'react';
import { Dialog } from './Dialog';

export interface ImagePreviewProps {
  src: string | null;
  isOpen: boolean;
  onClose: () => void;
  alt?: string;
}

export const ImagePreview: React.FC<ImagePreviewProps> = ({
  src,
  isOpen,
  onClose,
  alt = 'Image Preview',
}) => {
  if (!src) return null;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={alt}
      className="max-w-2xl"
    >
      <div className="flex items-center justify-center p-2 bg-slate-50 rounded-lg overflow-hidden border border-slate-200">
        <img
          src={src}
          alt={alt}
          className="max-h-[60vh] max-w-full object-contain rounded-md"
        />
      </div>
    </Dialog>
  );
};
