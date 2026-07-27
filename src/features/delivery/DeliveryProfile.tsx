/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps */
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { FileUpload } from '@/components/ui/FileUpload';
import { fileEngine } from '@/services/engines/fileEngine';
import { cn } from '@/lib/utils';

export const DeliveryProfile: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();

  // Profile data states
  const [vehicleType, setVehicleType] = useState('Bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState('');
  const [rcNumber, setRcNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfscCode, setBankIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [operatingRadius, setOperatingRadius] = useState('10');
  const [availability, setAvailability] = useState('Offline');
  const [currentStatus, setCurrentStatus] = useState('Available');

  // Operating Profile UX Mode State
  const [isExistingProfile, setIsExistingProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<any>(null);

  // Documents upload state
  const [uploadedLicense, setUploadedLicense] = useState<File | null>(null);
  const [uploadedRc, setUploadedRc] = useState<File | null>(null);
  const [uploadedInsurance, setUploadedInsurance] = useState<File | null>(null);
  const [uploadedPolice, setUploadedPolice] = useState<File | null>(null);
  const [uploadedPhoto, setUploadedPhoto] = useState<File | null>(null);
  const [documents, setDocuments] = useState<any[]>([]);

  // Replacement toggle state variables
  const [showReplaceLicense, setShowReplaceLicense] = useState(false);
  const [showReplaceRc, setShowReplaceRc] = useState(false);
  const [showReplaceInsurance, setShowReplaceInsurance] = useState(false);
  const [showReplacePolice, setShowReplacePolice] = useState(false);
  const [showReplacePhoto, setShowReplacePhoto] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [delProfile, setDelProfile] = useState<any | null>(null);

  const applyProfileData = (d: any) => {
    setVehicleType(d.vehicleType);
    setVehicleNumber(d.vehicleNumber);
    setDrivingLicenseNumber(d.drivingLicenseNumber);
    setInsurancePolicyNumber(d.insurancePolicyNumber);
    setRcNumber(d.rcNumber);
    setBankName(d.bankName);
    setBankAccountNumber(d.bankAccountNumber);
    setBankIfscCode(d.bankIfscCode);
    setUpiId(d.upiId);
    setOperatingRadius(d.operatingRadius);
    setAvailability(d.availability);
    setCurrentStatus(d.currentStatus);
  };

  async function fetchDeliveryProfile() {
    if (!user) return;
    try {
      setLoading(true);
      const { data, error } = await (supabase
        .from('delivery_partner_profiles') as any)
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setDelProfile(data);
        const profileData = {
          vehicleType: data.vehicle_type || 'Bike',
          vehicleNumber: data.vehicle_number || '',
          drivingLicenseNumber: data.driving_license_number || '',
          insurancePolicyNumber: data.insurance_policy_number || '',
          rcNumber: data.rc_number || '',
          bankName: data.bank_name || '',
          bankAccountNumber: data.bank_account_number || '',
          bankIfscCode: data.bank_ifsc_code || '',
          upiId: data.upi_id || '',
          operatingRadius: String(data.operating_radius || 10),
          availability: data.availability || 'Offline',
          currentStatus: data.current_status || 'Available',
        };

        applyProfileData(profileData);
        setSavedSnapshot(profileData);
        setIsExistingProfile(true);
        setIsEditing(false); // Lock form in View Mode on auto-detection
        
        // Fetch uploaded KYC documents
        await fetchDocuments(user.id);
      } else {
        setIsExistingProfile(false);
        setIsEditing(true); // First-time users initialize in Edit Mode
      }
    } catch {
      toast.error('Failed to load logistics profile details.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDocuments(userId: string) {
    try {
      const { data, error } = await (supabase
        .from('delivery_documents') as any)
        .select('*')
        .eq('delivery_partner_id', userId);

      if (error) throw error;

      const docsWithUrls = await Promise.all((data || []).map(async (doc: any) => {
        const urlRes = await fileEngine.getSignedUrl('delivery-documents', doc.file_url);
        return {
          ...doc,
          previewUrl: urlRes.url || null
        };
      }));

      setDocuments(docsWithUrls || []);
      // Reset replace toggles on fresh fetch
      setShowReplaceLicense(false);
      setShowReplaceRc(false);
      setShowReplaceInsurance(false);
      setShowReplacePolice(false);
      setShowReplacePhoto(false);
    } catch (err: any) {
      console.error(err);
    }
  }

  useEffect(() => {
    fetchDeliveryProfile();
  }, [user]);

  const handleCancelEdit = () => {
    if (savedSnapshot) {
      applyProfileData(savedSnapshot);
    }
    setShowReplaceLicense(false);
    setShowReplaceRc(false);
    setShowReplaceInsurance(false);
    setShowReplacePolice(false);
    setShowReplacePhoto(false);
    setUploadedLicense(null);
    setUploadedRc(null);
    setUploadedInsurance(null);
    setUploadedPolice(null);
    setUploadedPhoto(null);
    setIsEditing(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    const payload = {
      id: user.id,
      vehicle_type: vehicleType,
      vehicle_number: vehicleNumber,
      driving_license_number: drivingLicenseNumber,
      insurance_policy_number: insurancePolicyNumber,
      rc_number: rcNumber,
      bank_name: bankName,
      bank_account_number: bankAccountNumber,
      bank_ifsc_code: bankIfscCode,
      upi_id: upiId,
      operating_radius: Number(operatingRadius),
      availability,
      current_status: currentStatus,
      updated_at: new Date().toISOString(),
    };

    try {
      let error;
      if (delProfile) {
        // Update profile
        const res = await (supabase
          .from('delivery_partner_profiles') as any)
          .update(payload)
          .eq('id', user.id);
        error = res.error;
      } else {
        // Insert new profile
        const res = await (supabase
          .from('delivery_partner_profiles') as any)
          .insert(payload);
        error = res.error;
      }

      if (error) throw error;

      const currentSavedData = {
        vehicleType,
        vehicleNumber,
        drivingLicenseNumber,
        insurancePolicyNumber,
        rcNumber,
        bankName,
        bankAccountNumber,
        bankIfscCode,
        upiId,
        operatingRadius,
        availability,
        currentStatus,
      };

      setSavedSnapshot(currentSavedData);
      setIsExistingProfile(true);
      setIsEditing(false); // Lock form post-save

      toast.success('Logistics operating profile saved successfully!');
      refreshProfile();
      fetchDeliveryProfile();
    } catch (err: any) {
      toast.error(err.message || 'Failed saving logistics profile details.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSingleDocument = async (file: File, docType: string) => {
    const valRes = fileEngine.validateFile(file, ['image/*', 'application/pdf'], 5);
    if (!valRes.isValid) {
      throw new Error(`[${docType}] Validation failed: ${valRes.error}`);
    }

    const ext = file.name.split('.').pop() || 'dat';
    const path = `${user?.id}/${docType.toLowerCase()}_${Date.now()}.${ext}`;
    const uploadRes = await fileEngine.uploadFile('delivery-documents', path, file);
    if (!uploadRes.success) {
      throw new Error(`[${docType}] Upload failed: ${uploadRes.error}`);
    }

    const { data: existingDoc } = await (supabase
      .from('delivery_documents') as any)
      .select('id, file_url')
      .eq('delivery_partner_id', user?.id)
      .eq('document_type', docType)
      .maybeSingle();

    if (existingDoc) {
      if (existingDoc.file_url) {
        fileEngine.deleteFile('delivery-documents', [existingDoc.file_url]).catch(console.error);
      }

      const { error } = await (supabase
        .from('delivery_documents') as any)
        .update({
          file_url: uploadRes.filePath,
          verification_status: 'Pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingDoc.id);

      if (error) throw error;
    } else {
      const { error } = await (supabase
        .from('delivery_documents') as any)
        .insert({
          delivery_partner_id: user?.id,
          document_type: docType,
          file_url: uploadRes.filePath,
          verification_status: 'Pending',
        });

      if (error) throw error;
    }
  };

  const handleUploadDocuments = async () => {
    if (!user) return;
    const uploads: { file: File; docType: string }[] = [];
    if (uploadedLicense) uploads.push({ file: uploadedLicense, docType: 'Driving License' });
    if (uploadedRc) uploads.push({ file: uploadedRc, docType: 'RC' });
    if (uploadedInsurance) uploads.push({ file: uploadedInsurance, docType: 'Insurance' });
    if (uploadedPolice) uploads.push({ file: uploadedPolice, docType: 'Police Verification' });
    if (uploadedPhoto) uploads.push({ file: uploadedPhoto, docType: 'Profile Photo' });

    if (uploads.length === 0) {
      toast.error('No new document files selected to upload.');
      return;
    }

    setUploadingDocs(true);
    try {
      for (const item of uploads) {
        await handleUploadSingleDocument(item.file, item.docType);
      }
      toast.success('KYC documents submitted for admin verification!');
      setUploadedLicense(null);
      setUploadedRc(null);
      setUploadedInsurance(null);
      setUploadedPolice(null);
      setUploadedPhoto(null);
      fetchDocuments(user.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed uploading documents');
    } finally {
      setUploadingDocs(false);
    }
  };

  // Helpers for document render
  const docLicense = documents.find((d) => d.document_type === 'Driving License');
  const docRc = documents.find((d) => d.document_type === 'RC');
  const docInsurance = documents.find((d) => d.document_type === 'Insurance');
  const docPolice = documents.find((d) => d.document_type === 'Police Verification');
  const docPhoto = documents.find((d) => d.document_type === 'Profile Photo');

  const renderDocUploadField = (
    label: string,
    existingDoc: any,
    showReplace: boolean,
    setShowReplace: (val: boolean) => void,
    uploadedFile: File | null,
    setUploadedFile: (file: File | null) => void
  ) => {
    if (existingDoc && !showReplace) {
      return (
        <div className="bg-slate-50 border rounded-lg p-3 flex items-center justify-between text-xs font-semibold">
          <div>
            <p className="font-bold text-slate-700 flex items-center gap-1.5">
              <span>{label}:</span>
              <span className="text-success font-black">✓ Uploaded</span>
              <span className={cn(
                "px-2 py-0.5 text-[9px] font-black rounded-full border",
                existingDoc.verification_status === 'Approved' ? "bg-success/10 text-success border-success/15" :
                existingDoc.verification_status === 'Rejected' ? "bg-danger/10 text-danger border-danger/15" :
                "bg-warning/10 text-warning border-warning/15"
              )}>
                {existingDoc.verification_status}
              </span>
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Uploaded on {new Date(existingDoc.created_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex gap-2">
            {existingDoc.previewUrl && (
              <a
                href={existingDoc.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 font-bold text-primary border border-primary/20 bg-primary/5 rounded hover:bg-primary/10"
              >
                Preview ↗
              </a>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={!isEditing}
              className="px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
              onClick={() => setShowReplace(true)}
            >
              Replace
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold text-slate-700 uppercase">{label} (PDF/Image)</label>
          {existingDoc && (
            <button
              type="button"
              disabled={!isEditing}
              className="text-[10px] text-neutral hover:underline font-bold disabled:opacity-50"
              onClick={() => setShowReplace(false)}
            >
              Cancel Replace
            </button>
          )}
        </div>
        <FileUpload accept="image/*,application/pdf" disabled={!isEditing} onFileSelect={setUploadedFile} />
        {uploadedFile && <p className="text-[10px] text-success font-semibold">✓ Selected: {uploadedFile.name}</p>}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <span className="text-slate-400 font-bold animate-pulse">Loading logistics profile settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Logistics Partner Configuration</h1>
        <p className="text-sm text-neutral mt-1">
          Setup vehicle specifications, operating radius, payout credentials, and upload compliance certificates.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-3">
        {/* Left Side: Forms */}
        <form onSubmit={handleSaveProfile} className="md:col-span-2 space-y-6">
          <Card className="p-6 border-slate-200 shadow-md space-y-6">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-lg font-bold text-slate-800">1. Vehicle & Operating Setup</h3>
              {isExistingProfile && !isEditing && (
                <span className="px-2.5 py-0.5 text-xs font-extrabold text-slate-600 bg-slate-100 border border-slate-200 rounded-full">
                  View Mode (Saved)
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Vehicle Type</label>
                <Select
                  disabled={!isEditing}
                  options={[
                    { value: 'Bike', label: 'Two-Wheeler / Motorbike' },
                    { value: 'Scooter', label: 'Scooter / EV Scooter' },
                    { value: 'Van', label: 'Delivery Van' },
                    { value: 'Bicycle', label: 'Bicycle / Pedestrian' },
                  ]}
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Vehicle Registration Number</label>
                <Input
                  required
                  disabled={!isEditing}
                  placeholder="e.g. KA-01-AB-1234"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Driving License Number</label>
                <Input
                  required
                  disabled={!isEditing}
                  placeholder="e.g. KA0120200012345"
                  value={drivingLicenseNumber}
                  onChange={(e) => setDrivingLicenseNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Vehicle Insurance Policy Number</label>
                <Input
                  required
                  disabled={!isEditing}
                  placeholder="e.g. POL-9988776655"
                  value={insurancePolicyNumber}
                  onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">RC (Registration Certificate) Number</label>
                <Input
                  required
                  disabled={!isEditing}
                  placeholder="e.g. RC-5544332211"
                  value={rcNumber}
                  onChange={(e) => setRcNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Service Area Radius (in KM)</label>
                <Input
                  type="number"
                  min="1"
                  disabled={!isEditing}
                  value={operatingRadius}
                  onChange={(e) => setOperatingRadius(e.target.value)}
                />
              </div>
            </div>

            <h3 className="text-lg font-bold text-slate-800 border-b pb-2">2. Payout Credentials</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">UPI Address (UPI ID)</label>
                <Input
                  disabled={!isEditing}
                  placeholder="e.g. couriertech@okhdfc"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Bank Name</label>
                <Input
                  disabled={!isEditing}
                  placeholder="e.g. ICICI Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
                <Input
                  disabled={!isEditing}
                  placeholder="12-digit Account Number"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">IFSC Code</label>
                <Input
                  disabled={!isEditing}
                  placeholder="e.g. ICIC0001234"
                  value={bankIfscCode}
                  onChange={(e) => setBankIfscCode(e.target.value)}
                />
              </div>
            </div>

            <h3 className="text-lg font-bold text-slate-800 border-b pb-2">3. Availability Status</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Duty Availability</label>
                <Select
                  disabled={!isEditing}
                  options={[
                    { value: 'Offline', label: 'Offline / Shift Ended' },
                    { value: 'Online', label: 'Online / Ready for Pickups' },
                  ]}
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Current Status</label>
                <Select
                  disabled={!isEditing}
                  options={[
                    { value: 'Available', label: 'Available' },
                    { value: 'Busy', label: 'Busy' },
                  ]}
                  value={currentStatus}
                  onChange={(e) => setCurrentStatus(e.target.value)}
                />
              </div>
            </div>

            <div className="border-t pt-4 flex justify-end items-center gap-3">
              {isEditing && isExistingProfile && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancelEdit}
                  className="px-4 text-xs font-bold"
                >
                  Cancel
                </Button>
              )}
              {!isEditing ? (
                <Button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="px-6 text-xs font-bold bg-primary text-white"
                >
                  Edit Profile
                </Button>
              ) : (
                <Button type="submit" loading={saving} className="px-6 text-xs font-bold">
                  {isExistingProfile ? 'Save Changes' : 'Save Operating Profile'}
                </Button>
              )}
            </div>
          </Card>
        </form>

        {/* Right Side: KYC Upload views */}
        <div className="space-y-6">
          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Verification status</h3>
            <div className="flex items-center justify-between py-2 text-xs">
              <span className="font-bold text-slate-500">Logistics verification:</span>
              <span className={cn(
                "px-3 py-1 font-extrabold rounded-full",
                profile?.is_verified ? "bg-success/10 text-success border border-success/20" : "bg-warning/10 text-warning border border-warning/20 animate-pulse"
              )}>
                {profile?.is_verified ? 'Verified & Active' : 'Pending Verification'}
              </span>
            </div>
            <p className="text-[11px] text-neutral leading-relaxed">
              Once you submit your Driving License, RC, Insurance, Photo, and Police Verification certificates, our verification desk will review them within 24 hours.
            </p>
          </Card>

          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">KYC Document Uploads</h3>
            <div className="space-y-4">
              {renderDocUploadField('Driving License', docLicense, showReplaceLicense, setShowReplaceLicense, uploadedLicense, setUploadedLicense)}
              {renderDocUploadField('Registration Certificate (RC)', docRc, showReplaceRc, setShowReplaceRc, uploadedRc, setUploadedRc)}
              {renderDocUploadField('Vehicle Insurance', docInsurance, showReplaceInsurance, setShowReplaceInsurance, uploadedInsurance, setUploadedInsurance)}
              {renderDocUploadField('Police Verification Record', docPolice, showReplacePolice, setShowReplacePolice, uploadedPolice, setUploadedPolice)}
              {renderDocUploadField('Profile Photo', docPhoto, showReplacePhoto, setShowReplacePhoto, uploadedPhoto, setUploadedPhoto)}

              <Button
                disabled={!isEditing || (!uploadedLicense && !uploadedRc && !uploadedInsurance && !uploadedPolice && !uploadedPhoto)}
                loading={uploadingDocs}
                onClick={handleUploadDocuments}
                className="w-full mt-2"
              >
                Upload Documents
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
export default DeliveryProfile;
