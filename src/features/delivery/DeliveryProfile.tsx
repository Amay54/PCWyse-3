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
        setVehicleType(data.vehicle_type || 'Bike');
        setVehicleNumber(data.vehicle_number || '');
        setDrivingLicenseNumber(data.driving_license_number || '');
        setInsurancePolicyNumber(data.insurance_policy_number || '');
        setRcNumber(data.rc_number || '');
        setBankName(data.bank_name || '');
        setBankAccountNumber(data.bank_account_number || '');
        setBankIfscCode(data.bank_ifsc_code || '');
        setUpiId(data.upi_id || '');
        setOperatingRadius(String(data.operating_radius || 10));
        setAvailability(data.availability || 'Offline');
        setCurrentStatus(data.current_status || 'Available');
        
        // Fetch uploaded KYC documents
        await fetchDocuments(user.id);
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchDeliveryProfile();
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!vehicleNumber.trim()) {
      toast.warning('Vehicle registration number is required.');
      return;
    }

    setSaving(true);
    const payload = {
      vehicle_type: vehicleType,
      vehicle_number: vehicleNumber,
      driving_license_number: drivingLicenseNumber,
      insurance_policy_number: insurancePolicyNumber,
      rc_number: rcNumber,
      bank_name: bankName,
      bank_account_number: bankAccountNumber,
      bank_ifsc_code: bankIfscCode,
      upi_id: upiId,
      availability,
      current_status: currentStatus,
      operating_radius: parseFloat(operatingRadius) || 10,
      updated_at: new Date().toISOString(),
    };

    try {
      if (delProfile) {
        // UPDATE
        const { error } = await (supabase
          .from('delivery_partner_profiles') as any)
          .update(payload)
          .eq('id', user.id);

        if (error) throw error;
        toast.success('Logistics profile settings updated successfully.');
      } else {
        // INSERT
        const { error } = await (supabase
          .from('delivery_partner_profiles') as any)
          .insert({
            id: user.id,
            ...payload
          });

        if (error) throw error;
        toast.success('Logistics profile created successfully.');
      }

      await refreshProfile();
      await fetchDeliveryProfile();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save delivery profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSingleDocument = async (file: File, docType: string) => {
    if (!user) return;

    // Check size limit: 5MB
    const validation = fileEngine.validateFile(
      file,
      ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      5
    );

    if (!validation.isValid) {
      throw new Error(`[${docType}] Validation failed: ${validation.error}`);
    }

    const docFolderMap: Record<string, string> = {
      'License': 'driving-license',
      'RC': 'rc',
      'Insurance': 'insurance',
      'Police': 'police-verification',
      'Photo': 'profile-photo'
    };
    const folder = docFolderMap[docType] || docType.toLowerCase();
    const ext = file.name.split('.').pop() || 'dat';
    const path = `${user.id}/${folder}/${docType.toLowerCase()}_${Date.now()}.${ext}`;

    const uploadRes = await fileEngine.uploadFile('delivery-documents', path, file);
    if (!uploadRes.success) {
      throw new Error(`[${docType}] Storage upload failed.`);
    }

    const { data: existingDoc } = await (supabase
      .from('delivery_documents') as any)
      .select('id, file_url')
      .eq('delivery_partner_id', user.id)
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
          delivery_partner_id: user.id,
          document_type: docType,
          file_url: uploadRes.filePath,
          verification_status: 'Pending',
        });

      if (error) throw error;
    }
  };

  const handleUploadDocuments = async () => {
    if (!user) return;
    if (!delProfile) {
      toast.warning('Please save your vehicle and profile details first.');
      return;
    }

    setUploadingDocs(true);
    try {
      if (uploadedLicense) {
        await handleUploadSingleDocument(uploadedLicense, 'License');
        setUploadedLicense(null);
      }
      if (uploadedRc) {
        await handleUploadSingleDocument(uploadedRc, 'RC');
        setUploadedRc(null);
      }
      if (uploadedInsurance) {
        await handleUploadSingleDocument(uploadedInsurance, 'Insurance');
        setUploadedInsurance(null);
      }
      if (uploadedPolice) {
        await handleUploadSingleDocument(uploadedPolice, 'Police');
        setUploadedPolice(null);
      }
      if (uploadedPhoto) {
        await handleUploadSingleDocument(uploadedPhoto, 'Photo');
        setUploadedPhoto(null);
      }

      toast.success('KYC documents uploaded successfully for verification.');
      await fetchDocuments(user.id);
    } catch (err: any) {
      toast.error(err.message || 'Verification documents upload failed.');
    } finally {
      setUploadingDocs(false);
    }
  };

  const docLicense = documents.find((d) => d.document_type === 'License');
  const docRc = documents.find((d) => d.document_type === 'RC');
  const docInsurance = documents.find((d) => d.document_type === 'Insurance');
  const docPolice = documents.find((d) => d.document_type === 'Police');
  const docPhoto = documents.find((d) => d.document_type === 'Photo');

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
              className="px-2.5 py-1 text-[11px] font-bold"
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
              className="text-[10px] text-neutral hover:underline font-bold"
              onClick={() => setShowReplace(false)}
            >
              Cancel Replace
            </button>
          )}
        </div>
        <FileUpload accept="image/*,application/pdf" onFileSelect={setUploadedFile} />
        {uploadedFile && <p className="text-[10px] text-success font-semibold">✓ Selected: {uploadedFile.name}</p>}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <span className="text-slate-400 font-bold animate-pulse">Loading logistics settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div className="grid gap-8 md:grid-cols-3">
        {/* Left Side: Basic vehicle details and settings */}
        <form onSubmit={handleSaveProfile} className="md:col-span-2 space-y-6">
          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">1. Vehicle & Radius settings</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Vehicle Type</label>
                <Select
                  options={[
                    { value: 'Bike', label: 'Two Wheeler (Bike/Scooter)' },
                    { value: 'Cycle', label: 'Bicycle' },
                    { value: 'ThreeWheeler', label: 'Three Wheeler Cargo' },
                    { value: 'MiniTruck', label: 'Mini Truck / Porter' },
                  ]}
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Vehicle Registration Number</label>
                <Input
                  required
                  placeholder="e.g. DL3CAN1234"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Driving License Number</label>
                <Input
                  placeholder="e.g. DL-1234567890"
                  value={drivingLicenseNumber}
                  onChange={(e) => setDrivingLicenseNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Insurance Policy Number</label>
                <Input
                  placeholder="e.g. POL-98765432"
                  value={insurancePolicyNumber}
                  onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">RC Book Number</label>
                <Input
                  placeholder="e.g. RC-11223344"
                  value={rcNumber}
                  onChange={(e) => setRcNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Operating Radius (KM)</label>
                <Input
                  type="number"
                  placeholder="e.g. 10"
                  value={operatingRadius}
                  onChange={(e) => setOperatingRadius(e.target.value)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">2. Payout Credentials</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">UPI Address (UPI ID)</label>
                <Input
                  placeholder="e.g. partner@okaxis"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Bank Name</label>
                <Input
                  placeholder="e.g. ICICI Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
                <Input
                  placeholder="e.g. 501002345678"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">IFSC Code</label>
                <Input
                  placeholder="e.g. ICIC0000123"
                  value={bankIfscCode}
                  onChange={(e) => setBankIfscCode(e.target.value)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">3. Availability Status</h3>
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div className="flex gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Availability</label>
                  <Select
                    options={[
                      { value: 'Offline', label: 'Offline' },
                      { value: 'Online', label: 'Online' },
                    ]}
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Operating status</label>
                  <Select
                    options={[
                      { value: 'Available', label: 'Available' },
                      { value: 'Busy', label: 'Busy' },
                    ]}
                    value={currentStatus}
                    onChange={(e) => setCurrentStatus(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" loading={saving} className="px-6">
                Save Operating Profile
              </Button>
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
                disabled={!uploadedLicense && !uploadedRc && !uploadedInsurance && !uploadedPolice && !uploadedPhoto}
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
