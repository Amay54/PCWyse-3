import React, { useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AuthGuard } from '@/components/boundaries/AuthGuard';
import { RoleGuard } from '@/components/boundaries/RoleGuard';
import { GlobalErrorBoundary } from '@/components/boundaries/GlobalErrorBoundary';
import { RoleErrorBoundary } from '@/components/boundaries/RoleErrorBoundary';
import { FeatureErrorBoundary } from '@/components/boundaries/FeatureErrorBoundary';
import { PublicLayout } from '@/layouts/PublicLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { ThemeProvider } from '@/contexts/ThemeContext';

// Fail-safe Route-Level Code Splitting (React.lazy with chunk reload recovery)
const retryLazy = (componentImport: () => Promise<any>) =>
  lazy(async () => {
    try {
      return await componentImport();
    } catch (error) {
      console.warn('Lazy chunk load failed, retrying page reload...', error);
      const isRefreshed = sessionStorage.getItem('pcwyse_chunk_refreshed');
      if (!isRefreshed) {
        sessionStorage.setItem('pcwyse_chunk_refreshed', 'true');
        window.location.reload();
      }
      throw error;
    }
  });

const Login = retryLazy(() => import('@/pages/Login'));
const Signup = retryLazy(() => import('@/pages/Signup'));
const ForgotPassword = retryLazy(() => import('@/pages/ForgotPassword'));
const ResetPassword = retryLazy(() => import('@/pages/ResetPassword'));
const Forbidden = retryLazy(() => import('@/pages/Forbidden'));
const Landing = retryLazy(() => import('@/pages/Landing'));
const CustomerDashboard = retryLazy(() => import('@/features/customer/CustomerDashboard'));
const RepairBookingWizard = retryLazy(() => import('@/features/customer/RepairBookingWizard'));
const ConsultationBooking = retryLazy(() => import('@/features/customer/ConsultationBooking'));
const TechnicianDashboard = retryLazy(() => import('@/features/technician/TechnicianDashboard'));
const DeliveryDashboard = retryLazy(() => import('@/features/delivery/DeliveryDashboard'));
const AdminDashboard = retryLazy(() => import('@/features/admin/AdminDashboard'));

const PageFallback = () => (
  <div className="flex h-screen w-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
    <div className="flex flex-col items-center gap-3">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      <p className="text-xs font-bold text-slate-500">Loading PCWyse...</p>
    </div>
  </div>
);

// Shared Components Showcase
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Radio } from '@/components/ui/Radio';
import { Switch } from '@/components/ui/Switch';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Pagination } from '@/components/ui/Pagination';
import { Dialog } from '@/components/ui/Dialog';
import { Tabs } from '@/components/ui/Tabs';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Timeline } from '@/components/ui/Timeline';
import type { TimelineItem } from '@/components/ui/Timeline';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { OTPInput } from '@/components/ui/OTPInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { ImagePreview } from '@/components/ui/ImagePreview';
import { SearchBar } from '@/components/ui/SearchBar';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { useToast } from '@/store/useToastStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      staleTime: 1000 * 60 * 5,
    },
  },
});

// A demo showcase feature widget that can trigger an intentional render error
const BuggyWidget: React.FC = () => {
  const [shouldCrash, setShouldCrash] = useState(false);

  if (shouldCrash) {
    throw new Error('Intentional rendering crash inside buggy widget!');
  }

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h3 className="text-sm font-bold text-red-800">Intentional Error Trigger</h3>
      <p className="mt-1 text-xs text-red-600">
        Click below to simulate a component crash. FeatureErrorBoundary will catch it and display an error state.
      </p>
      <Button
        variant="danger"
        size="sm"
        className="mt-3"
        onClick={() => setShouldCrash(true)}
      >
        Simulate Crash
      </Button>
    </div>
  );
};

