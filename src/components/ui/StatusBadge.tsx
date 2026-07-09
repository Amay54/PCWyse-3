import React from 'react';
import { Badge } from './Badge';

export interface StatusBadgeProps {
  status: string;
  type?: 'repair' | 'payment' | 'account' | 'delivery';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  type = 'repair',
  className,
}) => {
  const getVariant = (): 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'neutral' => {
    const s = status.toLowerCase();

    if (type === 'payment') {
      if (s === 'paid') return 'success';
      if (s === 'pending') return 'warning';
      if (s === 'failed') return 'danger';
      if (s === 'refunded') return 'neutral';
    }

    if (type === 'account') {
      if (s === 'active' || s === 'approved') return 'success';
      if (s === 'pending') return 'warning';
      if (s === 'suspended' || s === 'blocked' || s === 'rejected') return 'danger';
    }

    if (type === 'delivery') {
      if (s === 'completed') return 'success';
      if (s === 'assigned' || s === 'picked') return 'primary';
    }

    // Default: Repair status mappings
    if (s === 'completed' || s === 'delivered') return 'success';
    if (s === 'diagnosis' || s === 'repairing' || s === 'testing') return 'warning';
    if (s === 'cancelled') return 'danger';
    if (s === 'submitted') return 'neutral';
    
    return 'primary'; // for Accepted, Pickup Assigned, Laptop Picked, Returning, etc.
  };

  return (
    <Badge variant={getVariant()} className={className}>
      {status}
    </Badge>
  );
};
