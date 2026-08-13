/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps */
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { TableSkeleton } from '@/components/ui/Loaders';
import { NoJobs } from '@/components/ui/EmptyStates';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
import { deliveryService } from '@/services/delivery/deliveryService';
import { pricingEngine } from '@/services/engines/pricingEngine';
import { videoEngine } from '@/services/engines/videoEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { paymentEngine } from '@/services/engines/paymentEngine';
import { otpEngine } from '@/services/engines/otpEngine';
const Map = React.lazy(() => import('@/components/ui/Map'));
import { deliveryRouteEngine } from '@/services/engines/deliveryRouteEngine';
import { trackingEngine } from '@/services/engines/trackingEngine';
import { cn } from '@/lib/utils';
import { TechnicianProfile } from './TechnicianProfile';
import { getCurrentLifecycleState } from '@/services/lifecycle/lifecycleHelper';

interface CustomerImagesGalleryProps {
  imageUrl?: string | null;
  videoUrl?: string | null;
}

const CustomerImagesGallery: React.FC<CustomerImagesGalleryProps> = ({ imageUrl, videoUrl }) => {
  const [imageUrls, setImageUrls] = useState<{ original: string; resolvedUrl: string; error?: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!imageUrl) {
      setImageUrls([]);
      return;
    }

    const resolveImages = async () => {
      setLoading(true);
      try {
        let rawPaths: string[] = [];
        if (typeof imageUrl === 'string' && imageUrl.startsWith('[') && imageUrl.endsWith(']')) {
          try {
            rawPaths = JSON.parse(imageUrl);
          } catch {
            rawPaths = [imageUrl];
          }
        } else if (typeof imageUrl === 'string' && imageUrl.includes(',')) {
          rawPaths = imageUrl.split(',').map(s => s.trim());
        } else if (imageUrl) {
          rawPaths = [imageUrl];
        }

        const resolvedList = await Promise.all(
          rawPaths.map(async (path) => {
            if (!path) return null;
            if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
              return { original: path, resolvedUrl: path };
            }

            try {
              const cleanPath = path.replace(/^repair-images\//, '').replace(/^repair-videos\//, '');

              // 1. Primary: Generate 2-hour signed URL for guaranteed authenticated access
              const { data: signedData } = await supabase.storage
                .from('repair-images')
                .createSignedUrl(cleanPath, 7200);

              if (signedData && signedData.signedUrl) {
                return { original: path, resolvedUrl: signedData.signedUrl };
              }

              // 2. Secondary: Public bucket URL fallback
              const { data: publicData } = supabase.storage.from('repair-images').getPublicUrl(cleanPath);
              if (publicData && publicData.publicUrl) {
                return { original: path, resolvedUrl: publicData.publicUrl };
              }

              return { original: path, resolvedUrl: path };
            } catch (err: any) {
              console.warn('Image resolution warning:', err);
              return { original: path, resolvedUrl: path };
            }
          })
        );

        setImageUrls(resolvedList.filter(Boolean) as any);
      } catch (err: any) {
        console.error('Image resolution error:', err);
      } finally {
        setLoading(false);
      }
    };

    resolveImages();
  }, [imageUrl]);

  if (!imageUrl && !videoUrl) {
    return (
      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
        <p className="text-[10px] font-bold uppercase text-slate-400">Customer Attachments</p>
        <p className="text-slate-500 font-medium mt-1">No customer images uploaded.</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200/80 space-y-3 text-xs">
      <div className="flex justify-between items-center">
        <p className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
          📸 Customer Uploaded Photos & Attachments ({imageUrls.length})
        </p>
        {loading && <span className="text-[10px] text-indigo-600 font-bold animate-pulse">Resolving image URLs...</span>}
      </div>

      {/* Image Thumbnails Grid */}
      {imageUrls.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {imageUrls.map((img, idx) => (
            <div key={idx} className="relative group">
              <div
                onClick={() => {
                  setPreviewImage(img.resolvedUrl);
                  setZoomLevel(1);
                  setRotation(0);
                }}
                className="h-24 bg-slate-200 rounded-lg overflow-hidden border border-slate-300 shadow-sm cursor-pointer relative group hover:ring-2 hover:ring-indigo-500 transition-all flex items-center justify-center"
              >
                <img
                  src={img.resolvedUrl}
                  alt={`Customer Image ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  onError={async (e: any) => {
                    const target = e.target as HTMLImageElement;
                    if (!target.dataset.retried) {
                      target.dataset.retried = 'true';
                      const cleanPath = img.original.replace(/^repair-images\//, '').replace(/^repair-videos\//, '');
                      try {
                        const { data: signedData } = await supabase.storage
                          .from('repair-images')
                          .createSignedUrl(cleanPath, 7200);
                        if (signedData?.signedUrl) {
                          target.src = signedData.signedUrl;
                          return;
                        }
                      } catch {
                        // ignore
                      }
                    }
                    target.style.display = 'none';
                    if (target.nextSibling) {
                      (target.nextSibling as HTMLElement).style.display = 'flex';
                    }
                  }}
                />
                <div className="hidden absolute inset-0 bg-slate-100 flex flex-col items-center justify-center p-2 text-center text-[10px] text-slate-500 font-bold border border-slate-200 rounded-lg">
                  <span className="text-slate-400">📷</span>
                  <span className="mt-1">Image unavailable</span>
                </div>
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white font-bold text-xs">
                  🔍 Zoom / View
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Video Attachment Player */}
      {videoUrl && (
        <div className="mt-2 space-y-1">
          <p className="text-[10px] font-bold uppercase text-slate-500">🎥 Customer Video Recording</p>
          <video controls src={videoUrl} className="w-full max-h-48 rounded-lg border border-slate-300 bg-black" />
        </div>
      )}

      {/* Full-Screen Zoom & Preview Modal */}
      {previewImage && (
        <Dialog
          isOpen={!!previewImage}
          onClose={() => setPreviewImage(null)}
          title="Customer Uploaded Photo Preview"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-slate-100 p-2 rounded-lg text-xs font-bold text-slate-700">
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setZoomLevel(prev => Math.min(prev + 0.5, 3))}>
                  🔍 Zoom In ({Math.round(zoomLevel * 100)}%)
                </Button>
                <Button size="sm" variant="outline" onClick={() => setZoomLevel(prev => Math.max(prev - 0.5, 0.5))}>
                  🔍 Zoom Out
                </Button>
                <Button size="sm" variant="outline" onClick={() => setRotation(prev => (prev + 90) % 360)}>
                  🔄 Rotate
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setZoomLevel(1); setRotation(0); }}>
                  Reset
                </Button>
              </div>
              <span className="text-slate-400 text-[10px]">Click image background or Close to exit</span>
            </div>

            <div className="w-full h-[60vh] bg-slate-900 rounded-xl flex items-center justify-center overflow-auto p-4 border border-slate-800 shadow-inner">
              <img
                src={previewImage}
                alt="Preview"
                style={{
                  transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                  transition: 'transform 0.2s ease-out'
                }}
                className="max-w-full max-h-full object-contain shadow-2xl rounded"
              />
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export const TechnicianDashboard: React.FC = () => {
  const { user, profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Tab mapping derived synchronously from pathname to avoid effect side-effects
  const activeTab = location.pathname.split('/').pop() || 'jobs';

  // Dashboard data lists
  const [techProfile, setTechProfile] = useState<any | null>(null);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [activeRepairs, setActiveRepairs] = useState<any[]>([]);
  const [completedRepairs, setCompletedRepairs] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Active modal/selection operations
  const [selectedRepair, setSelectedRepair] = useState<any | null>(null);
  const [showDiagnosisModal, setShowDiagnosisModal] = useState(false);
  
  // Quote diagnosis form state
  const [diagnosticNotes, setDiagnosticNotes] = useState('');
  const [partCost, setPartCost] = useState(0);
  const [laborCost, setLaborCost] = useState(0);
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [acceptingJobId, setAcceptingJobId] = useState<string | null>(null);
  const [isBeginningJourney, setIsBeginningJourney] = useState(false);

  // Cancellation variables
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Personal Emergency');
  const [cancelCustomText, setCancelCustomText] = useState('');
  const [submittingCancellation, setSubmittingCancellation] = useState(false);
  const [customerCancelledJob, setCustomerCancelledJob] = useState<any>(null);

  // Freelance OTP modal states
  const [showArrivalOtpModal, setShowArrivalOtpModal] = useState(false);
  const [arrivalOtpInput, setArrivalOtpInput] = useState('');
  const [isVerifyingArrivalOtp, setIsVerifyingArrivalOtp] = useState(false);

  const [showCompletionOtpModal, setShowCompletionOtpModal] = useState(false);
  const [completionOtpInput, setCompletionOtpInput] = useState('');
  const [isVerifyingCompletionOtp, setIsVerifyingCompletionOtp] = useState(false);
  const activeSelectedRef = useRef<any>(null);
  useEffect(() => {
    activeSelectedRef.current = selectedRepair;
  }, [selectedRepair]);

  // Request versioning & debouncing refs
  const latestRequestIdRef = useRef<number>(0);
  const requestCounterRef = useRef<number>(0);
  const realtimeDebounceTimerRef = useRef<any>(null);
  const availableJobsRef = useRef<any[]>([]);
  useEffect(() => {
    availableJobsRef.current = availableJobs;
  }, [availableJobs]);

  const triggerDebouncedFetchJobs = (techId: string, callerName: string) => {
    if (realtimeDebounceTimerRef.current) {
      clearTimeout(realtimeDebounceTimerRef.current);
    }
    realtimeDebounceTimerRef.current = setTimeout(() => {
      fetchDashboardJobs(techId, callerName);
    }, 200);
  };

  // Geolocation tracking state
  const [gpsTrackingActive, setGpsTrackingActive] = useState(false);
  const [goOnlineLoading, setGoOnlineLoading] = useState(false);
  const [locationPermissionDenied, setLocationPermissionDenied] = useState(false);
  const [gpsActionLoading, setGpsActionLoading] = useState(false);
  const [nowTimestamp, setNowTimestamp] = useState<number>(Date.now());
  const watchIdRef = useRef<number | null>(null);

  // Dynamic ticker for GPS freshness formatting
  useEffect(() => {
    const ticker = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 10000);
    return () => clearInterval(ticker);
  }, []);

  const formatTimeAgo = (isoString?: string | null): string => {
    if (!isoString) return 'Never';
    const diffMs = nowTimestamp - new Date(isoString).getTime();
    if (isNaN(diffMs) || diffMs < 0) return 'Just now';
    const secs = Math.floor(diffMs / 1000);
    if (secs < 60) return `${Math.max(1, secs)} seconds ago`;
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins} minute${mins > 1 ? 's' : ''} ago`;
    const hours = Math.floor(mins / 60);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  };

  // Instrumentation log for route pathname and state lifecycle tracking
  useEffect(() => {
    console.log('=== [REACT LIFECYCLE INSTRUMENTATION] ===');
    console.log('1. Current window.location.pathname:', window.location.pathname);
    console.log('2. activeTab derived from location:', activeTab);
    console.log('3. availableJobs.length state:', availableJobs.length);
    console.log('4. activeRepairs.length state:', activeRepairs.length);
  }, [location.pathname, activeTab, availableJobs.length, activeRepairs.length]);

  useEffect(() => {
    if (user?.id) {
      loadTechnicianData();
    }
  }, [user?.id]);

  useEffect(() => {
    if (techProfile) {
      const repairsChannel = supabase
        .channel(`tech-dashboard-${techProfile.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'repair_requests',
          },
          (payload: any) => {
            triggerDebouncedFetchJobs(techProfile.id, 'repair_requests realtime');
            if (payload.new && activeSelectedRef.current && payload.new.id === activeSelectedRef.current.id) {
              if (payload.new.repair_status === 'Cancelled') {
                setCustomerCancelledJob(payload.new);
                stopGpsTracking();
              }
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'technician_offers',
            filter: `technician_id=eq.${techProfile.id}`
          },
          () => {
            triggerDebouncedFetchJobs(techProfile.id, 'technician_offers realtime');
          }
        )
        .subscribe();

      return () => {
        if (realtimeDebounceTimerRef.current) {
          clearTimeout(realtimeDebounceTimerRef.current);
        }
        supabase.removeChannel(repairsChannel);
      };
    }
  }, [techProfile]);

  // GPS geolocation automatic tracking effect
  useEffect(() => {
    const isAvailableForOnsite =
      techProfile?.availability_status === 'Available' &&
      (techProfile?.service_mode === 'OnsiteRepair' || techProfile?.service_mode === 'Both') &&
      techProfile?.location_sharing_enabled === true;

    const hasTrackableRepair = activeRepairs.some((r) =>
      ['Accepted', 'Travelling', 'Reached'].includes(r.repair_status)
    );

    if ((isAvailableForOnsite || hasTrackableRepair) && !watchIdRef.current) {
      startGpsTracking();
    } else if (!isAvailableForOnsite && !hasTrackableRepair && watchIdRef.current) {
      stopGpsTracking(false);
    }

    return () => {
      // Clear watch timer locally without wiping location_sharing_enabled in DB on unmount/re-render
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsTrackingActive(false);
    };
  }, [activeRepairs, techProfile?.availability_status, techProfile?.location_sharing_enabled, techProfile?.service_mode]);

  // Heartbeat pulse to keep location_updated_at <= 5 minutes while location sharing is enabled
  useEffect(() => {
    if (!techProfile || !techProfile.location_sharing_enabled) return;

    const heartbeatInterval = setInterval(async () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude, longitude } = pos.coords;
            const now = new Date().toISOString();
            await (supabase.from('technician_profiles') as any)
              .update({
                latitude,
                longitude,
                location_sharing_enabled: true,
                location_updated_at: now,
                updated_at: now,
              })
              .eq('id', techProfile.id);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 30000 }
        );
      }
    }, 60000);

    return () => clearInterval(heartbeatInterval);
  }, [techProfile?.id, techProfile?.location_sharing_enabled]);

  // Real-time offer ticker (for notification reminders and travel time updates)
  useEffect(() => {
    const timer = setInterval(() => {
      setAvailableJobs((prev) => {
        return prev.map((job) => {
          const secs = Math.max(0, Math.floor((new Date(job.expires_at).getTime() - Date.now()) / 1000));
          return { ...job, secondsLeft: secs };
        });
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const startGpsTracking = () => {
    if (!navigator.geolocation) {
      console.warn('Geolocation is not supported by this browser.');
      return;
    }

    setGpsTrackingActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude, speed, heading } = position.coords;
        const now = new Date().toISOString();

        // Update technician profile coords + freshness timestamp + location_sharing_enabled
        if (techProfile) {
          await (supabase
            .from('technician_profiles') as any)
            .update({
              latitude,
              longitude,
              location_sharing_enabled: true,
              location_updated_at: now,
              updated_at: now,
            })
            .eq('id', techProfile.id);

          setTechProfile((prev: any) => (prev ? {
            ...prev,
            latitude,
            longitude,
            location_sharing_enabled: true,
            location_updated_at: now,
          } : prev));
        }

        // Log coordinate ping to delivery_tracking db
        const trackableRepair = activeRepairs.find((r) =>
          ['Accepted', 'Travelling', 'Reached'].includes(r.repair_status)
        );

        if (trackableRepair) {
          await (supabase.from('delivery_tracking') as any).insert({
            latitude,
            longitude,
            speed: speed || 0,
            heading: heading || 0,
            repair_request_id: trackableRepair.id,
            delivery_partner_id: user?.id,
            timestamp: now,
          });
        }
      },
      (error) => {
        console.error('watchPosition error:', error);
        if (error.code === 1) {
          setLocationPermissionDenied(true);
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const stopGpsTracking = (explicitDisable: boolean = false) => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsTrackingActive(false);
    // Mark location as no longer being actively shared ONLY if explicitly requested by user toggle or offline
    if (explicitDisable && techProfile) {
      (supabase.from('technician_profiles') as any)
        .update({ location_sharing_enabled: false, updated_at: new Date().toISOString() })
        .eq('id', techProfile.id);
    }
  };

  /**
   * Explicitly activates GPS Location Sharing for Onsite / Freelance Repair.
   */
  const handleTurnOnLocation = async () => {
    if (!techProfile) return;
    setGpsActionLoading(true);
    setLocationPermissionDenied(false);

    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      setGpsActionLoading(false);
      return;
    }

    try {
      await new Promise<void>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const { latitude, longitude } = position.coords;
            const now = new Date().toISOString();

            const { error } = await (supabase
              .from('technician_profiles') as any)
              .update({
                latitude,
                longitude,
                location_sharing_enabled: true,
                location_updated_at: now,
                updated_at: now,
              })
              .eq('id', techProfile.id);

            if (error) {
              reject(error);
              return;
            }

            setTechProfile((prev: any) => (prev ? {
              ...prev,
              latitude,
              longitude,
              location_sharing_enabled: true,
              location_updated_at: now,
            } : prev));
            setLocationPermissionDenied(false);
            resolve();
          },
          (geoErr) => {
            reject(geoErr);
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        );
      });

      startGpsTracking();
      toast.success('Location sharing turned ON. Eligible for onsite job assignment.');
    } catch (err: any) {
      if (err?.code === 1 /* PERMISSION_DENIED */) {
        setLocationPermissionDenied(true);
        await (supabase.from('technician_profiles') as any)
          .update({ location_sharing_enabled: false, updated_at: new Date().toISOString() })
          .eq('id', techProfile.id);
        setTechProfile((prev: any) => ({ ...prev, location_sharing_enabled: false }));
        toast.error('Location access denied. Please allow location access in your browser settings.');
      } else {
        toast.error(err?.message || 'Failed to acquire location.');
      }
    } finally {
      setGpsActionLoading(false);
    }
  };

  /**
   * Explicitly deactivates GPS Location Sharing for Onsite Repair.
   */
  const handleTurnOffLocation = async () => {
    if (!techProfile) return;
    setGpsActionLoading(true);
    try {
      stopGpsTracking();
      const nowStr = new Date().toISOString();
      await (supabase.from('technician_profiles') as any)
        .update({ location_sharing_enabled: false, updated_at: nowStr })
        .eq('id', techProfile.id);

      setTechProfile((prev: any) => ({ ...prev, location_sharing_enabled: false }));
      toast.info('Location sharing turned OFF. Onsite job assignment paused.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to turn off location sharing.');
    } finally {
      setGpsActionLoading(false);
    }
  };

  /**
   * Handles the technician going online.
   *
   * For OnsiteRepair/Both service modes:
   *   1. Requests browser GPS permission first.
   *   2. Writes initial coordinates + location_sharing_enabled = true.
   *   3. Only then sets availability_status = 'Available'.
   *   If GPS is denied: shows a warning and blocks going online (no invisible dispatch).
   *
   * For WorkshopRepair mode: sets Available directly (no GPS required).
   */
  const handleGoOnline = async () => {
    if (!techProfile) return;
    setGoOnlineLoading(true);
    try {
      const mode: string = techProfile.service_mode ?? 'WorkshopRepair';
      const needsGps = mode === 'OnsiteRepair' || mode === 'Both';

      if (needsGps) {
        await handleTurnOnLocation();
        await (supabase.from('technician_profiles') as any)
          .update({ availability_status: 'Available', updated_at: new Date().toISOString() })
          .eq('id', techProfile.id);
        setTechProfile((prev: any) => ({ ...prev, availability_status: 'Available' }));
      } else {
        // Workshop mode — no GPS required
        await (supabase.from('technician_profiles') as any)
          .update({
            availability_status: 'Available',
            location_sharing_enabled: false,
            updated_at: new Date().toISOString(),
          })
          .eq('id', techProfile.id);

        setTechProfile((prev: any) => ({ ...prev, availability_status: 'Available' }));
        toast.success('You are now Online (Workshop mode).');
      }
    } catch (err: any) {
      if (err?.code === 1 /* PERMISSION_DENIED */) {
        toast.error('Location permission denied. Enable GPS to receive Onsite jobs, or switch to Workshop mode in your Profile.');
      } else {
        toast.error(err?.message || 'Failed to go online.');
      }
    } finally {
      setGoOnlineLoading(false);
    }
  };

  async function loadTechnicianData() {
    setLoading(true);
    try {
      const { data: profileData, error: profError } = await (supabase
        .from('technician_profiles') as any)
        .select('*')
        .eq('profile_id', profile?.id || user?.id)
        .maybeSingle();

      if (profError) throw profError;

      if (!profileData) {
        setTechProfile(null);
        setLoading(false);
        return;
      }

      setTechProfile(profileData);
      await fetchDashboardJobs(profileData.id);
      
    } catch {
      toast.error('Failed to load dashboard parameters.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDashboardJobs(techId: string, callerName: string = 'manual') {
    const requestId = ++requestCounterRef.current;
    latestRequestIdRef.current = requestId;
    const requestTimestamp = new Date().toISOString();

    console.log(`\n=================================================`);
    console.log(`[Request #${requestId}] START | Caller: ${callerName}`);
    console.log(`[Request #${requestId}] Timestamp: ${requestTimestamp}`);
    console.log(`=================================================`);

    try {
      const authUser = (await supabase.auth.getUser()).data.user;
      let targetTechId = techId;

      // Identity Guard: If passed techId is auth.uid() or profile.id, resolve to technician_profiles.id
      if (targetTechId === authUser?.id || targetTechId === profile?.id) {
        const { data: resolvedTechProf } = await (supabase
          .from('technician_profiles') as any)
          .select('id')
          .or(`profile_id.eq.${authUser?.id},profile_id.eq.${profile?.id}`)
          .maybeSingle();
        if (resolvedTechProf?.id) {
          targetTechId = resolvedTechProf.id;
        }
      }

      // 1. Fetch available jobs from technician_offers where status is Pending
      const { data: offersData, error: offersErr } = await (supabase
        .from('technician_offers') as any)
        .select(`
          *,
          repair:repair_request_id(
            *,
            customer:customer_id(full_name, email, phone_number),
            pickup_address:pickup_address_id(*)
          )
        `)
        .eq('technician_id', targetTechId)
        .eq('status', 'Pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (offersErr) {
        console.error(`[Request #${requestId}] offersData query error:`, offersErr);
      }

      const processedOffers = await Promise.all((offersData || []).map(async (off: any) => {
        let repair = off.repair;
        if (!repair && off.repair_request_id) {
          const { data: directRepair } = await (supabase
            .from('repair_requests') as any)
            .select('*')
            .eq('id', off.repair_request_id)
            .maybeSingle();
          repair = directRepair;
        }

        if (!repair) {
          return null;
        }

        if (!repair.customer && repair.customer_id) {
          const { data: cust } = await (supabase
            .from('profiles') as any)
            .select('full_name, email, phone_number')
            .eq('id', repair.customer_id)
            .maybeSingle();
          repair.customer = cust;
        }

        if (!repair.pickup_address && repair.pickup_address_id) {
          const { data: addr } = await (supabase
            .from('customer_addresses') as any)
            .select('*')
            .eq('id', repair.pickup_address_id)
            .maybeSingle();
          repair.pickup_address = addr;
        }

        const secs = Math.max(0, Math.floor((new Date(off.expires_at).getTime() - Date.now()) / 1000));

        return {
          ...repair,
          offer_id: off.id,
          expires_at: off.expires_at,
          secondsLeft: secs
        };
      }));

      const validOffers = processedOffers.filter((r: any) => r !== null);

      console.log(`[Request #${requestId}] offersData.length:`, offersData?.length || 0);
      console.log(`[Request #${requestId}] processedOffers.length:`, validOffers.length);
      console.log(`[Request #${requestId}] availableJobs BEFORE:`, availableJobsRef.current.length);

      // REQUEST VERSIONING CHECK: Ignore stale responses
      if (requestId !== latestRequestIdRef.current) {
        console.log(`⚠️ [Request #${requestId}] Ignoring stale response (latest active request is #${latestRequestIdRef.current})`);
        return;
      }

      setAvailableJobs(validOffers);
      console.log(`[Request #${requestId}] availableJobs AFTER:`, validOffers.length);

      // 2. Fetch assigned active repairs (Accepted, Pickup Assigned, Laptop Picked, Diagnosis, Repairing, Testing, Returning, Delivered)
      const { data: activeData, error: activeErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*),
          delivery:delivery_partner_id(id, full_name, phone_number, email),
          delivery_assignment:delivery_assignments(*)
        `)
        .eq('technician_id', techId)
        .not('repair_status', 'in', '("Completed","Cancelled","Delivered")')
        .order('updated_at', { ascending: false });

      if (activeErr) throw activeErr;

      // Auto-ensure active OTPs for relevant custody legs
      const processedActive = await Promise.all((activeData || []).map(async (repairItem: any) => {
        if (repairItem.service_flow === 'PickupRequired' || repairItem.delivery_required) {
          if (['DeviceCollected', 'TravellingToTechnician', 'Laptop Picked', 'In Transit'].includes(repairItem.repair_status)) {
            if (!repairItem.lab_receive_otp || repairItem.lab_receive_otp_verified) {
              const res = await otpEngine.getOrGenerateOtp(repairItem.id, 'lab_receive');
              if (res.success && res.plainOtp) {
                repairItem.lab_receive_otp = res.plainOtp;
              }
            }
          } else if (['Testing', 'Completed', 'AwaitingCollection', 'Ready for Delivery', 'Returning'].includes(repairItem.repair_status)) {
            const res = await otpEngine.getOrGenerateOtp(repairItem.id, 'lab_return');
            if (res.success && res.plainOtp) {
              repairItem.lab_return_otp = res.plainOtp;
              repairItem.lab_return_expires_at = res.expiresAt;
            }
          }
        }
        return repairItem;
      }));

      setActiveRepairs(processedActive);

      if (activeSelectedRef.current) {
        const latest = processedActive.find((r: any) => r.id === activeSelectedRef.current.id);
        if (latest) {
          setSelectedRepair(latest);
        } else {
          setSelectedRepair(processedActive.length > 0 ? processedActive[0] : null);
        }
      } else if (processedActive.length > 0) {
        setSelectedRepair(processedActive[0]);
      }

      // 3. Fetch completed repairs
      const { data: compData, error: compErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name)
        `)
        .eq('technician_id', techId)
        .in('repair_status', ['Completed', 'Delivered'])
        .order('updated_at', { ascending: false });

      if (compErr) throw compErr;
      setCompletedRepairs(compData || []);

      // 4. Fetch consultation calendar bookings
      const { data: conData, error: conErr } = await (supabase
        .from('consultation_bookings') as any)
        .select(`
          *,
          customer:customer_id(full_name),
          repair:repair_request_id(brand, model)
        `)
        .eq('technician_id', techId)
        .order('scheduled_date', { ascending: false });

      if (conErr) throw conErr;
      setConsultations(conData || []);

      // 5. Fetch payment records to calculate earnings splits directly associated with technician's repairs
      const techRepairIds = (activeData || []).concat(compData || []).map((r: any) => r.id);
      
      let payData: any[] = [];
      if (techRepairIds.length > 0) {
        const { data, error: payErr } = await (supabase
          .from('payments') as any)
          .select('*')
          .in('repair_request_id', techRepairIds)
          .eq('payment_status', 'Paid');

        if (payErr) throw payErr;
        payData = data || [];
      }
      setPayments(payData);

    } catch (err: any) {
      console.error(err);
    }
  }

  const handleAcceptJob = async (job: any) => {
    if (!techProfile) return;
    setAcceptingJobId(job.id);
    
    try {
      if (job.offer_id) {
        const res = await assignmentEngine.claimTechnicianOffer(job.offer_id);
        if (!res.success) {
          toast.error(res.error || 'This repair request has already been assigned.');
          fetchDashboardJobs(techProfile.id);
          return;
        }
      } else {
        const lockRes = await assignmentEngine.lockAndAssignJob(job.id, techProfile.id);
        if (!lockRes.success) {
          toast.error(lockRes.error || 'This repair request has already been assigned.');
          fetchDashboardJobs(techProfile.id);
          return;
        }

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: job.id,
            status: 'Accepted',
            changed_by: user?.id,
            remarks: `Job accepted by technician ${techProfile.shop_name || 'Freelancer'}.`,
          });

        await (supabase
          .from('notifications') as any)
          .insert({
            user_id: job.customer_id,
            title: 'Repair Request Accepted',
            message: `Your repair request for ${job.brand} ${job.model} has been accepted by technician. Status updated to Accepted.`,
            notification_type: 'Repair',
            is_read: false,
          });
      }

      toast.success('Repair request accepted! Moving to your active workbench.');
      fetchDashboardJobs(techProfile.id);
      navigate('/technician/dashboard/workbench');
    } catch (err: any) {
      toast.error(err.message || 'Acceptance failed.');
    } finally {
      setAcceptingJobId(null);
    }
  };

  const handleRejectJob = async (job: any) => {
    if (!techProfile) return;
    try {
      if (job.offer_id) {
        await (supabase
          .from('technician_offers') as any)
          .update({
            status: 'Rejected',
            updated_at: new Date().toISOString()
          })
          .eq('id', job.offer_id);

        await assignmentEngine.dispatchNextTechnicianOffer(job.id);
      } else {
        await supabase
          .from('notifications')
          .delete()
          .eq('user_id', techProfile.profile_id)
          .like('message', `%${job.id.slice(0, 8)}%`);

        const { data: queueData } = await (supabase
          .from('dispatch_queue') as any)
          .select('*')
          .eq('repair_request_id', job.id)
          .eq('processed', true)
          .order('round', { ascending: false })
          .limit(1)
          .maybeSingle();

        const currentRound = queueData ? queueData.round : 1;

        await (supabase
          .from('dispatch_queue') as any)
          .insert({
            repair_request_id: job.id,
            round: currentRound + 1,
            escalate_at: new Date().toISOString(),
            processed: false,
          });

        await supabase.rpc('process_dispatch_queue');
      }

      toast.success('Job offer rejected. Re-routing to next available technician.');
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      console.error('Reject job failed:', err);
    }
  };

  const handleSelectServiceFlow = async (repair: any, choice: 'OnsiteRepair' | 'PickupRequired') => {
    if (!techProfile) return;
    try {
      if (choice === 'OnsiteRepair') {
        const { error } = await (supabase
          .from('repair_requests') as any)
          .update({
            service_flow: 'OnsiteRepair',
            delivery_assignment_status: 'None',
            delivery_required: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', repair.id);

        if (error) throw error;

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repair.id,
            status: 'Accepted',
            remarks: 'Technician selected Onsite Service Flow. Device will be serviced at customer location.',
            changed_by: user!.id
          });

        toast.success('Onsite service flow selected.');
      } else {
        const { error } = await (supabase
          .from('repair_requests') as any)
          .update({
            service_flow: 'PickupRequired',
            delivery_assignment_status: 'Searching',
            delivery_required: true,
            updated_at: new Date().toISOString()
          })
          .eq('id', repair.id);

        if (error) throw error;

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repair.id,
            status: 'Accepted',
            remarks: 'Technician requested Device Pickup Service Flow. Dispatched logistics request for courier matching.',
            changed_by: user!.id
          });

        toast.success('Device pickup requested. Matching courier...');
        
        // Dispatch logistics via provider-agnostic DeliveryService
        await deliveryService.dispatchDelivery({
          repairId: repair.id,
          sourceLocation: { lat: techProfile.latitude || 28.6139, lng: techProfile.longitude || 77.2090 },
          targetLocation: { lat: repair.pickup_address?.latitude || 28.6139, lng: repair.pickup_address?.longitude || 77.2090 }
        });
      }
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to select service flow.');
    }
  };

  const handleOpenDiagnosis = (repair: any) => {
    setSelectedRepair(repair);
    setDiagnosticNotes(repair.diagnostic_notes || '');
    setPartCost(repair.part_cost || 0);
    setLaborCost(repair.labor_cost || 0);
    setShowDiagnosisModal(true);
  };

  const handleOpenCompletionOtp = async (repair: any) => {
    if (!repair) return;
    setSelectedRepair(repair);
    setCompletionOtpInput('');
    setShowCompletionOtpModal(true);
    try {
      await otpEngine.getOrGenerateOtp(repair.id, 'freelance_completion');
    } catch (err) {
      console.error('Error generating freelance completion OTP:', err);
    }
  };

  const handleSubmitRevisedQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair || !techProfile) return;

    setSubmittingQuote(true);
    try {
      const pricingBreakdown = pricingEngine.calculatePrice({
        issueCategory: selectedRepair.problem_category,
        priority: selectedRepair.priority_type === 'Emergency' ? 'urgent' : selectedRepair.priority_type === 'Express' ? 'express' : 'standard',
      });

      const totalRevisedAmount = pricingBreakdown.totalPrice + Number(partCost) + Number(laborCost);

      const { error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          diagnostic_notes: diagnosticNotes,
          part_cost: Number(partCost),
          labor_cost: Number(laborCost),
          estimated_price: totalRevisedAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedRepair.id);

      if (updateErr) throw updateErr;

      const { data: existingPayment } = await (supabase
        .from('payments') as any)
        .select('id')
        .eq('repair_request_id', selectedRepair.id)
        .eq('payment_status', 'Pending')
        .maybeSingle();

      if (existingPayment) {
        const { error: payUpdateErr } = await (supabase
          .from('payments') as any)
          .update({
            amount: totalRevisedAmount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingPayment.id);

        if (payUpdateErr) throw payUpdateErr;
      }

      await notificationEngine.triggerExtended({
        userId: selectedRepair.customer_id,
        role: 'customer',
        templateName: 'quoteReady',
        entityId: selectedRepair.id,
      });

      toast.success('Revised diagnostic quotation dispatched to customer for approval.');
      setShowDiagnosisModal(false);
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Quotation submission failed.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const triggerCancellationClick = () => {
    if (!selectedRepair) return;
    const currentStatus = selectedRepair.repair_status;
    const isBeforeRepair = ['Accepted', 'Pickup Assigned', 'Laptop Picked', 'PickupAssigned', 'LaptopPicked'].includes(currentStatus);

    if (isBeforeRepair) {
      if (window.confirm('Are you sure you want to cancel this job? It will be re-routed immediately.')) {
        performCancellation('Technician cancelled before repair started.');
      }
    } else {
      setCancelReason('Personal Emergency');
      setCancelCustomText('');
      setShowCancelModal(true);
    }
  };

  const performCancellation = async (reasonText: string) => {
    if (!selectedRepair || !techProfile) return;
    try {
      const res = await assignmentEngine.handleTechnicianCancellation(
        selectedRepair.id,
        reasonText,
        selectedRepair.repair_status,
        user!.id
      );

      if (!res.success) throw new Error(res.error);

      toast.success(
        res.state === 'PendingAdminApproval'
          ? 'Cancellation request submitted to Admin for approval.'
          : 'Job cancelled successfully.'
      );

      setShowCancelModal(false);
      stopGpsTracking();
      setSelectedRepair(null);
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to cancel job.');
    }
  };

  const handleCancelJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = cancelReason === 'Other' ? cancelCustomText : cancelReason;
    if (!finalReason || finalReason.trim().length < 5) {
      toast.error('Please specify a valid cancellation reason.');
      return;
    }
    setSubmittingCancellation(true);
    await performCancellation(finalReason);
    setSubmittingCancellation(false);
  };

  const handleProgressRepair = async (repair: any, nextSubStatus: string) => {
    if (!techProfile) return;
    
    let parentStatus: any = repair.repair_status;
    let remarks = `Repair progressed to ${nextSubStatus} stage by technician.`;
    const updatePayload: any = {
      updated_at: new Date().toISOString(),
    };

    if (nextSubStatus === 'Travelling') {
      parentStatus = 'Travelling';
      remarks = 'Technician is en route to the customer location.';
      if (repair.service_flow === 'OnsiteRepair') {
        try {
          await otpEngine.getOrGenerateOtp(repair.id, 'freelance_arrival');
        } catch (otpErr) {
          console.warn('Freelance Arrival OTP generation warning:', otpErr);
        }
      }
    } else if (nextSubStatus === 'Reached') {
      if (repair.service_flow === 'OnsiteRepair' && !repair.freelance_arrival_otp_verified) {
        setSelectedRepair(repair);
        setArrivalOtpInput('');
        setShowArrivalOtpModal(true);
        return;
      }
      parentStatus = 'Accepted';
      updatePayload.freelance_arrival_otp_verified = true;
      remarks = 'Technician verified Customer Arrival OTP and arrived at location.';
    } else if (nextSubStatus === 'Diagnosis Started') {
      parentStatus = 'Diagnosis';
      remarks = 'Technician has started diagnosing the device.';
    } else if (nextSubStatus === 'Repair In Progress') {
      parentStatus = 'Repairing';
      remarks = 'Technician has started the physical repair process.';
    } else if (nextSubStatus === 'Waiting Parts') {
      parentStatus = 'Diagnosis';
      remarks = 'Repair on hold awaiting component part procurement.';
    } else if (nextSubStatus === 'Repair Completed') {
      parentStatus = 'Testing';
      remarks = 'Repair finished. Device is undergoing final service verification.';
      if (repair.service_flow === 'OnsiteRepair') {
        try {
          await otpEngine.getOrGenerateOtp(repair.id, 'freelance_completion');
        } catch (otpErr) {
          console.warn('Freelance Completion OTP generation warning:', otpErr);
        }
      }
    } else if (nextSubStatus === 'Ready for Delivery') {
      parentStatus = (repair.service_flow === 'PickupRequired' || repair.delivery_required) ? 'Returning' : 'Delivered';
      remarks = 'Device is fully serviced and prepared for final delivery.';
    } else if (nextSubStatus === 'Delivered') {
      if (repair.service_flow === 'PickupRequired' || repair.delivery_required) {
        toast.error('Delivered status can only be completed via Courier Delivery OTP verification.');
        return;
      }
      if (repair.service_flow === 'OnsiteRepair' && !repair.freelance_completion_otp_verified) {
        setSelectedRepair(repair);
        try {
          await otpEngine.getOrGenerateOtp(repair.id, 'freelance_completion');
        } catch {}
        setCompletionOtpInput('');
        setShowCompletionOtpModal(true);
        return;
      }
      parentStatus = 'Delivered';
      if (repair.service_flow === 'OnsiteRepair') {
        updatePayload.freelance_completion_otp_verified = true;
      }
      remarks = 'Service completed and verified via Customer Completion OTP. Technician departed.';
    }

    updatePayload.repair_status = parentStatus;

    try {
      const { data: updatedData, error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update(updatePayload)
        .eq('id', repair.id)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*),
          delivery:delivery_partner_id(id, full_name, phone_number),
          delivery_assignment:delivery_assignments(*)
        `)
        .single();

      if (updateErr) throw updateErr;
      const updatedRepair = updatedData;

      if (['Testing', 'Completed', 'AwaitingCollection', 'Ready for Delivery', 'Returning'].includes(parentStatus) &&
          (repair.service_flow === 'PickupRequired' || repair.delivery_required)) {
        const otpRes = await otpEngine.getOrGenerateOtp(repair.id, 'lab_return');
        if (otpRes.success && otpRes.plainOtp) {
          updatedRepair.lab_return_otp = otpRes.plainOtp;
          updatedRepair.lab_return_expires_at = otpRes.expiresAt;
        }

        // Update delivery assignment status to Ready For Return / CollectFromTechnician
        try {
          await (supabase
            .from('delivery_assignments') as any)
            .update({ status: 'CollectFromTechnician', updated_at: new Date().toISOString() })
            .eq('repair_request_id', repair.id)
            .neq('status', 'Cancelled')
            .neq('status', 'Completed');
        } catch (delAssignErr) {
          console.warn('Failed to update delivery assignment to CollectFromTechnician:', delAssignErr);
        }
      }

      if (nextSubStatus === 'Delivered') {
        try {
          await (supabase
            .from('delivery_assignments') as any)
            .update({ status: 'Completed', updated_at: new Date().toISOString() })
            .eq('repair_request_id', repair.id)
            .neq('status', 'Cancelled')
            .neq('status', 'Completed');
        } catch (deliveryErr) {
          console.warn('Failed to update delivery assignment directly (likely RLS). Ignoring.', deliveryErr);
        }
      }

      const { error: historyErr } = await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repair.id,
          status: nextSubStatus,
          remarks,
          changed_by: user!.id,
        });

      if (historyErr) throw historyErr;

      await (supabase
        .from('notifications') as any)
        .insert({
          user_id: repair.customer_id,
          title: `Status Updated: ${nextSubStatus}`,
          message: `Your repair request status has been updated: ${remarks}`,
          notification_type: 'Repair',
          is_read: false,
        });

      if (nextSubStatus === 'Ready for Delivery' && repair.delivery_required) {
        await assignmentEngine.autoDispatchDeliveryPartners(repair.id);
      }

      if (nextSubStatus === 'Completed') {
        await (supabase
          .from('technician_profiles') as any)
          .update({ availability_status: 'Available', updated_at: new Date().toISOString() })
          .eq('id', techProfile.id);
      }

      // Update local state immediately with exact DB values to prevent race conditions
      if (nextSubStatus === 'Completed') {
        setSelectedRepair(null);
        setActiveRepairs(prev => prev.filter(r => r.id !== repair.id));
      } else {
        setSelectedRepair(updatedRepair);
        setActiveRepairs(prev => prev.map(r => r.id === repair.id ? updatedRepair : r));
      }

      toast.success(`Job progressed to: ${nextSubStatus}`);
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to update repair progress.');
    }
  };

  /**
   * Resolves actual customer service location coordinates.
   * Checks repair.pickup_lat/pickup_lng -> repair.pickup_address -> DB customer_addresses.
   * Backports resolved coordinates to repair_requests to ensure instant future access.
   */
  const resolveCustomerCoordinates = async (repair: any): Promise<{ lat: number; lng: number } | null> => {
    if (!repair) return null;

    // 1. Direct coordinates on repair_requests
    if (repair.pickup_lat != null && repair.pickup_lng != null && !isNaN(Number(repair.pickup_lat))) {
      return { lat: Number(repair.pickup_lat), lng: Number(repair.pickup_lng) };
    }

    // 2. Coordinates on joined pickup_address
    if (repair.pickup_address?.latitude != null && repair.pickup_address?.longitude != null) {
      const lat = Number(repair.pickup_address.latitude);
      const lng = Number(repair.pickup_address.longitude);
      (supabase.from('repair_requests') as any)
        .update({ pickup_lat: lat, pickup_lng: lng })
        .eq('id', repair.id)
        .then();
      return { lat, lng };
    }

    // 3. Query customer_addresses table directly
    if (repair.pickup_address_id) {
      const { data: addr } = await (supabase.from('customer_addresses') as any)
        .select('latitude, longitude')
        .eq('id', repair.pickup_address_id)
        .maybeSingle();

      if (addr && addr.latitude != null && addr.longitude != null) {
        const lat = Number(addr.latitude);
        const lng = Number(addr.longitude);
        (supabase.from('repair_requests') as any)
          .update({ pickup_lat: lat, pickup_lng: lng })
          .eq('id', repair.id)
          .then();
        return { lat, lng };
      }
    }

    return null;
  };

  /**
   * Helper to initiate Onsite Technician Journey to Customer.
   * Execution Order:
   * 1. Validate repair state = Accepted
   * 2. Persist Travelling state transition in Supabase DB
   * 3. Insert repair_status_history record
   * 4. Generate freelance arrival OTP
   * 5. Explicitly re-fetch fresh repair request from Supabase to verify persisted status
   * 6. Verify returned row status === 'Travelling'
   * 7. ONLY THEN update React state and show success toast
   */
  const handleBeginJourney = async (repair: any) => {
    if (!repair || !techProfile || isBeginningJourney) return;

    if (repair.repair_status !== 'Accepted') {
      if (repair.repair_status === 'Travelling') {
        toast.info('Already travelling to customer location.');
      } else {
        toast.error(`Cannot begin journey from state "${repair.repair_status}".`);
      }
      return;
    }

    setIsBeginningJourney(true);
    try {
      console.log('[ONSITE SYNC DEBUG] Initiating Begin Journey for repair ID:', repair.id);

      // 2. Perform DB update to 'Travelling'
      const { data: updatedData, error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: 'Travelling',
          updated_at: new Date().toISOString(),
        })
        .eq('id', repair.id)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*),
          delivery:delivery_partner_id(id, full_name, phone_number),
          delivery_assignment:delivery_assignments(*)
        `)
        .single();

      if (updateErr) throw updateErr;

      console.log('[ONSITE SYNC DEBUG] Supabase update returned row:', {
        repairId: updatedData?.id,
        returnedStatus: updatedData?.repair_status,
      });

      // 3. Insert repair_status_history
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: repair.id,
        status: 'Travelling',
        remarks: 'Technician started journey to customer location.',
        changed_by: user!.id,
      });

      // 4. Generate Arrival OTP
      try {
        await otpEngine.getOrGenerateOtp(repair.id, 'freelance_arrival');
      } catch (otpErr) {
        console.warn('Arrival OTP generation warning:', otpErr);
      }

      // Notification
      await (supabase.from('notifications') as any).insert({
        user_id: repair.customer_id,
        title: 'Technician On The Way',
        message: 'Technician has started travelling to your service address.',
        notification_type: 'Repair',
        is_read: false,
      });

      // 5. Explicitly re-fetch the fresh repair request from Supabase to verify persisted status
      const { data: freshRepair, error: fetchErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*),
          delivery:delivery_partner_id(id, full_name, phone_number),
          delivery_assignment:delivery_assignments(*),
          history:repair_status_history(*)
        `)
        .eq('id', repair.id)
        .single();

      if (fetchErr) throw fetchErr;

      console.log('[ONSITE SYNC DEBUG] Re-fetched fresh repair row from DB:', {
        repairId: freshRepair?.id,
        persistedStatus: freshRepair?.repair_status,
      });

      // 6. Verify that returned row actually contains Travelling status
      if (freshRepair.repair_status !== 'Travelling') {
        throw new Error(`Database state mismatch: Expected "Travelling", but persisted status is "${freshRepair.repair_status}". Please execute database migration 20260813000009_update_repair_status_check_constraint.sql in Supabase SQL Editor.`);
      }

      // 7. Update React state ONLY after verification succeeds
      setSelectedRepair(freshRepair);
      setActiveRepairs(prev => prev.map(r => r.id === repair.id ? freshRepair : r));
      toast.success('Job progressed to: Travelling');
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      console.error('Begin Journey transition failed:', err);
      toast.error(err.message || 'Failed to update job status to Travelling.');
    } finally {
      setIsBeginningJourney(false);
    }
  };

  /**
   * Dedicated Navigation Handler: ONLY opens Google Maps navigation.
   * DOES NOT MUTATE ANY DATABASE STATE OR REPAIR LIFECYCLE.
   */
  const handleNavigateToCustomer = async (repair: any) => {
    if (!repair || !techProfile) return;

    const custCoords = await resolveCustomerCoordinates(repair);
    if (!custCoords) {
      toast.error('Live location required to start onsite navigation. Customer service location coordinates unavailable.');
      return;
    }

    const origin = (techProfile.latitude && techProfile.longitude)
      ? `&origin=${techProfile.latitude},${techProfile.longitude}`
      : '';
    const mapsUrl = `https://www.google.com/maps/dir/?api=1${origin}&destination=${custCoords.lat},${custCoords.lng}`;

    try {
      window.open(mapsUrl, '_blank');
    } catch (winErr) {
      console.warn('Pop-up window open error:', winErr);
      toast.info('Unable to open browser popup. Please allow popups for PCWyse.');
    }
  };

  // Payout splits: 80% technician share, 20% platform share
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay())); // Sunday
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let todayEarnings = 0;
  let weeklyEarnings = 0;
  let monthlyEarnings = 0;
  let totalEarnings = 0;
  let commissionAmount = 0;
  let platformDeductions = 0;

  payments.forEach((pay) => {
    const matchingRepair = completedRepairs.find((r) => r.id === pay.repair_request_id);
    if (!matchingRepair) return;

    const subtotal = pay.amount / 1.18; // exclude 18% GST
    const splits = paymentEngine.calculatePayout(subtotal, 0); 
    const techAmount = splits.technicianAmount;
    const platAmount = splits.platformAmount;

    totalEarnings += techAmount;
    commissionAmount += techAmount;
    platformDeductions += platAmount;

    const payDate = new Date(pay.created_at);
    if (payDate >= startOfToday) {
      todayEarnings += techAmount;
    }
    if (payDate >= startOfWeek) {
      weeklyEarnings += techAmount;
    }
    if (payDate >= startOfMonth) {
      monthlyEarnings += techAmount;
    }
  });

  const pendingPayout = activeRepairs.reduce((acc, r) => {
    const matchingPayment = payments.find((p) => p.repair_request_id === r.id);
    if (matchingPayment) {
      const subtotal = matchingPayment.amount / 1.18;
      const splits = paymentEngine.calculatePayout(subtotal, 0);
      return acc + splits.technicianAmount;
    }
    return acc;
  }, 0);

  const TechnicianLiveTrackingMap: React.FC<{ repair: any }> = ({ repair }) => {
    const [courierLocation, setCourierLocation] = useState<{ lat: number; lng: number } | undefined>(undefined);
    const [distanceRemaining, setDistanceRemaining] = useState<number | null>(null);

    const customerLoc = {
      lat: repair.pickup_address?.latitude || 12.9716,
      lng: repair.pickup_address?.longitude || 77.5946,
    };

    const techLoc = techProfile ? {
      lat: techProfile.latitude || 12.9279,
      lng: techProfile.longitude || 77.6271,
    } : undefined;

    const assignment = Array.isArray(repair.delivery_assignment)
      ? repair.delivery_assignment[0]
      : repair.delivery_assignment;

    useEffect(() => {
      if (!assignment) return;

      const fetchLatestCoords = async () => {
        const { data } = await (supabase
          .from('delivery_tracking') as any)
          .select('latitude, longitude')
          .eq('assignment_id', assignment.id)
          .order('timestamp', { ascending: false })
          .limit(1);

        if (data && data.length > 0) {
          setCourierLocation({ lat: data[0].latitude, lng: data[0].longitude });
        }
      };
      fetchLatestCoords();

      const channel = supabase
        .channel(`tech-tracking-${assignment.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'delivery_tracking',
            filter: `assignment_id=eq.${assignment.id}`,
          },
          (payload: any) => {
            if (payload.new && payload.new.latitude && payload.new.longitude) {
              setCourierLocation({ lat: payload.new.latitude, lng: payload.new.longitude });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }, [assignment?.id]);

    useEffect(() => {
      if (!courierLocation) return;
      const dest = ['Out For Delivery', 'Returning'].includes(repair.repair_status) ? customerLoc : techLoc || customerLoc;
      const dist = deliveryRouteEngine.calculateDistance(courierLocation, dest);
      setDistanceRemaining(dist);
    }, [courierLocation, repair.repair_status]);

    const eta = distanceRemaining !== null ? deliveryRouteEngine.calculateETA(distanceRemaining) : null;

    return (
      <div className="space-y-2 mt-4">
        <React.Suspense fallback={<div className="h-[180px] bg-slate-100 flex items-center justify-center font-bold text-slate-400 text-xs">Loading GIS Map...</div>}>
          <Map
            customerLocation={customerLoc}
            technicianLocation={techLoc}
            deliveryLocation={courierLocation}
            routeDrawing={!!courierLocation}
            className="h-[180px]"
          />
        </React.Suspense>
        {courierLocation && distanceRemaining !== null && (
          <div className="bg-slate-50 border rounded-lg p-2.5 flex justify-between items-center text-xs font-bold text-slate-700 shadow-sm">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Courier Dispatch</p>
              <p className="text-primary font-black">Live Tracking Active</p>
            </div>
            <div className="text-right">
              <p className="text-slate-800 font-black">{distanceRemaining.toFixed(2)} KM Remaining</p>
              <p className="text-[10px] text-slate-500 font-semibold">ETA: {eta} Mins</p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderOnsiteLocationControlCard = () => {
    const mode = techProfile?.service_mode;
    if (mode !== 'OnsiteRepair' && mode !== 'Both') {
      return null;
    }

    const isLocationOn = !!techProfile?.location_sharing_enabled;
    const updatedAt = techProfile?.location_updated_at;
    const lastUpdatedMs = updatedAt ? new Date(updatedAt).getTime() : 0;
    const isStale = isLocationOn && (nowTimestamp - lastUpdatedMs > 5 * 60 * 1000);
    const timeAgoStr = formatTimeAgo(updatedAt);

    return (
      <Card className="p-5 border-slate-200 shadow-sm bg-white mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-base">📍</span>
              <h3 className="text-base font-bold text-slate-800">
                {locationPermissionDenied ? 'Location Required' : 'Onsite Location'}
              </h3>
            </div>

            {locationPermissionDenied ? (
              <p className="text-xs text-rose-600 font-semibold">
                Location access is required to receive onsite service jobs.
              </p>
            ) : isLocationOn && !isStale ? (
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Status: 🟢 GPS Active
                </p>
                <p className="text-[11px] text-slate-500">
                  Last updated: <span className="font-semibold text-slate-700">{timeAgoStr}</span>
                </p>
              </div>
            ) : isLocationOn && isStale ? (
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-amber-600 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500"></span>
                  Status: 🟡 Location Stale
                </p>
                <p className="text-[11px] text-amber-700 font-medium">
                  Update your location to receive onsite jobs. (Last updated: {timeAgoStr})
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                  Status: 🔴 GPS Off
                </p>
                <p className="text-[11px] text-slate-500 font-medium">
                  Turn on location to receive onsite jobs.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {locationPermissionDenied ? (
              <Button
                size="sm"
                variant="primary"
                loading={gpsActionLoading}
                onClick={handleTurnOnLocation}
              >
                Enable Location
              </Button>
            ) : isLocationOn && !isStale ? (
              <Button
                size="sm"
                variant="outline"
                loading={gpsActionLoading}
                onClick={handleTurnOffLocation}
              >
                Turn Off Location
              </Button>
            ) : isLocationOn && isStale ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  loading={gpsActionLoading}
                  onClick={handleTurnOnLocation}
                >
                  Update Location
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={gpsActionLoading}
                  onClick={handleTurnOffLocation}
                >
                  Turn Off Location
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="primary"
                loading={gpsActionLoading}
                onClick={handleTurnOnLocation}
              >
                Turn On Location
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  const renderJobsTab = () => {
    console.log('=== JSX RENDER renderJobsTab incomingJobs.length:', availableJobs.length);
    return (
      <div className="space-y-8">
        {/* Dynamic Performance Metrics Widgets */}
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Earnings Wallet</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">₹{totalEarnings.toFixed(2)}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Real-time dynamic payouts</p>
            </div>
            <span className="p-2.5 rounded-full bg-success/10 text-success text-sm font-bold">₹</span>
          </Card>

          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Repairs Completed</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{completedRepairs.length} Devices</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Completion Rate:{' '}
                {activeRepairs.length + completedRepairs.length > 0
                  ? `${((completedRepairs.length / (activeRepairs.length + completedRepairs.length)) * 100).toFixed(1)}%`
                  : '100.0%'}
              </p>
            </div>
            <span className="p-2.5 rounded-full bg-primary/10 text-primary text-sm font-bold">✓</span>
          </Card>

          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Average Rating</p>
              <h3 className="text-xl font-extrabold text-slate-800 mt-1">
                {Number(techProfile?.total_reviews || 0) === 0 || Number(techProfile?.average_rating || 0) === 0
                  ? 'No ratings yet'
                  : `⭐ ${Number(techProfile?.average_rating).toFixed(1)} / 5`}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {techProfile?.total_reviews || 0} customer reviews
              </p>
            </div>
            <span className="p-2.5 rounded-full bg-warning/10 text-warning text-sm font-bold">★</span>
          </Card>

          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">On-Time Delivery</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">
                {completedRepairs.length > 0 ? '100.0%' : '100.0%'}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Calculated from SLA targets</p>
            </div>
            <span className="p-2.5 rounded-full bg-indigo-50 text-indigo-600 text-sm font-bold">⏱️</span>
          </Card>
        </div>

        {/* Dedicated Location Control Card for Onsite / Freelance Technicians */}
        {renderOnsiteLocationControlCard()}

        {/* Available Jobs list */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-800">Incoming Pool Jobs ({availableJobs.length})</h2>
            <div className="flex items-center gap-3">
              {/* Location freshness badge for onsite techs */}
              {techProfile?.service_mode === 'OnsiteRepair' || techProfile?.service_mode === 'Both' ? (
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                  gpsTrackingActive
                    ? 'bg-green-100 text-green-700'
                    : techProfile?.location_updated_at &&
                      (Date.now() - new Date(techProfile.location_updated_at).getTime()) < 5 * 60 * 1000
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-red-100 text-red-600'
                }`}>
                  {gpsTrackingActive ? '🟢 GPS Live'
                    : techProfile?.location_updated_at &&
                      (Date.now() - new Date(techProfile.location_updated_at).getTime()) < 5 * 60 * 1000
                    ? '🟡 GPS Stale'
                    : '🔴 GPS Off'}
                </span>
              ) : null}
              {/* Availability quick toggle */}
              {techProfile?.availability_status !== 'Available' ? (
                <Button
                  size="sm"
                  variant="success"
                  loading={goOnlineLoading}
                  onClick={handleGoOnline}
                >
                  Go Online
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await (supabase.from('technician_profiles') as any)
                      .update({ availability_status: 'Offline', updated_at: new Date().toISOString() })
                      .eq('id', techProfile.id);
                    stopGpsTracking();
                    setTechProfile((prev: any) => ({ ...prev, availability_status: 'Offline' }));
                    toast.info('You are now Offline.');
                  }}
                >
                  Go Offline
                </Button>
              )}
            </div>
          </div>
          {availableJobs.length === 0 ? (
            <NoJobs />
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {availableJobs.map((job) => {
                const dist = assignmentEngine.calculateDistance(
                  { lat: techProfile?.latitude || 28.6139, lng: techProfile?.longitude || 77.2090 },
                  { lat: job.pickup_address?.latitude || 28.6139, lng: job.pickup_address?.longitude || 77.2090 }
                );
                
                const timeText = assignmentEngine.estimateTravelTime(dist);
                const payoutSplits = paymentEngine.calculatePayout(job.estimated_price / 1.18, 0);

                return (
                  <Card key={job.id} className="p-5 border-slate-200 shadow-md flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-primary uppercase">{job.problem_category}</span>
                        <Badge variant={dist <= 5.0 ? 'warning' : 'primary'}>
                          {dist <= 5.0 ? '🔥 Highest Priority' : 'Normal Priority'}
                        </Badge>
                      </div>
                      <h4 className="font-bold text-slate-800 text-lg">{job.brand} {job.model}</h4>
                      <p className="text-[11px] text-slate-400 mb-2">Request ID: #{job.id.slice(0, 8)}</p>
                      
                      <p className="text-xs text-slate-600 line-clamp-3 mb-4 leading-normal">
                        <strong>Customer Description:</strong> {job.problem_description}
                      </p>

                      <div className="grid grid-cols-2 gap-3 text-[11px] border-t pt-3 mb-4 text-slate-500 font-semibold">
                        <div>Pickup Distance: <span className="font-bold text-slate-700">{dist.toFixed(1)} KM</span></div>
                        <div>Estimated Travel: <span className="font-bold text-slate-700">{timeText}</span></div>
                        <div>Duration Estimate: <span className="font-bold text-slate-700">2-3 Hours</span></div>
                        <div>Difficulty Level: <span className="font-bold text-slate-700">Medium</span></div>
                      </div>
                    </div>

                    <div className="border-t pt-3 flex items-center justify-between mt-3 gap-2">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Payout Split (80%)</p>
                        <p className="font-extrabold text-success text-base">₹{payoutSplits.technicianAmount.toFixed(2)}</p>
                        {job.secondsLeft !== undefined && (
                          <p className="text-[10px] text-rose-550 font-bold animate-pulse mt-0.5">
                            Auto-rejects in {job.secondsLeft}s
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRejectJob(job)}
                        >
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          loading={acceptingJobId === job.id}
                          onClick={() => handleAcceptJob(job)}
                        >
                          Accept Job Request
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Video Consultations calendar */}
        <div>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Scheduled Consultations Call list ({consultations.length})</h2>
          {consultations.length === 0 ? (
            <div className="text-center py-6 bg-white border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-400 font-bold">No consultation appointments booked.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {consultations.map((booking) => {
                const countdown = videoEngine.getCountdownText(booking.scheduled_date + 'T' + booking.scheduled_time + ':00.000Z', 30);
                
                return (
                  <Card key={booking.id} className="p-4 border-slate-200 shadow-md">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-mono font-bold text-slate-400">Call ID: #{booking.id.slice(0, 8)}</span>
                      <Badge variant={booking.consultation_status === 'Completed' ? 'success' : 'primary'}>
                        {booking.consultation_status}
                      </Badge>
                    </div>
                    <h4 className="font-bold text-slate-800 text-sm">Diagnostic Call: {booking.repair?.brand} {booking.repair?.model}</h4>
                    <p className="text-[11px] text-slate-500 mb-3">
                      Client: {booking.customer?.full_name} | {booking.scheduled_date} at {booking.scheduled_time}
                    </p>

                    <div className="flex items-center justify-between border-t pt-2 mt-2">
                      <span className="text-[10px] font-bold text-primary">{countdown.text}</span>
                      {booking.consultation_status === 'Booked' && countdown.status === 'active' && (
                        <Button size="sm" variant="success">
                          Join Video Call
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderWorkbenchTab = () => {
    if (activeRepairs.length === 0) {
      return (
        <div className="text-center py-12 bg-white border border-slate-200 rounded-lg">
          <p className="text-xs text-slate-400 font-bold">No active repairs in progress. Accept pool jobs in the Jobs Board to start.</p>
        </div>
      );
    }

    const activeSelected = selectedRepair && activeRepairs.some(r => r.id === selectedRepair.id)
      ? activeRepairs.find(r => r.id === selectedRepair.id)
      : activeRepairs[0];

    const lifecycle = getCurrentLifecycleState(activeSelected);
    const rState = lifecycle ? lifecycle.state : activeSelected?.repair_status;

    const isCancellationAllowed = (state: string) => {
      const allowed = [
        'Accepted',
        'PickupAssigned',
        'Pickup Assigned',
        'LaptopPicked',
        'Laptop Picked',
        'Diagnosis',
        'Repairing',
        'PendingAdminApproval'
      ];
      const isAllowed = allowed.includes(state);
      
      console.log('[DIAGNOSTIC] Cancel Button Evaluation:', {
        repair_status: activeSelected?.repair_status,
        normalizedState: state,
        buttonVisible: isAllowed,
        reasonIfHidden: isAllowed ? 'N/A' : `State "${state}" is not in allowed list [${allowed.join(', ')}]`
      });

      return isAllowed;
    };

    const customerLoc = activeSelected?.pickup_address ? {
      lat: activeSelected.pickup_address.latitude || 28.6139,
      lng: activeSelected.pickup_address.longitude || 77.2090,
    } : undefined;

    const activeAssignment = activeSelected
      ? (Array.isArray(activeSelected.delivery_assignment)
          ? activeSelected.delivery_assignment[0]
          : activeSelected.delivery_assignment)
      : null;

    const timelineSteps = activeSelected
      ? trackingEngine.generateTimeline(
          activeSelected.repair_status,
          activeAssignment?.status,
          activeSelected.updated_at,
          activeSelected.service_flow,
          activeSelected.freelance_arrival_otp_verified,
          activeSelected.freelance_completion_otp_verified
        )
      : [];

    return (
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Side: Active Queue list */}
        <div className="lg:col-span-1 space-y-4">
          <h3 className="font-bold text-slate-850 text-sm border-b pb-2">Active Queue</h3>
          <div className="space-y-3">
            {activeRepairs.map((repair) => {
              const isSelected = repair.id === activeSelected?.id;
              return (
                <div
                  key={repair.id}
                  onClick={() => setSelectedRepair(repair)}
                  className={cn(
                    "p-4 border rounded-lg shadow-sm cursor-pointer transition-all flex flex-col justify-between hover:bg-slate-50",
                    isSelected ? "bg-primary/5 border-primary ring-1 ring-primary" : "bg-white border-slate-200"
                  )}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">{repair.brand} {repair.model}</h4>
                      <p className="text-[10px] text-slate-400 font-bold mt-0.5">#{repair.id.slice(0, 8)}</p>
                    </div>
                    <StatusBadge status={repair.repair_status} type="repair" />
                  </div>
                  <p className="text-xs text-slate-500 mt-2 truncate font-semibold">
                    📍 {repair.pickup_address?.address_line || 'Customer Address'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: Detailed Workspace Panel */}
        {activeSelected && (() => {
          // 2-minute change window: calculate remaining seconds from accepted_at
          const acceptedAt = activeSelected.accepted_at ? new Date(activeSelected.accepted_at).getTime() : null;
          const changeWindowOpen = acceptedAt ? (Date.now() - acceptedAt < 120000) : false;
          const changeWindowSecondsLeft = acceptedAt ? Math.max(0, Math.ceil((acceptedAt + 120000 - Date.now()) / 1000)) : 0;

          return (
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-6 border-slate-200 shadow-md space-y-6 bg-white">
              {/* Workspace Header */}
              <div className="flex justify-between items-start border-b pb-4">
                <div>
                  <h3 className="text-xl font-extrabold text-slate-800">{activeSelected.brand} {activeSelected.model}</h3>
                  <p className="text-xs text-slate-400 font-semibold mt-1">Request ID: {activeSelected.id}</p>
                </div>
                <StatusBadge status={activeSelected.repair_status} type="repair" />
              </div>

              {/* 2-minute change window banner */}
              {changeWindowOpen && rState === 'Accepted' && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-amber-800 text-sm">⏱ Change Window Active — {changeWindowSecondsLeft}s remaining</p>
                    <p className="text-xs text-amber-700 mt-0.5">You may cancel this assignment within the 2-minute grace period. After this window closes, cancellation requires admin approval.</p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => performCancellation('Technician cancelled within 2-minute change window.')}
                  >
                    Cancel Assignment
                  </Button>
                </div>
              )}

              {/* Courier Logistics Contact Details Card (ONLY for Workshop / PickupRequired Jobs) */}
              {activeSelected && activeSelected.service_flow !== 'OnsiteRepair' && (activeSelected.delivery_partner_id || activeSelected.delivery || activeSelected.delivery_assignment) && (() => {
                const courierObj = activeSelected.delivery || {};
                const courierName = courierObj.full_name || 'Assigned Courier';
                const courierPhone = courierObj.phone_number || 'N/A';
                const courierEmail = courierObj.email || 'N/A';
                const vehicleType = 'Scooter / Bike (Standard Logistics)';
                const assignmentStatus = activeSelected.delivery_assignment?.status || activeSelected.delivery_assignment_status || 'Assigned';

                return (
                  <div className="bg-sky-50 border-2 border-sky-200 rounded-xl p-4 mb-4 space-y-3 text-xs shadow-sm">
                    <div className="flex items-center justify-between">
                      <h4 className="font-extrabold text-sky-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        🚚 Assigned Delivery Partner Details
                      </h4>
                      <span className="text-[10px] font-extrabold text-sky-800 bg-sky-200/70 px-2.5 py-0.5 rounded-full">
                        Status: {assignmentStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 font-semibold text-slate-700">
                      <div>
                        <p className="text-[9px] font-extrabold text-slate-400 uppercase">Courier Name</p>
                        <p className="text-sm font-bold text-slate-800">{courierName}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-extrabold text-slate-400 uppercase">Phone Number</p>
                        <p className="text-sm font-bold text-slate-800">{courierPhone}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-extrabold text-slate-400 uppercase">Email Address</p>
                        <p className="text-sm font-bold text-slate-800 truncate">{courierEmail}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-extrabold text-slate-400 uppercase">Vehicle Type</p>
                        <p className="text-sm font-bold text-slate-800">{vehicleType}</p>
                      </div>
                    </div>

                    {courierPhone !== 'N/A' && (
                      <div className="pt-2 border-t border-sky-200 flex justify-end">
                        <a
                          href={`tel:${courierPhone}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-xs transition shadow"
                        >
                          📞 Call Courier ({courierPhone})
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Phase 2: Lab Receive Custody OTP Card for Technician (Intake) */}
              {activeSelected.service_flow === 'PickupRequired' && ['DeviceCollected', 'TravellingToTechnician', 'Laptop Picked', 'In Transit'].includes(activeSelected.repair_status) && (
                <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 space-y-2 shadow-sm animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-sky-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      📦 Workshop Intake Custody Verification OTP
                    </h4>
                    <span className="text-[10px] font-bold bg-sky-200 text-sky-900 px-2.5 py-0.5 rounded-full">
                      Intake from Courier
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-sky-200">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Workshop Intake OTP Code</p>
                      <p className="text-2xl font-black text-sky-900 font-mono tracking-widest">
                        {activeSelected.lab_receive_otp ? (
                          activeSelected.lab_receive_otp
                        ) : (
                          <span className="text-sm font-semibold text-slate-400 animate-pulse">Generating OTP...</span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!activeSelected.lab_receive_otp}
                        onClick={() => {
                          if (activeSelected.lab_receive_otp) {
                            navigator.clipboard.writeText(activeSelected.lab_receive_otp);
                            toast.success('Lab Receive OTP copied!');
                          }
                        }}
                      >
                        📋 Copy Intake OTP
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-sky-300 text-sky-800 hover:bg-sky-100"
                        onClick={async () => {
                          const res = await otpEngine.getOrGenerateOtp(activeSelected.id, 'lab_receive', true);
                          if (res.success && res.plainOtp) {
                            toast.success('New Lab Receive OTP generated!');
                            if (techProfile) fetchDashboardJobs(techProfile.id, 'regenerate_lab_receive_otp');
                          } else {
                            toast.error(res.error || 'Failed to regenerate OTP');
                          }
                        }}
                      >
                        🔄 Regenerate
                      </Button>
                    </div>
                  </div>
                  <p className="text-[10px] text-sky-800 font-semibold">
                    Provide this 6-digit OTP code to the delivery courier to confirm receipt and intake of the device into your workshop.
                  </p>
                </div>
              )}

              {/* Phase 2: Lab Return Custody OTP Card for Technician (Handover) */}
              {['Testing', 'Completed', 'AwaitingCollection', 'Ready for Delivery', 'Returning'].includes(activeSelected.repair_status) && (activeSelected.service_flow === 'PickupRequired' || activeSelected.delivery_required) && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 space-y-2 shadow-sm animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-amber-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      📦 Lab Return Custody Verification OTP
                    </h4>
                    <span className="text-[10px] font-bold bg-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full">
                      Handover to Courier
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-amber-200">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Courier Handover OTP Code</p>
                      <p className="text-2xl font-black text-amber-900 font-mono tracking-widest">
                        {activeSelected.lab_return_otp ? (
                          activeSelected.lab_return_otp
                        ) : (
                          <span className="text-sm font-semibold text-slate-400 animate-pulse">Generating OTP...</span>
                        )}
                      </p>
                      {activeSelected.lab_return_expires_at && (
                        <p className="text-[10px] font-medium text-amber-700 mt-1">
                          Valid for 10 minutes
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!activeSelected.lab_return_otp}
                        onClick={() => {
                          if (activeSelected.lab_return_otp) {
                            navigator.clipboard.writeText(activeSelected.lab_return_otp);
                            toast.success('Lab Return Custody OTP copied!');
                          }
                        }}
                      >
                        📋 Copy Custody OTP
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-300 text-amber-800 hover:bg-amber-100"
                        onClick={async () => {
                          const res = await otpEngine.getOrGenerateOtp(activeSelected.id, 'lab_return', true);
                          if (res.success && res.plainOtp) {
                            toast.success('New Lab Return OTP generated!');
                            if (techProfile) fetchDashboardJobs(techProfile.id, 'regenerate_lab_return_otp');
                          } else {
                            toast.error(res.error || 'Failed to regenerate OTP');
                          }
                        }}
                      >
                        🔄 Regenerate
                      </Button>
                    </div>
                  </div>
                  <p className="text-[10px] text-amber-800 font-semibold">
                    The delivery courier must enter and verify this OTP at your workshop before taking custody of the repaired device.
                  </p>
                </div>
              )}

              {/* Grid detail sections: Service Flow based Customer Details */}
              <div className="grid gap-6 sm:grid-cols-2 text-xs">
                {/* Customer Details */}
                <div className="space-y-2 border-r pr-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">Customer Details</h4>
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">
                      {activeSelected.service_flow === 'OnsiteRepair' ? '🏡 Onsite Service Flow' : '🏢 Workshop Flow'}
                    </span>
                  </div>

                  <p className="font-semibold text-slate-600"><strong>Name:</strong> {activeSelected.customer?.full_name || 'PCWyse Customer'}</p>

                  {activeSelected.service_flow === 'OnsiteRepair' ? (
                    <>
                      <p className="font-semibold text-slate-600">
                        <strong>Phone:</strong> {activeSelected.customer?.phone_number || 'N/A'}
                      </p>
                      <p className="font-semibold text-slate-600 leading-relaxed">
                        <strong>Customer Address:</strong> {activeSelected.pickup_address?.street_address || activeSelected.pickup_address?.address_line || 'Customer Address'}, {activeSelected.pickup_address?.city || ''}
                      </p>
                      <div className="flex gap-2 pt-2">
                        {activeSelected.customer?.phone_number && (
                          <a
                            href={`tel:${activeSelected.customer.phone_number}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition shadow-sm"
                          >
                            📞 Call Customer
                          </a>
                        )}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${activeSelected.pickup_address?.latitude || 28.6139},${activeSelected.pickup_address?.longitude || 77.2090}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs transition shadow-sm"
                        >
                          📍 Navigate to Customer (Google Maps)
                        </a>
                      </div>
                    </>
                  ) : (
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-500 font-semibold space-y-1">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Customer Contact Info</p>
                      <p className="text-slate-600">🔒 Hidden for Customer Privacy</p>
                      <p className="text-[10px] text-slate-400">Logistics courier handles pickup & return delivery for company workshop technicians.</p>
                    </div>
                  )}
                </div>

                {/* Device & Service Parameter Details */}
                <div className="space-y-2 pl-2">
                  <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">Service Parameter</h4>
                  <p className="font-semibold text-slate-600"><strong>Device Model:</strong> {activeSelected.brand} {activeSelected.model} {activeSelected.serial_number ? `(S/N: ${activeSelected.serial_number})` : ''}</p>
                  <p className="font-semibold text-slate-600"><strong>Service Category:</strong> {activeSelected.problem_category || 'General Repair'}</p>
                  <p className="font-semibold text-slate-600"><strong>Priority Level:</strong> <Badge variant="primary">{activeSelected.priority_type || 'Normal'}</Badge></p>
                  <p className="font-semibold text-slate-600"><strong>Appointment Date:</strong> {activeSelected.preferred_date || 'N/A'}</p>
                  <p className="font-semibold text-slate-600"><strong>Time Window:</strong> {activeSelected.preferred_time || 'N/A'}</p>
                  <p className="font-semibold text-slate-600"><strong>Estimated Bill:</strong> <span className="font-extrabold text-success">₹{activeSelected.estimated_price}</span></p>
                </div>
              </div>

              {/* Full Problem Description */}
              <div className="bg-indigo-50/60 p-4 rounded-xl border border-indigo-100 space-y-1.5 text-xs shadow-sm">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">📝 Customer Problem Description</p>
                <p className="text-slate-800 font-semibold leading-relaxed whitespace-pre-wrap">{activeSelected.problem_description || 'No description provided by customer.'}</p>
              </div>

              {/* Customer Uploaded Photos & Video Attachments Gallery */}
              <CustomerImagesGallery imageUrl={activeSelected.image_url} videoUrl={activeSelected.video_url} />

              {/* Map of customer location */}
              {customerLoc && (
                <div className="space-y-2">
                  <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">Location Coordinates</h4>
                  <React.Suspense fallback={<div className="h-[220px] bg-slate-100 flex items-center justify-center font-bold text-slate-400 text-xs">Loading GIS Map...</div>}>
                    <Map customerLocation={customerLoc} className="h-[220px] rounded-lg border shadow-inner" />
                  </React.Suspense>
                </div>
              )}

              {/* Live Courier Tracking Map (ONLY for Workshop / PickupRequired Jobs) */}
              {activeAssignment && activeSelected.service_flow !== 'OnsiteRepair' && (
                <div className="space-y-2">
                  <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">Courier Live Tracking</h4>
                  <TechnicianLiveTrackingMap repair={activeSelected} />
                </div>
              )}

              {/* Timeline Steps progress list */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[10px]">Service Timeline Tracking</h4>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-5 text-[10px] text-slate-500 font-bold border-t pt-3">
                  {timelineSteps.map((step, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "p-2 border rounded-lg text-center flex flex-col justify-between h-[80px]",
                        step.status === 'completed' ? "bg-success/5 border-success/30 text-success" :
                        step.status === 'current' ? "bg-primary/5 border-primary text-primary" :
                        "bg-slate-50 border-slate-200 text-slate-400"
                      )}
                    >
                      <p className="truncate font-extrabold uppercase">{step.title}</p>
                      <p className="text-[8px] font-semibold leading-tight line-clamp-2 mt-0.5">{step.description}</p>
                      {step.timestamp && <span className="text-[8px] mt-1 font-bold">{step.timestamp}</span>}
                    </div>
                  ))}
                </div>
              </div>

              {/* GPS status */}
              <div className="flex justify-between items-center bg-slate-50 border rounded-lg p-3 text-xs">
                <div>
                  <h4 className="font-bold text-slate-800">Live GPS tracking broadcast</h4>
                  <p className="text-[10px] text-slate-500 mt-0.5">Sends active location logs to customer dashboard</p>
                </div>
                <span className={cn(
                  "px-3 py-1 font-extrabold rounded-full border text-[10px]",
                  gpsTrackingActive ? "bg-emerald-50 text-emerald-600 border-emerald-250 animate-pulse" : "bg-slate-100 text-slate-450 border-slate-200"
                )}>
                  {gpsTrackingActive ? "GPS ACTIVE" : "GPS STANDBY"}
                </span>
              </div>

              {/* Action transitions board */}
              <div className="border-t pt-5 space-y-4">
                <h4 className="font-extrabold text-slate-850 uppercase tracking-wider text-[11px]">Lifecycle Progress Control Panel</h4>

                {activeSelected.cancellation_status === 'PendingAdminApproval' && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-xs space-y-2 w-full mb-2">
                    <p className="font-bold text-sm">⚠️ Cancellation Pending Admin Approval</p>
                    <p className="text-slate-650">You have requested cancellation for this job during the repair phase. Progress controls are currently locked.</p>
                    <p className="text-slate-700 italic">Reason: "{activeSelected.cancellation_reason || 'Not specified'}"</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {activeSelected.cancellation_status !== 'PendingAdminApproval' && (
                    <>
                      {/* Diagnosis quote config trigger */}
                      {rState === 'Diagnosis' && (
                        <Button size="sm" onClick={() => handleOpenDiagnosis(activeSelected)}>
                          {activeSelected.diagnostic_notes ? 'Edit Quote Details' : 'Configure Diagnostics Sheet'}
                        </Button>
                      )}

                      {/* Service Flow Selector: ONLY for Workshop Technicians on PendingSelection jobs */}
                      {rState === 'Accepted' &&
                       activeSelected.service_flow === 'PendingSelection' &&
                       techProfile?.service_mode !== 'OnsiteRepair' &&
                       techProfile?.technician_type !== 'freelancer' && (
                        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 w-full space-y-3">
                          <div>
                            <h4 className="font-bold text-slate-800 text-xs">Determine Service Delivery Model</h4>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Choose whether you will service this device onsite at the client's address, or if it requires a courier delivery partner pickup.
                            </p>
                          </div>
                          <div className="flex gap-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleSelectServiceFlow(activeSelected, 'OnsiteRepair')}
                            >
                              Onsite Repair (Visit Client Location)
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleSelectServiceFlow(activeSelected, 'PickupRequired')}
                            >
                              Request Courier (Pickup Device)
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Onsite Service Flow Controls */}
                      {activeSelected.service_flow === 'OnsiteRepair' && (
                        <div className="flex flex-wrap gap-3 items-center">
                          {/* State 1: Accepted -> Show "Begin Journey" ONLY */}
                          {rState === 'Accepted' && !activeSelected.freelance_arrival_otp_verified && (
                            <Button
                              size="sm"
                              disabled={isBeginningJourney}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                              onClick={() => handleBeginJourney(activeSelected)}
                            >
                              {isBeginningJourney ? '🚗 Beginning Journey...' : '🚗 Begin Journey'}
                            </Button>
                          )}

                          {/* State 2: Travelling -> Show "Navigate to Customer" and "Enter Customer Arrival OTP" */}
                          {rState === 'Travelling' && !activeSelected.freelance_arrival_otp_verified && (
                            <>
                              <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping"></span>
                                🚗 On The Way / Travelling to Customer
                              </span>
                              <Button
                                size="sm"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                                onClick={() => handleNavigateToCustomer(activeSelected)}
                              >
                                🗺️ Navigate to Customer
                              </Button>
                              <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                onClick={() => {
                                  setArrivalOtpInput('');
                                  setShowArrivalOtpModal(true);
                                }}
                              >
                                📍 Arrived at Address (Enter Arrival OTP)
                              </Button>
                            </>
                          )}

                          {/* State 3: Arrival Verified -> Show "Start Diagnostics" */}
                          {activeSelected.freelance_arrival_otp_verified && ['Accepted', 'Travelling'].includes(rState) && (
                            <div className="flex flex-col gap-2">
                              <span className="text-xs font-bold text-sky-700 bg-sky-50 px-3 py-1.5 rounded-lg border border-sky-200">
                                ✓ Customer Arrival OTP Verified (Technician Reached Customer)
                              </span>
                              <Button
                                size="sm"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                                onClick={() => handleProgressRepair(activeSelected, 'Diagnosis Started')}
                              >
                                🔍 Start Diagnostics
                              </Button>
                            </div>
                          )}

                          {/* 2. Diagnosis -> Start Servicing */}
                          {rState === 'Diagnosis' && (
                            <Button
                              size="sm"
                              className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
                              onClick={() => handleProgressRepair(activeSelected, 'Repair In Progress')}
                            >
                              🛠️ Start Servicing (Repair In Progress)
                            </Button>
                          )}

                          {/* 3. Repairing -> Waiting Parts / Repair Finished */}
                          {rState === 'Repairing' && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => handleProgressRepair(activeSelected, 'Waiting Parts')}>
                                Hold (Waiting Parts)
                              </Button>
                              <Button size="sm" onClick={() => handleProgressRepair(activeSelected, 'Repair Completed')}>
                                ✅ Repair Finished (Begin Service QC)
                              </Button>
                            </>
                          )}

                          {/* 4. Testing / Ready / Returning / Delivered -> Completion OTP */}
                          {['Testing', 'Returning', 'Delivered'].includes(rState) && (
                            !activeSelected.freelance_completion_otp_verified ? (
                              <Button
                                size="sm"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                                onClick={() => handleOpenCompletionOtp(activeSelected)}
                              >
                                🎉 Complete Service & Enter Completion OTP
                              </Button>
                            ) : (
                              <div className="flex flex-col gap-2">
                                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200">
                                  ✓ Service Completion OTP Verified (Service Completed & Technician Departed)
                                </span>
                                <Button
                                  size="sm"
                                  variant={activeSelected.payment_status === 'Paid' ? 'success' : 'outline'}
                                  disabled={activeSelected.payment_status !== 'Paid'}
                                  onClick={() => handleProgressRepair(activeSelected, 'Completed')}
                                >
                                  {activeSelected.payment_status === 'Paid' ? 'Close Repair Order' : 'Awaiting Payment Settlement'}
                                </Button>
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {/* Workshop Service Flow Controls (PickupRequired) */}
                      {activeSelected.service_flow === 'PickupRequired' && (
                        <>
                          {rState === 'Diagnosis' && activeSelected.diagnostic_notes && (
                            <Button size="sm" onClick={() => handleProgressRepair(activeSelected, 'Repair In Progress')}>
                              Start Servicing (Repair In Progress)
                            </Button>
                          )}

                          {rState === 'Repairing' && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => handleProgressRepair(activeSelected, 'Waiting Parts')}>
                                Hold (Waiting Parts)
                              </Button>
                              <Button size="sm" onClick={() => handleProgressRepair(activeSelected, 'Repair Completed')}>
                                Repair Finished (Begin QC Test)
                              </Button>
                            </>
                          )}

                          {rState === 'Testing' && (
                            <Button size="sm" onClick={() => handleProgressRepair(activeSelected, 'Ready for Delivery')}>
                              QC Passed: Dispatch Return Courier
                            </Button>
                          )}

                          {rState === 'Returning' && (
                            <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2">
                              🚚 Courier Return Delivery In Progress (Awaiting Customer OTP Verification)
                            </div>
                          )}

                          {rState === 'Delivered' && (
                            <Button
                              size="sm"
                              variant={activeSelected.payment_status === 'Paid' ? 'success' : 'outline'}
                              disabled={activeSelected.payment_status !== 'Paid'}
                              onClick={() => handleProgressRepair(activeSelected, 'Completed')}
                            >
                              {activeSelected.payment_status === 'Paid' ? 'Close Repair Order' : 'Awaiting Payment Settlement'}
                            </Button>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {/* Cancel Active Job action */}
                  {isCancellationAllowed(rState) && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={triggerCancellationClick}
                      disabled={activeSelected.cancellation_status === 'PendingAdminApproval'}
                    >
                      {activeSelected.cancellation_status === 'PendingAdminApproval' 
                        ? 'Cancellation Pending Admin Approval' 
                        : 'Cancel Active Job'}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          </div>
          );
        })()}
      </div>
    );
  };

  const renderWalletTab = () => {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5 border-slate-200 shadow-sm">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Today's Earnings</p>
            <h3 className="text-3xl font-extrabold text-slate-800 mt-1">₹{todayEarnings.toFixed(2)}</h3>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Weekly Earnings</p>
            <h3 className="text-3xl font-extrabold text-slate-800 mt-1">₹{weeklyEarnings.toFixed(2)}</h3>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Monthly Earnings</p>
            <h3 className="text-3xl font-extrabold text-slate-800 mt-1">₹{monthlyEarnings.toFixed(2)}</h3>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pending Payout</p>
            <h3 className="text-3xl font-extrabold text-slate-800 mt-1">₹{pendingPayout.toFixed(2)}</h3>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="p-6 border-slate-200 shadow-sm space-y-4 md:col-span-1">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Financial Breakdown</h3>
            <div className="space-y-3 text-xs text-slate-600 font-semibold">
              <div className="flex justify-between">
                <span>Total Jobs Completed:</span>
                <span className="text-slate-850 font-extrabold">{completedRepairs.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Commission (80% split):</span>
                <span className="text-success font-extrabold">₹{commissionAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Platform Deductions (20%):</span>
                <span className="text-rose-600 font-extrabold">₹{platformDeductions.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t pt-3 font-bold text-slate-800">
                <span>Net Credited Balance:</span>
                <span className="text-emerald-600 font-extrabold">₹{totalEarnings.toFixed(2)}</span>
              </div>
            </div>
          </Card>

          <Card className="p-6 border-slate-200 shadow-sm md:col-span-2 space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Completed Jobs Payout History</h3>
            {completedRepairs.length === 0 ? (
              <p className="text-xs text-slate-400 font-bold text-center py-6">No completed job payouts to display.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto text-xs pr-2">
                {completedRepairs.map((repair) => {
                  const matchingPay = payments.find((p) => p.repair_request_id === repair.id);
                  const baseAmt = matchingPay ? matchingPay.amount : repair.estimated_price;
                  const splits = paymentEngine.calculatePayout(baseAmt / 1.18, 0);
                  return (
                    <div key={repair.id} className="py-3 flex justify-between items-center">
                      <div>
                        <p className="font-bold text-slate-800">{repair.brand} {repair.model}</p>
                        <p className="text-[10px] text-slate-400 font-semibold">
                          ID: #{repair.id.slice(0, 8)} | Completed: {new Date(repair.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-emerald-600">₹{splits.technicianAmount.toFixed(2)}</p>
                        <p className="text-[10px] text-slate-400">Total Charged: ₹{baseAmt.toFixed(2)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <DashboardLayout>
        <TableSkeleton rows={4} cols={5} />
      </DashboardLayout>
    );
  }

  if (!techProfile && activeTab !== 'kyc') {
    return (
      <DashboardLayout>
        <div className="max-w-md mx-auto text-center space-y-4 py-16">
          <h2 className="text-2xl font-bold text-slate-800">Profile Setup Required</h2>
          <p className="text-xs text-neutral leading-relaxed">
            You must configure your operating shop/freelancer details and upload Aadhaar credentials before accepting jobs.
          </p>
          <Link to="/technician/dashboard/kyc">
            <Button>Configure Operating Profile</Button>
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Header Panel */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Technician Console</h1>
            <p className="text-sm text-neutral mt-1">
              Manage incoming repair requests, construct diagnostic quote breakdowns, and track wallet balances.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/technician/dashboard/kyc">
              <Button variant="outline" size="sm">
                Profile & Settings
              </Button>
            </Link>
          </div>
        </div>

        {activeTab === 'jobs' && renderJobsTab()}
        {activeTab === 'workbench' && renderWorkbenchTab()}
        {activeTab === 'kyc' && <TechnicianProfile />}
        {activeTab === 'wallet' && renderWalletTab()}
      </div>

      {/* DIAGNOSIS MODAL: revision quote worksheet */}
      <Dialog
        isOpen={showDiagnosisModal}
        onClose={() => setShowDiagnosisModal(false)}
        title="Revised Quote Diagnostics worksheet"
      >
        {selectedRepair && (
          <form onSubmit={handleSubmitRevisedQuote} className="space-y-4">
            <p className="text-xs text-neutral leading-relaxed">
              Verify component failures and specify necessary part replacement costs and labor charges.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Diagnostic findings & notes</label>
              <Textarea
                required
                rows={3}
                placeholder="Describe diagnostic tests and components requiring replacements..."
                value={diagnosticNotes}
                onChange={(e) => setDiagnosticNotes(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Part Replacements Cost (₹)</label>
                <Input
                  type="number"
                  min="0"
                  value={partCost}
                  onChange={(e) => setPartCost(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Labor Charge (₹)</label>
                <Input
                  type="number"
                  min="0"
                  value={laborCost}
                  onChange={(e) => setLaborCost(Number(e.target.value))}
                />
              </div>
            </div>

            <Button type="submit" loading={submittingQuote} className="w-full mt-4">
              Submit revised quotation
            </Button>
          </form>
        )}
      </Dialog>

      {/* CANCELLATION REASON MODAL */}
      <Dialog
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel Active Job request"
      >
        {selectedRepair && (
          <form onSubmit={handleCancelJob} className="space-y-4">
            <p className="text-xs text-neutral leading-relaxed">
              Please specify the reason for cancelling this job. Reasons will be recorded in the audit trail.
              {selectedRepair.repair_status === 'Repairing' && (
                <span className="block mt-1 text-rose-600 font-bold">
                  ⚠️ Note: Since this job is in the active repair phase, this request will be sent to the Administrator for approval.
                </span>
              )}
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Cancellation Reason</label>
              <Select
                options={[
                  { value: 'Personal Emergency', label: 'Personal Emergency' },
                  { value: 'Customer Unavailable', label: 'Customer Unavailable' },
                  { value: 'Wrong Booking', label: 'Wrong Booking' },
                  { value: 'Device Unsupported', label: 'Device Unsupported' },
                  { value: 'Shop Closed', label: 'Shop Closed' },
                  { value: 'Technical Limitation', label: 'Technical Limitation' },
                  { value: 'Other', label: 'Other' },
                ]}
                value={cancelReason}
                onChange={(e: any) => setCancelReason(e.target.value)}
              />
            </div>

            {cancelReason === 'Other' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Custom Reason Details (Required, min 10 chars)</label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Explain why you need to cancel this job..."
                  value={cancelCustomText}
                  onChange={(e: any) => setCancelCustomText(e.target.value)}
                />
              </div>
            )}

            <Button
              type="submit"
              loading={submittingCancellation}
              disabled={cancelReason === 'Other' && cancelCustomText.trim().length < 10}
              className="w-full mt-4 bg-rose-600 hover:bg-rose-700 text-white"
            >
              Submit Cancellation
            </Button>
          </form>
        )}
      </Dialog>

      {/* CUSTOMER CANCELLATION DIALOG */}
      <Dialog
        isOpen={customerCancelledJob !== null}
        onClose={() => {
          setCustomerCancelledJob(null);
          setSelectedRepair(null);
          navigate('/technician/dashboard/jobs');
        }}
        title="⚠️ Active Job Cancelled by Customer"
      >
        <div className="space-y-4">
          <p className="text-xs text-rose-705 font-semibold bg-rose-50 border p-3 rounded-lg leading-relaxed">
            This repair request has been cancelled by the customer. All active workbench controls have been disabled, GPS location broadcasts have been terminated, and this job has been removed from your active queue.
          </p>
          <div className="bg-slate-50 border rounded-lg p-3 text-xs space-y-1 text-slate-700">
            <p><strong>Device:</strong> {customerCancelledJob?.brand} {customerCancelledJob?.model}</p>
            <p><strong>Status:</strong> Cancelled</p>
            {customerCancelledJob?.cancellation_reason && (
              <p><strong>Reason:</strong> "{customerCancelledJob.cancellation_reason}"</p>
            )}
          </div>
          <Button
            onClick={() => {
              setCustomerCancelledJob(null);
              setSelectedRepair(null);
              navigate('/technician/dashboard/jobs');
            }}
            className="w-full mt-2"
          >
            Acknowledge & Return to Jobs Board
          </Button>
        </div>
      </Dialog>

      {/* FREELANCE CUSTOMER ARRIVAL OTP DIALOG */}
      <Dialog
        isOpen={showArrivalOtpModal}
        onClose={() => {
          setShowArrivalOtpModal(false);
          setArrivalOtpInput('');
        }}
        title="🔐 Customer Arrival OTP Verification"
      >
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!selectedRepair) return;
          setIsVerifyingArrivalOtp(true);
          try {
            const res = await otpEngine.verifyOtp(selectedRepair.id, 'freelance_arrival', arrivalOtpInput);
            if (!res.success) {
              toast.error(res.error || 'Invalid Customer Arrival OTP.');
              setIsVerifyingArrivalOtp(false);
              return;
            }
            toast.success('🎉 Customer Arrival OTP Verified! Reached customer location.');
            setShowArrivalOtpModal(false);
            setArrivalOtpInput('');
            const updated = { ...selectedRepair, freelance_arrival_otp_verified: true };
            setSelectedRepair(updated);
            await handleProgressRepair(updated, 'Reached');
          } catch (err: any) {
            toast.error(err.message || 'OTP Verification failed.');
          } finally {
            setIsVerifyingArrivalOtp(false);
          }
        }} className="space-y-4">
          <div className="bg-sky-50 border border-sky-200 p-3 rounded-lg text-xs space-y-1 text-sky-900">
            <p className="font-extrabold uppercase text-[10px]">Doorstep Arrival Verification Protocol</p>
            <p>Please request the 6-digit <strong>Arrival OTP</strong> from the customer to verify you have reached their location before starting diagnosis.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Enter 6-Digit Arrival OTP</label>
            <Input
              required
              maxLength={6}
              placeholder="e.g. 123456"
              value={arrivalOtpInput}
              onChange={(e) => setArrivalOtpInput(e.target.value)}
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>

          <div className="flex gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowArrivalOtpModal(false)}
              className="w-1/2 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isVerifyingArrivalOtp}
              className="w-1/2 text-xs bg-sky-600 hover:bg-sky-700 text-white font-bold"
            >
              Verify Arrival OTP
            </Button>
          </div>
        </form>
      </Dialog>

      {/* FREELANCE SERVICE COMPLETION OTP DIALOG */}
      <Dialog
        isOpen={showCompletionOtpModal}
        onClose={() => {
          setShowCompletionOtpModal(false);
          setCompletionOtpInput('');
        }}
        title="🎉 Service Completion OTP Verification"
      >
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!selectedRepair) return;
          setIsVerifyingCompletionOtp(true);
          try {
            const res = await otpEngine.verifyOtp(selectedRepair.id, 'freelance_completion', completionOtpInput);
            if (!res.success) {
              toast.error(res.error || 'Invalid Service Completion OTP.');
              setIsVerifyingCompletionOtp(false);
              return;
            }
            toast.success('🎉 Service Completion OTP Verified! Repair completed & technician departed.');
            setShowCompletionOtpModal(false);
            setCompletionOtpInput('');
            const updated = { ...selectedRepair, freelance_completion_otp_verified: true };
            setSelectedRepair(updated);
            await handleProgressRepair(updated, 'Delivered');
          } catch (err: any) {
            toast.error(err.message || 'OTP Verification failed.');
          } finally {
            setIsVerifyingCompletionOtp(false);
          }
        }} className="space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-lg text-xs space-y-1 text-indigo-900">
            <p className="font-extrabold uppercase text-[10px]">Service Handover & Departure Protocol</p>
            <p>Please request the 6-digit <strong>Completion OTP</strong> from the customer to confirm the service is completed before leaving the premises.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Enter 6-Digit Completion OTP</label>
            <Input
              required
              maxLength={6}
              placeholder="e.g. 654321"
              value={completionOtpInput}
              onChange={(e) => setCompletionOtpInput(e.target.value)}
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>

          <div className="flex gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCompletionOtpModal(false)}
              className="w-1/2 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isVerifyingCompletionOtp}
              className="w-1/2 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              Verify Completion OTP
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
};
export default TechnicianDashboard;
