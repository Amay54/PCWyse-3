import React from 'react';
import { EmptyState } from './EmptyState';

export interface EmptyStateWrapperProps {
  onActionClick?: () => void;
  actionLabel?: string;
  className?: string;
}

export const NoRepairs: React.FC<EmptyStateWrapperProps> = (props) => {
  return (
    <EmptyState
      title="No repairs found"
      description="You don't have any laptop repair requests logged. Click below to start booking a repair."
      actionLabel={props.actionLabel || 'Book a Repair'}
      onActionClick={props.onActionClick}
      className={props.className}
    />
  );
};

export const NoNotifications: React.FC<EmptyStateWrapperProps> = (props) => {
  return (
    <EmptyState
      title="All caught up"
      description="You don't have any push notifications or system alerts at this time."
      actionLabel={props.actionLabel}
      onActionClick={props.onActionClick}
      className={props.className}
    />
  );
};

export const NoJobs: React.FC<EmptyStateWrapperProps> = (props) => {
  return (
    <EmptyState
      title="No jobs available"
      description="There are currently no active repair jobs waiting in your service region. Check back soon."
      actionLabel={props.actionLabel}
      onActionClick={props.onActionClick}
      className={props.className}
    />
  );
};

export const NoPayments: React.FC<EmptyStateWrapperProps> = (props) => {
  return (
    <EmptyState
      title="No transactions recorded"
      description="You don't have any completed or pending payment invoices logged on the system."
      actionLabel={props.actionLabel}
      onActionClick={props.onActionClick}
      className={props.className}
    />
  );
};

export const NoSearchResults: React.FC<EmptyStateWrapperProps> = (props) => {
  return (
    <EmptyState
      title="No results matched"
      description="We couldn't find any entries matching your active search keywords. Try adjusting your query."
      actionLabel={props.actionLabel || 'Clear Search'}
      onActionClick={props.onActionClick}
      className={props.className}
    />
  );
};
