/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { FileUpload } from '@/components/ui/FileUpload';
import { pricingEngine } from '@/services/engines/pricingEngine';
import type { IssueCategory, PriorityLevel } from '@/services/engines/pricingEngine';
import { fileEngine } from '@/services/engines/fileEngine';
import { auditEngine } from '@/utils/auditEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
import { Map } from '@/components/ui/Map';
const TOMORROW_DATE_STRING = new Date(Date.now() + 86400000).toISOString().split('T')[0];

const dataURLtoFile = (dataurl: string, filename: string): File => {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || '';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
};

export const RepairBookingWizard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Draft Recovery states
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [draftToRestore, setDraftToRestore] = useState<any>(null);
  const [isRestored, setIsRestored] = useState(false);

  // Wizard Steps: 1 to 7
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Fields State
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [category, setCategory] = useState<IssueCategory>('other');
  const [description, setDescription] = useState('');
  const [uploadedImage, setUploadedImage] = useState<File | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<File | null>(null);
  const [priority, setPriority] = useState<PriorityLevel>('standard');
  const [promoCode, setPromoCode] = useState('');

  // Date and Time selection
  const [preferredDate, setPreferredDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [preferredTime, setPreferredTime] = useState('10:00 AM - 01:00 PM');

  // Address states
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  
  // New address states
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [useNewAddress, setUseNewAddress] = useState(false);

  // Geocoding & Geolocation states
  const [latitude, setLatitude] = useState(12.9716);
  const [longitude, setLongitude] = useState(77.5946);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
        headers: {
          'Accept-Language': 'en',
          'User-Agent': 'PCWyseApp/1.0'
        }
      });
      const data = await response.json();
      if (data && data.address) {
        const addr = data.address;
        const street = addr.road || addr.suburb || addr.neighbourhood || '';
        const house = addr.house_number || addr.building || '';
        const line = [house, street, addr.amenity].filter(Boolean).join(', ') || data.display_name.split(',')[0];
        
        setAddressLine(line || '');
        setCity(addr.city || addr.town || addr.village || 'Bengaluru');
        setStateName(addr.state || 'Karnataka');
        setPostalCode(addr.postcode || '');
      }
      setLatitude(lat);
      setLongitude(lng);
    } catch (err) {
      console.error('Reverse geocoding failed:', err);
    }
  };

  const handleSearchAddress = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`, {
        headers: {
          'Accept-Language': 'en',
          'User-Agent': 'PCWyseApp/1.0'
        }
      });
      const data = await response.json();
      if (data && data.length > 0) {
        const result = data[0];
        const lat = parseFloat(result.lat);
        const lng = parseFloat(result.lon);
        await reverseGeocode(lat, lng);
        toast.success('Address located successfully!');
      } else {
        toast.warning('Location not found. Try entering coordinates or a broader search.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Search failed. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        await reverseGeocode(lat, lng);
        toast.success('Current location detected!');
      },
      (error) => {
        console.error(error);
        toast.error('Failed to detect location. Please check browser permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // File paths returned by FileEngine upload
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);


  async function fetchSavedAddresses() {
    try {
      const { data, error } = await (supabase
        .from('customer_addresses') as any)
        .select('*')
        .eq('customer_id', user?.id);

      if (error) throw error;
      setSavedAddresses(data || []);
      
      const def = data?.find((a: any) => a.is_default);
      if (def) {
        setSelectedAddressId(def.id);
      } else if (data && data.length > 0) {
        setSelectedAddressId(data[0].id);
      } else {
        setUseNewAddress(true);
      }
    } catch (err: any) {
      console.error(err);
    }
  }

  useEffect(() => {
    if (user) {
      fetchSavedAddresses();
    }
  }, [user]);

  // Load draft check on mount
  useEffect(() => {
    try {
      const draftJson = localStorage.getItem('booking_draft_v1');
      if (draftJson) {
        const parsed = JSON.parse(draftJson);
        // Expiry check: 24 hours
        if (parsed && parsed.timestamp && Date.now() - parsed.timestamp < 24 * 60 * 60 * 1000) {
          setDraftToRestore(parsed);
          setShowRestoreModal(true);
          return;
        } else {
          localStorage.removeItem('booking_draft_v1');
        }
      }
    } catch (err) {
      console.error('Failed to parse draft from localStorage:', err);
    }
    setIsRestored(true);
  }, []);

  const handleRestoreDraft = () => {
    if (!draftToRestore) {
      setIsRestored(true);
      setShowRestoreModal(false);
      return;
    }

    const d = draftToRestore;
    if (d.currentStep) setCurrentStep(d.currentStep);
    if (d.brand) setBrand(d.brand);
    if (d.model) setModel(d.model);
    if (d.serialNumber) setSerialNumber(d.serialNumber);
    if (d.category) setCategory(d.category);
    if (d.description) setDescription(d.description);
    if (d.priority) setPriority(d.priority);
    if (d.promoCode) setPromoCode(d.promoCode);
    if (d.preferredDate) setPreferredDate(d.preferredDate);
    if (d.preferredTime) setPreferredTime(d.preferredTime);
    if (d.selectedAddressId) setSelectedAddressId(d.selectedAddressId);
    if (d.addressLine) setAddressLine(d.addressLine);
    if (d.landmark) setLandmark(d.landmark);
    if (d.city) setCity(d.city);
    if (d.stateName) setStateName(d.stateName);
    if (d.postalCode) setPostalCode(d.postalCode);
    if (d.useNewAddress !== undefined) setUseNewAddress(d.useNewAddress);
    if (d.latitude) setLatitude(d.latitude);
    if (d.longitude) setLongitude(d.longitude);

    // Recreate files if available
    try {
      if (d.imageDraft && d.imageDraft.dataUrl) {
        const file = dataURLtoFile(d.imageDraft.dataUrl, d.imageDraft.name);
        setUploadedImage(file);
      }
      if (d.videoDraft && d.videoDraft.dataUrl) {
        const file = dataURLtoFile(d.videoDraft.dataUrl, d.videoDraft.name);
        setUploadedVideo(file);
      }
    } catch (err) {
      console.error('Failed to restore draft files:', err);
      toast.warning('Draft restored, but files could not be loaded. Please re-select them.');
    }

    toast.success('Previous booking draft restored!');
    setIsRestored(true);
    setShowRestoreModal(false);
  };

  const handleStartFresh = () => {
    localStorage.removeItem('booking_draft_v1');
    setIsRestored(true);
    setShowRestoreModal(false);
    toast.success('Started a new fresh booking.');
  };

  // Save draft automatically when any input changes
  useEffect(() => {
    if (!isRestored) return;

    const saveTimeout = setTimeout(async () => {
      try {
        const draft: any = {
          currentStep,
          brand,
          model,
          serialNumber,
          category,
          description,
          priority,
          promoCode,
          preferredDate,
          preferredTime,
          selectedAddressId,
          addressLine,
          landmark,
          city,
          stateName,
          postalCode,
          useNewAddress,
          latitude,
          longitude,
          timestamp: Date.now(),
        };

        // Asynchronously serialize files if present
        if (uploadedImage) {
          draft.imageDraft = {
            name: uploadedImage.name,
            type: uploadedImage.type,
          };
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(uploadedImage);
            });
            draft.imageDraft.dataUrl = dataUrl;
          } catch (err) {
            console.error('Failed to serialize image file:', err);
            draft.imageDraft.isLost = true;
          }
        }

        if (uploadedVideo) {
          draft.videoDraft = {
            name: uploadedVideo.name,
            type: uploadedVideo.type,
          };
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(uploadedVideo);
            });
            draft.videoDraft.dataUrl = dataUrl;
          } catch (err) {
            console.error('Failed to serialize video file:', err);
            draft.videoDraft.isLost = true;
          }
        }

        localStorage.setItem('booking_draft_v1', JSON.stringify(draft));
      } catch (err: any) {
        if (err.name === 'QuotaExceededError' || err.code === 22) {
          console.warn('LocalStorage quota exceeded. Saving draft metadata only.');
          try {
            const cleanDraftJson = localStorage.getItem('booking_draft_v1');
            if (cleanDraftJson) {
              const cleanDraft = JSON.parse(cleanDraftJson);
              if (cleanDraft.imageDraft) delete cleanDraft.imageDraft.dataUrl;
              if (cleanDraft.videoDraft) delete cleanDraft.videoDraft.dataUrl;
              localStorage.setItem('booking_draft_v1', JSON.stringify(cleanDraft));
            }
          } catch (e) {
            console.error('Failed to salvage draft metadata:', e);
          }
        } else {
          console.error('Failed to save booking draft:', err);
        }
      }
    }, 1000); // 1-second debounce

    return () => clearTimeout(saveTimeout);
  }, [
    isRestored,
    currentStep,
    brand,
    model,
    serialNumber,
    category,
    description,
    priority,
    promoCode,
    preferredDate,
    preferredTime,
    selectedAddressId,
    addressLine,
    landmark,
    city,
    stateName,
    postalCode,
    useNewAddress,
    latitude,
    longitude,
    uploadedImage,
    uploadedVideo,
  ]);

  // Pricing breakdown computed by pricingEngine
  const pricingBreakdown = pricingEngine.calculatePrice({
    issueCategory: category,
    priority: priority,
    distanceKm: 5, // Mock customer-to-hub distance
    discountCode: promoCode,
  });

  const handleNextStep = () => {
    // Basic step validation
    if (currentStep === 1 && (!brand || !model)) {
      toast.warning('Please enter your laptop brand and model name.');
      return;
    }
    if (currentStep === 2 && useNewAddress && (!addressLine || !city || !stateName || !postalCode)) {
      toast.warning('Please fill in all address details.');
      return;
    }
    if (currentStep === 2 && !useNewAddress && !selectedAddressId) {
      toast.warning('Please select a saved pickup address.');
      return;
    }
    if (currentStep === 4 && !description) {
      toast.warning('Please enter a detailed description of the laptop issue.');
      return;
    }
    setCurrentStep((prev) => Math.min(prev + 1, 7));
  };

  const handlePrevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleImageSelect = async (file: File) => {
    const check = fileEngine.validateFile(file, ['image/*'], 5);
    if (!check.isValid) {
      toast.error(check.error || 'Invalid image file.');
      return;
    }
    setUploadedImage(file);
    toast.success('Image selected.');
  };

  const handleVideoSelect = async (file: File) => {
    const check = fileEngine.validateFile(file, ['video/*'], 20);
    if (!check.isValid) {
      toast.error(check.error || 'Invalid video file.');
      return;
    }
    setUploadedVideo(file);
    toast.success('Video selected.');
  };

  const handleUploadFilesToStorage = async (): Promise<{ imagePath: string | null; videoPath: string | null } | null> => {
    setIsUploadingFiles(true);
    try {
      let imgPath: string | null = null;
      let vidPath: string | null = null;

      // 1. Upload Image if exists
      if (uploadedImage) {
        const path = `${user?.id}/${Date.now()}_${uploadedImage.name}`;
        const uploadRes = await fileEngine.uploadFile('repair-images', path, uploadedImage);
        if (!uploadRes.success) throw new Error(uploadRes.error);
        imgPath = uploadRes.filePath || null;
      }

      // 2. Upload Video if exists
      if (uploadedVideo) {
        const path = `${user?.id}/${Date.now()}_${uploadedVideo.name}`;
        const uploadRes = await fileEngine.uploadFile('repair-videos', path, uploadedVideo);
        if (!uploadRes.success) throw new Error(uploadRes.error);
        vidPath = uploadRes.filePath || null;
      }

      return { imagePath: imgPath, videoPath: vidPath };
    } catch (err: any) {
      toast.error(err.message || 'File upload failed.');
      return null;
    } finally {
      setIsUploadingFiles(false);
    }
  };

  const handleSubmitBooking = async () => {
    setIsSubmitting(true);

    // 1. Upload files first if selected
    const uploadedPaths = await handleUploadFilesToStorage();
    if (!uploadedPaths) {
      setIsSubmitting(false);
      return;
    }

    try {
      let finalAddressId = selectedAddressId;

      // 2. Insert new address if chosen
      if (useNewAddress) {
        const { data: addrData, error: addrError } = await (supabase
          .from('customer_addresses') as any)
          .insert({
            customer_id: user?.id,
            address_line: addressLine,
            landmark: landmark || null,
            city,
            state: stateName,
            postal_code: postalCode,
            latitude,
            longitude,
            is_default: savedAddresses.length === 0,
          })
          .select()
          .single();

        if (addrError) throw addrError;
        finalAddressId = addrData.id;
      }

      // 3. Map priority string
      const dbPriorityType = 
        priority === 'urgent' 
          ? 'Emergency' 
          : priority === 'express' 
          ? 'Express' 
          : 'Normal';

      // 4. Insert repair request record to Supabase
      const { data: repairData, error: repError } = await (supabase.from('repair_requests') as any)
        .insert({
          customer_id: user?.id,
          brand: brand,
          model: model,
          serial_number: serialNumber || null,
          problem_category: category,
          problem_description: description,
          estimated_price: pricingBreakdown.totalPrice,
          priority_type: dbPriorityType,
          pickup_address_id: finalAddressId,
          preferred_date: preferredDate,
          preferred_time: preferredTime,
          repair_status: 'Submitted',
          image_url: uploadedPaths.imagePath,
          video_url: uploadedPaths.videoPath,
        })
        .select()
        .single();

      if (repError) throw repError;

      const repairId = repairData.id;

      // 5. Create initial status history milestone log
      const { error: histError } = await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repairId,
          status: 'Submitted',
          remarks: 'Repair booking submitted via customer wizard.',
          changed_by: user?.id,
        });

      if (histError) throw histError;

      // 6. Create payment invoice entry in payments table
      const { error: payError } = await (supabase
        .from('payments') as any)
        .insert({
          repair_request_id: repairId,
          customer_id: user?.id,
          amount: pricingBreakdown.totalPrice,
          payment_type: 'Repair',
          payment_status: 'Pending',
        });

      if (payError) throw payError;

      // 7. Trigger notifications and audit logs
      await auditEngine.logRepairCreated(repairId, {
        userId: user!.id,
        role: 'customer',
        metadata: { brand, model },
      });

      await notificationEngine.triggerExtended({
        userId: user!.id,
        role: 'customer',
        templateName: 'repairSubmitted',
        entityId: repairId,
      });

      // 8. Auto-dispatch: find nearby eligible technicians and notify them
      await assignmentEngine.autoDispatchTechnicians(repairData, finalAddressId);

      localStorage.removeItem('booking_draft_v1');
      toast.success('Laptop repair request booked successfully!');
      navigate('/customer/dashboard');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Booking submission failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-2xl space-y-4 border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              📂 Continue Previous Booking?
            </h3>
            <p className="text-xs text-neutral leading-relaxed">
              We found an incomplete laptop repair booking draft from a previous session. Would you like to resume where you left off or start a fresh one?
            </p>
            {draftToRestore && (
              <div className="bg-slate-50 rounded p-3 text-xs text-slate-600 space-y-1 border border-slate-100">
                <p><strong>Device:</strong> {draftToRestore.brand} {draftToRestore.model || 'Unknown Model'}</p>
                <p><strong>Step:</strong> {draftToRestore.currentStep || 1} / 7</p>
                <p><strong>Saved on:</strong> {new Date(draftToRestore.timestamp).toLocaleString()}</p>
              </div>
            )}
            <div className="flex gap-3 justify-end pt-2">
              <Button variant="outline" size="sm" onClick={handleStartFresh}>
                Start Fresh
              </Button>
              <Button variant="primary" size="sm" onClick={handleRestoreDraft}>
                Continue Draft
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Wizard Progress Stepper */}
      <div className="flex items-center justify-between border-b pb-4 text-xs font-bold text-slate-500">
        <span>Step {currentStep} of 7</span>
        <div className="flex space-x-1.5">
          {Array(7)
            .fill(0)
            .map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-8 rounded transition-colors ${
                  i + 1 <= currentStep ? 'bg-primary' : 'bg-slate-200'
                }`}
              />
            ))}
        </div>
      </div>

      <Card className="p-6 border-slate-200 shadow-md">
        {/* STEP 1: Brand & Model Selection */}
        {currentStep === 1 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Device Selection</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Identify the manufacturer brand and model specifications of your laptop.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Laptop Brand</label>
              <Input
                required
                placeholder="e.g. Apple, Dell, HP, Lenovo"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Model Name</label>
              <Input
                required
                placeholder="e.g. MacBook Pro M2, XPS 15, Pavilion"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Serial Number (Optional)</label>
              <Input
                placeholder="e.g. S/N 123456789"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 2: Address Details */}
        {currentStep === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Pickup Address</h2>
            <p className="text-xs text-neutral">
              Specify where our delivery partner should pick up your laptop.
            </p>

            {savedAddresses.length > 0 && (
              <div className="flex items-center space-x-2 mb-4">
                <input
                  type="checkbox"
                  id="useNewAddress"
                  checked={useNewAddress}
                  onChange={(e) => setUseNewAddress(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                <label htmlFor="useNewAddress" className="text-xs font-bold text-slate-700">
                  Use a new pickup address
                </label>
              </div>
            )}

            {!useNewAddress && savedAddresses.length > 0 ? (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">Select Saved Address</label>
                <Select
                  options={savedAddresses.map((a) => ({
                    value: a.id,
                    label: `${a.address_line}, ${a.city}`,
                  }))}
                  value={selectedAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-3">
                {/* Geocoding Controls */}
                <div className="space-y-2 bg-slate-50 p-3 rounded-lg border">
                  <span className="text-xs font-bold text-slate-700 block">Locate Pickup Point on Map</span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex gap-2 flex-1">
                      <Input
                        placeholder="Search address or landmark..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearchAddress())}
                      />
                      <Button type="button" onClick={handleSearchAddress} disabled={isSearching} variant="outline" size="sm">
                        {isSearching ? 'Searching...' : 'Search'}
                      </Button>
                    </div>
                    <Button type="button" onClick={handleDetectLocation} variant="secondary" size="sm">
                      Detect Location
                    </Button>
                  </div>

                  <Map
                    customerLocation={{ lat: latitude, lng: longitude }}
                    onMarkerDragEnd={async (coords) => {
                      await reverseGeocode(coords.lat, coords.lng);
                    }}
                    className="h-[200px]"
                  />
                  <p className="text-[10px] text-slate-500 font-semibold">
                    📍 Lat: {latitude.toFixed(5)}, Lng: {longitude.toFixed(5)}. Drag the pin to adjust your precise pickup location.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Address Line</label>
                  <Input
                    required
                    placeholder="Flat No, Building, Street Name"
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Landmark (Optional)</label>
                  <Input
                    placeholder="e.g. near Metro Station"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">City</label>
                    <Input
                      required
                      placeholder="e.g. Bengaluru"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">State</label>
                    <Input
                      required
                      placeholder="e.g. Karnataka"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Postal Code</label>
                  <Input
                    required
                    placeholder="6-digit ZIP code"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Issue Component Category & Preferred Times */}
        {currentStep === 3 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Problem Category & Pickup Schedule</h2>
            <p className="text-xs text-neutral">
              Select the primary component group and choose a convenient pickup date/time.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Category</label>
              <Select
                options={[
                  { value: 'screen', label: 'Screen Damage / Display Flickers' },
                  { value: 'battery', label: 'Battery Issues / No Charging' },
                  { value: 'keyboard', label: 'Keyboard / Touchpad Malfunctions' },
                  { value: 'motherboard', label: 'Motherboard Failure / Boot loops' },
                  { value: 'liquid_damage', label: 'Spills / Liquid Intrusion' },
                  { value: 'software', label: 'OS Corruptions / Virus Removal' },
                  { value: 'other', label: 'Other hardware issues' },
                ]}
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Preferred Pickup Date</label>
                <Input
                  type="date"
                  min={TOMORROW_DATE_STRING} // tomorrow onwards
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Time Slot</label>
                <Select
                  options={[
                    { value: '10:00 AM - 01:00 PM', label: 'Morning (10 AM - 1 PM)' },
                    { value: '01:00 PM - 04:00 PM', label: 'Afternoon (1 PM - 4 PM)' },
                    { value: '04:00 PM - 07:00 PM', label: 'Evening (4 PM - 7 PM)' },
                  ]}
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Issue Description */}
        {currentStep === 4 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Detailed Issue Description</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Describe the events leading to the failure and all visible laptop error symptoms.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Problem Details</label>
              <Textarea
                required
                rows={5}
                placeholder="Describe how the issue occurred..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 5: Media Uploads */}
        {currentStep === 5 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Image & Video Evidence</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Upload clear images of hardware damage or a quick video explaining the malfunction.
            </p>
            
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Upload Image</label>
                <FileUpload accept="image/*" onFileSelect={handleImageSelect} />
                {uploadedImage && (
                  <p className="text-xs text-success font-semibold mt-1">✓ Selected: {uploadedImage.name}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Upload Video</label>
                <FileUpload accept="video/*" onFileSelect={handleVideoSelect} />
                {uploadedVideo && (
                  <p className="text-xs text-success font-semibold mt-1">✓ Selected: {uploadedVideo.name}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: Service Priority */}
        {currentStep === 6 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Service Priority Level</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Express and Urgent priorities speed up scheduling and diagnostic queues.
            </p>
            
            <div className="grid gap-3">
              {[
                { value: 'standard', label: 'Standard Service (3-5 business days)', desc: 'Regular queue handling.' },
                { value: 'express', label: 'Express Queue (+30% surcharge)', desc: 'Prioritized diagnostic assignment.' },
                { value: 'urgent', label: 'Urgent Dispatch (+60% surcharge)', desc: 'Immediate technician allocation.' },
              ].map((p) => (
                <label
                  key={p.value}
                  className={`flex flex-col p-4 border rounded-lg cursor-pointer transition-all hover:bg-slate-50 ${
                    priority === p.value ? 'border-primary bg-primary/5' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-800 text-sm">{p.label}</span>
                    <input
                      type="radio"
                      name="priority"
                      checked={priority === p.value}
                      onChange={() => setPriority(p.value as PriorityLevel)}
                    />
                  </div>
                  <span className="text-xs text-neutral leading-relaxed">{p.desc}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* STEP 7: Cost Estimation breakdown */}
        {currentStep === 7 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Initial Price Breakdown & Confirmation</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Calculated estimations based on diagnostic logistics, dispatch, and priority service levels.
            </p>
            
            {/* Promo code entry */}
            <div className="flex gap-2">
              <Input
                placeholder="Enter discount code (e.g. WELCOME10)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const check = pricingEngine.validatePromo(promoCode);
                  if (check.isValid) {
                    toast.success(`Coupon applied! ${check.discountPercentage}% off!`);
                  } else {
                    toast.error('Invalid promotion code.');
                  }
                }}
              >
                Apply
              </Button>
            </div>

            {/* Price items */}
            <div className="border border-slate-200 bg-slate-50 p-4 rounded-lg text-sm space-y-2 text-slate-600 font-bold">
              <div className="flex justify-between">
                <span>Base Service Rate:</span>
                <span>${pricingBreakdown.basePrice}</span>
              </div>
              <div className="flex justify-between">
                <span>Priority Surcharge:</span>
                <span>${pricingBreakdown.prioritySurcharge}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Logistics Fee:</span>
                <span>${pricingBreakdown.deliveryFee}</span>
              </div>
              <div className="flex justify-between">
                <span>Platform Commission Fee:</span>
                <span>${pricingBreakdown.platformFee}</span>
              </div>
              {pricingBreakdown.discountAmount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon Discount:</span>
                  <span>-${pricingBreakdown.discountAmount}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 border-t pt-2 font-extrabold">
                <span>Estimations Subtotal (Inc. 18% GST):</span>
                <span>${pricingBreakdown.totalPrice}</span>
              </div>
            </div>

            <div className="border border-slate-200 bg-white rounded-lg p-4 text-xs space-y-2 text-slate-600">
              <p><strong>Device:</strong> {brand} {model}</p>
              {serialNumber && <p><strong>Serial Number:</strong> {serialNumber}</p>}
              <p className="capitalize"><strong>Priority:</strong> {priority}</p>
              <p><strong>Problem Details:</strong> {description}</p>
              <p><strong>Pickup Schedule:</strong> {preferredDate} at {preferredTime}</p>
              {uploadedImage && <p className="text-success font-semibold">✓ Attachments: Image uploaded</p>}
              {uploadedVideo && <p className="text-success font-semibold">✓ Attachments: Video uploaded</p>}
            </div>
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div className="flex items-center justify-between border-t pt-5 mt-6">
          <Button
            variant="outline"
            onClick={handlePrevStep}
            disabled={currentStep === 1 || isSubmitting || isUploadingFiles}
          >
            Back
          </Button>
          
          {currentStep < 7 ? (
            <Button onClick={handleNextStep}>
              Next Step
            </Button>
          ) : (
            <Button
              onClick={handleSubmitBooking}
              loading={isSubmitting || isUploadingFiles}
            >
              Confirm & Book Order
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
export default RepairBookingWizard;
