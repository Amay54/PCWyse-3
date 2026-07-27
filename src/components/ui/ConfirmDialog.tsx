import React from 'react';
import { Dialog } from './Dialog';
import { Button } from './Button';

export type ConfirmAction =
  | 'Delete'
  | 'Cancel'
  | 'Suspend'
  | 'Approve'
  | 'Reject'
  | 'Refund'
  | 'Block'
  | 'Remove'
  | 'Archive';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  action: ConfirmAction;
  title?: string;
  description?: string;
  loading?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  action,
  title,
  description,
  loading = false,
  confirmLabel,
  cancelLabel,
}) => {
  const getActionColors = (): { btnVariant: 'primary' | 'danger' | 'success' | 'outline' } => {
    switch (action) {
      case 'Approve':
        return { btnVariant: 'success' };
      case 'Delete':
      case 'Suspend':
      case 'Block':
      case 'Reject':
      case 'Refund':
      case 'Remove':
      case 'Cancel':
        return { btnVariant: 'danger' };
      case 'Archive':
      default:
        return { btnVariant: 'outline' };
    }
  };

  const { btnVariant } = getActionColors();
  const defaultTitle = `Confirm ${action}`;
  const defaultDescription = `Are you sure you want to perform this action? This operation might be irreversible.`;

  const finalConfirmLabel = confirmLabel || (action === 'Cancel' ? 'Confirm Cancellation' : action);
  const finalCancelLabel = cancelLabel || (action === 'Cancel' ? 'Close' : 'Cancel');

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={title || defaultTitle}
      footerActions={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {finalCancelLabel}
          </Button>
          <Button variant={btnVariant} size="sm" onClick={onConfirm} loading={loading}>
            {finalConfirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        {description || defaultDescription}
      </p>
    </Dialog>
  );
};
export default ConfirmDialog;
