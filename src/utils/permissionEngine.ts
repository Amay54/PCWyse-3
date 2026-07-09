export type AppRole =
  | 'customer'
  | 'technician'
  | 'delivery_partner'
  | 'admin'
  | 'support_admin'
  | 'finance_admin'
  | 'operations_admin'
  | 'moderator';

export type AppAction =
  | 'access'
  | 'create'
  | 'edit'
  | 'delete'
  | 'assign'
  | 'approve'
  | 'reject'
  | 'refund'
  | 'view_financials'
  | 'manage_users';

export type AppResource =
  | 'repairs'
  | 'payments'
  | 'users'
  | 'tickets'
  | 'documents'
  | 'consultations';

// Declarative policy matrix mapping Roles to Actions on Resources
const policies: Record<AppRole, Partial<Record<AppAction, AppResource[] | boolean>>> = {
  admin: {
    access: true,
    create: true,
    edit: true,
    delete: true,
    assign: true,
    approve: true,
    reject: true,
    refund: true,
    view_financials: true,
    manage_users: true,
  },
  support_admin: {
    access: ['repairs', 'tickets', 'users'],
    edit: ['repairs', 'tickets'],
    assign: true,
    approve: ['tickets'],
    reject: ['tickets'],
  },
  finance_admin: {
    access: ['payments', 'repairs'],
    view_financials: true,
    refund: true,
    approve: ['payments'],
  },
  operations_admin: {
    access: ['repairs', 'documents', 'users'],
    edit: ['repairs'],
    assign: true,
    approve: ['documents'],
    reject: ['documents'],
  },
  moderator: {
    access: ['repairs', 'tickets'],
    edit: ['tickets'],
    reject: ['tickets'],
  },
  customer: {
    access: ['repairs', 'payments', 'tickets', 'consultations'],
    create: ['repairs', 'tickets', 'consultations'],
    edit: ['repairs'], // edit own draft repairs
  },
  technician: {
    access: ['repairs', 'documents', 'consultations'],
    edit: ['repairs'], // update repair sheet/diagnostic status
    create: ['documents'], // submit KYC documents
  },
  delivery_partner: {
    access: ['repairs'],
    edit: ['repairs'], // update transit state
  },
};

export const permissionEngine = {
  /**
   * General permission check verifying if a role can execute an action on a resource.
   */
  canAccess(role: AppRole | null, action: AppAction, resource?: AppResource): boolean {
    if (!role) return false;
    const policy = policies[role];
    if (!policy) return false;

    const actionPolicy = policy[action];
    if (actionPolicy === true) return true;
    if (Array.isArray(actionPolicy) && resource) {
      return actionPolicy.includes(resource);
    }
    return false;
  },

  canCreate(role: AppRole | null, resource: AppResource): boolean {
    return this.canAccess(role, 'create', resource);
  },

  canEdit(role: AppRole | null, resource: AppResource): boolean {
    return this.canAccess(role, 'edit', resource);
  },

  canDelete(role: AppRole | null, resource: AppResource): boolean {
    return this.canAccess(role, 'delete', resource);
  },

  canAssign(role: AppRole | null): boolean {
    return this.canAccess(role, 'assign');
  },

  canApprove(role: AppRole | null): boolean {
    return this.canAccess(role, 'approve');
  },

  canReject(role: AppRole | null): boolean {
    return this.canAccess(role, 'reject');
  },

  canRefund(role: AppRole | null): boolean {
    return this.canAccess(role, 'refund');
  },

  canViewFinancials(role: AppRole | null): boolean {
    return this.canAccess(role, 'view_financials');
  },

  canManageUsers(role: AppRole | null): boolean {
    return this.canAccess(role, 'manage_users');
  },
};