export const DashboardShell: React.FC<{ portalName: string }> = ({ portalName }) => {
  const { profile } = useAuth();
  const toast = useToast();
  const [searchVal, setSearchVal] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const breadcrumbItems = [
    { label: 'Portal', href: '/' },
    { label: portalName, href: `/${portalName.toLowerCase()}` },
    { label: 'UI Sandbox' },
  ];

  const timelineItems: TimelineItem[] = [
    { id: '1', title: 'Ticket Created', timestamp: '10:00 AM', isActive: false },
    { id: '2', title: 'Pickup Assigned', timestamp: '11:30 AM', isActive: false },
    { id: '3', title: 'Laptop Under Diagnosis', timestamp: '01:00 PM', isActive: true },
  ];

  const showcaseTabs = [
    {
      id: 'forms',
      label: 'Forms & Inputs',
      content: (
        <div className="space-y-4 max-w-md mt-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Text Input</label>
            <Input placeholder="Standard Input field" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Textarea</label>
            <Textarea placeholder="Write details here..." />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Checkbox</label>
            <Checkbox label="I accept all terms and conditions" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Radio Option</label>
            <Radio name="ui-radio" label="Enable primary backup destination" defaultChecked />
            <Radio name="ui-radio" label="Disable backups" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Switch Toggle</label>
            <Switch label="Enable Realtime WebSockets push notifications" defaultChecked />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 font-bold">OTP Input (Verify action)</label>
            <OTPInput onComplete={(otp) => toast.success(`OTP completed: ${otp}`)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">File Upload</label>
            <FileUpload
              onFileSelect={(file) => {
                setSelectedFile(file);
                toast.success(`Selected file: ${file.name}`);
              }}
            />
            {selectedFile && (
              <div className="mt-2 flex items-center justify-between p-2 border rounded-md text-xs bg-slate-50">
                <span>{selectedFile.name}</span>
                <Button size="sm" variant="ghost" onClick={() => setIsPreviewOpen(true)}>
                  Preview
                </Button>
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'data',
      label: 'Data & Badge Displays',
      content: (
        <div className="space-y-6 mt-2">
          <div>
            <h4 className="text-sm font-bold mb-2">Timeline</h4>
            <Timeline items={timelineItems} />
          </div>
          <div>
            <h4 className="text-sm font-bold mb-2">Badges & Statuses</h4>
            <div className="flex flex-wrap gap-2">
              <Badge variant="primary">Primary Badge</Badge>
              <Badge variant="success">Success Badge</Badge>
              <Badge variant="warning">Warning Badge</Badge>
              <Badge variant="danger">Danger Badge</Badge>
              <StatusBadge status="Diagnosis" type="repair" />
              <StatusBadge status="Paid" type="payment" />
              <StatusBadge status="Blocked" type="account" />
            </div>
          </div>
          <div>
            <h4 className="text-sm font-bold mb-2">Table & Pagination</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Issue</TableHead>
                  <TableHead>Billing</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>John Doe</TableCell>
                  <TableCell>Screen Crack</TableCell>
                  <TableCell>₹4,999</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Alice Smith</TableCell>
                  <TableCell>Battery Swap</TableCell>
                  <TableCell>₹2,499</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <Pagination currentPage={currentPage} totalPages={3} onPageChange={setCurrentPage} />
          </div>
        </div>
      ),
    },
    {
      id: 'feedback',
      label: 'Feedback States',
      content: (
        <div className="grid gap-6 sm:grid-cols-2 mt-2">
          <EmptyState title="No active repairs found" description="Create a new repair request to begin tracking." />
          <ErrorState title="Database Sync Interrupted" onRetry={() => toast.info('Reconnecting database...')} />
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <Breadcrumb items={breadcrumbItems} />
        
        {/* Header summary info */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{portalName} Workspace Shell</h2>
            <p className="text-sm text-neutral mt-1">
              Active profile details: <strong>{profile?.full_name}</strong> ({profile?.email})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setIsDialogOpen(true)}>Open Dialog Modal</Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                toast.success('Successfully triggered a toast message!');
                toast.warning('Check warning limits');
              }}
            >
              Toast Alert
            </Button>
          </div>
        </div>

        {/* Search Bar */}
        <SearchBar value={searchVal} onChange={setSearchVal} placeholder="Search repair details..." />

        {/* Tab content */}
        <Tabs tabs={showcaseTabs} />

        {/* Localized Error Boundary Showcase */}
        <div className="mt-8 border-t pt-8">
          <h4 className="text-base font-bold text-slate-800 mb-4">Error Isolation Demo</h4>
          <FeatureErrorBoundary featureName="Simulator Sandbox Widget">
            <BuggyWidget />
          </FeatureErrorBoundary>
        </div>

        {/* Reusable dialog modal */}
        <Dialog
          isOpen={isDialogOpen}
          onClose={() => setIsDialogOpen(false)}
          title="Component Playground Dialog"
          footerActions={
            <>
              <Button variant="outline" size="sm" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => {
                setIsDialogOpen(false);
                toast.success('Confirmed Dialog action!');
              }}>
                Confirm
              </Button>
            </>
          }
        >
          <p className="text-sm text-neutral">
            This dialog is accessible, traps keyboard focus, listens for Escape triggers, and features transition scaling animations.
          </p>
        </Dialog>

        {/* Image Preview Modal */}
        <ImagePreview
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          src="https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&auto=format&fit=crop&q=60"
          alt="Sample Laptop Workstation"
        />
      </div>
    </DashboardLayout>
  );
};


export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <GlobalErrorBoundary>
        <ThemeProvider>
          <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<PageFallback />}>
              <Routes>
              {/* Public Routes wrapped in PublicLayout */}
              <Route
                path="/"
                element={
                  <Landing />
                }
              />
              <Route
                path="/login"
                element={
                  <PublicLayout>
                    <Login />
                  </PublicLayout>
                }
              />
              <Route
                path="/signup"
                element={
                  <PublicLayout>
                    <Signup />
                  </PublicLayout>
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <PublicLayout>
                    <ForgotPassword />
                  </PublicLayout>
                }
              />
              <Route
                path="/reset-password"
                element={
                  <PublicLayout>
                    <ResetPassword />
                  </PublicLayout>
                }
              />
              <Route
                path="/403"
                element={
                  <Forbidden />
                }
              />

              {/* Guarded Customer Dashboard */}
              <Route
                path="/customer"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <Navigate to="/customer/dashboard" replace />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/dashboard"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/dashboard/consultations"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/dashboard/addresses"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/dashboard/history"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/profile"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/dashboard/profile"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <CustomerDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/book"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <DashboardLayout>
                          <RepairBookingWizard />
                        </DashboardLayout>
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/customer/consultation"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['customer']}>
                      <RoleErrorBoundary>
                        <DashboardLayout>
                          <ConsultationBooking />
                        </DashboardLayout>
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />

              {/* Guarded Technician Routes */}
              <Route
                path="/technician"
                element={<Navigate to="/technician/dashboard/jobs" replace />}
              />
              <Route
                path="/technician/dashboard"
                element={<Navigate to="/technician/dashboard/jobs" replace />}
              />
              <Route
                path="/technician/profile"
                element={<Navigate to="/technician/dashboard/kyc" replace />}
              />
              <Route
                path="/technician/dashboard/jobs"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['technician']}>
                      <RoleErrorBoundary>
                        <TechnicianDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/technician/dashboard/workbench"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['technician']}>
                      <RoleErrorBoundary>
                        <TechnicianDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/technician/dashboard/kyc"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['technician']}>
                      <RoleErrorBoundary>
                        <TechnicianDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/technician/dashboard/wallet"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['technician']}>
                      <RoleErrorBoundary>
                        <TechnicianDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />

              {/* Guarded Delivery Routes */}
              <Route
                path="/delivery/dashboard"
                element={<Navigate to="/delivery/dashboard/sheet" replace />}
              />
              <Route
                path="/delivery/dashboard/sheet"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['delivery_partner']}>
                      <RoleErrorBoundary>
                        <DeliveryDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/delivery/dashboard/transit"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['delivery_partner']}>
                      <RoleErrorBoundary>
                        <DeliveryDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/delivery/dashboard/history"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['delivery_partner']}>
                      <RoleErrorBoundary>
                        <DeliveryDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/delivery/dashboard/profile"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['delivery_partner']}>
                      <RoleErrorBoundary>
                        <DeliveryDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/delivery/dashboard/wallet"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['delivery_partner']}>
                      <RoleErrorBoundary>
                        <DeliveryDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/delivery"
                element={<Navigate to="/delivery/dashboard/sheet" replace />}
              />

              {/* Guarded Admin Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['admin']}>
                      <RoleErrorBoundary>
                        <AdminDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/admin/*"
                element={
                  <AuthGuard>
                    <RoleGuard allowedRoles={['admin']}>
                      <RoleErrorBoundary>
                        <AdminDashboard />
                      </RoleErrorBoundary>
                    </RoleGuard>
                  </AuthGuard>
                }
              />
              <Route
                path="/admin"
                element={<Navigate to="/admin/dashboard" replace />}
              />

              {/* Fallback route */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </GlobalErrorBoundary>
  </QueryClientProvider>
  );
}
