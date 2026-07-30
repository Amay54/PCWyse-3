/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect */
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
import { validationEngine } from '@/utils/validationEngine';
import { auditEngine } from '@/utils/auditEngine';
import { cn } from '@/lib/utils';

export const DeliveryProfile: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();

  // Basic Info state (from profiles table)
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Delivery Partner profile state (from delivery_partner_profiles table)
  const [vehicleType, setVehicleType] = useState('Two-Wheeler / Bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState('');
  const [rcNumber, setRcNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfscCode, setBankIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [availability, setAvailability] = useState('Offline');
  const [currentStatus, setCurrentStatus] = useState('Available');
  const [operatingRadius, setOperatingRadius] = useState(10.0);

  // Operating Profile UX Mode State
  const [averageRating, setAverageRating] = useState<number>(0.0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [isExistingProfile, setIsExistingProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<any>(null);

  // Document upload state
  const [uploadedLicense, setUploadedLicense] = useState<File | null>(null);
  const [uploadedRc, setUploadedRc] = useState<File | null>(null);
  const [uploadedInsurance, setUploadedInsurance] = useState<File | null>(null);
  const [uploadedAadhaar, setUploadedAadhaar] = useState<File | null>(null);
  const [uploadedPan, setUploadedPan] = useState<File | null>(null);
  const [uploadedVehiclePhoto, setUploadedVehiclePhoto] = useState<File | null>(null);

  const [documents, setDocuments] = useState<any[]>([]);

  // Replacement toggle state variables
  const [showReplaceLicense, setShowReplaceLicense] = useState(false);
  const [showReplaceRc, setShowReplaceRc] = useState(false);
  const [showReplaceInsurance, setShowReplaceInsurance] = useState(false);
  const [showReplaceAadhaar, setShowReplaceAadhaar] = useState(false);
  const [showReplacePan, setShowReplacePan] = useState(false);
  const [showReplacePhoto, setShowReplacePhoto] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);

  const [dynamicVehicleTypes, setDynamicVehicleTypes] = useState<any[]>([]);

  useEffect(() => {
    async function loadVehicleTypes() {
      try {
        const { data: vTypes } = await (supabase.from('vehicle_types') as any)
          .select('*')
          .eq('is_enabled', true)
          .eq('is_archived', false)
          .order('display_order', { ascending: true });
        if (vTypes && vTypes.length > 0) {
          setDynamicVehicleTypes(vTypes);
        }
      } catch (err) {
        console.error('Failed to load vehicle types:', err);
      }
    }
    loadVehicleTypes();
  }, []);

  const vehicleOptions = dynamicVehicleTypes.length > 0
    ? dynamicVehicleTypes.map(v => ({ value: v.name, label: `${v.icon || '🚗'} ${v.name}` }))
    : [
        { value: 'Two-Wheeler / Bike', label: '🏍️ Two-Wheeler / Bike' },
        { value: 'Scooter / EV', label: '🛵 Scooter / EV' },
        { value: 'Three-Wheeler / Auto', label: '🛺 Three-Wheeler / Auto' },
        { value: 'Four-Wheeler / Van', label: '🚐 Four-Wheeler / Van' },
      ];

  const applyProfileData = (d: any) => {
    setFullName(d.fullName || '');
    setPhoneNumber(d.phoneNumber || '');
    setAvatarUrl(d.avatarUrl || null);
    setVehicleType(d.vehicleType || 'Two-Wheeler / Bike');
    setVehicleNumber(d.vehicleNumber || '');
    setDrivingLicenseNumber(d.drivingLicenseNumber || '');
    setInsurancePolicyNumber(d.insurancePolicyNumber || '');
    setRcNumber(d.rcNumber || '');
    setBankName(d.bankName || '');
    setBankAccountNumber(d.bankAccountNumber || '');
    setBankIfscCode(d.bankIfscCode || '');
    setUpiId(d.upiId || '');
    setAvailability(d.availability || 'Offline');
    setCurrentStatus(d.currentStatus || 'Available');
    setOperatingRadius(d.operatingRadius ?? 10.0);
  };

  async function fetchDeliveryProfile() {
    if (!user) return;
    setLoading(true);
    try {
      // 1. Fetch main user profile details
      const { data: mainProf } = await (supabase
        .from('profiles') as any)
        .select('*')
        .or(`id.eq.${user.id},auth_user_id.eq.${user.id}`)
        .maybeSingle();

      const initialName = mainProf?.full_name || profile?.full_name || user.user_metadata?.full_name || '';
      const initialPhone = mainProf?.phone_number || profile?.phone_number || user.user_metadata?.phone_number || '';
      const initialPhoto = mainProf?.profile_photo || mainProf?.profile_photo_url || null;

      // 2. Fetch delivery_partner_profiles details
      const { data, error } = await (supabase
        .from('delivery_partner_profiles') as any)
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      const profileData = {
        fullName: initialName,
        phoneNumber: initialPhone,
        avatarUrl: initialPhoto,
        vehicleType: data?.vehicle_type || 'Two-Wheeler / Bike',
        vehicleNumber: data?.vehicle_number || '',
        drivingLicenseNumber: data?.driving_license_number || '',
        insurancePolicyNumber: data?.insurance_policy_number || '',
        rcNumber: data?.rc_number || '',
        bankName: data?.bank_name || '',
        bankAccountNumber: data?.bank_account_number || '',
        bankIfscCode: data?.bank_ifsc_code || '',
        upiId: data?.upi_id || '',
        availability: data?.availability || 'Offline',
        currentStatus: data?.current_status || 'Available',
        operatingRadius: data?.operating_radius ?? 10.0,
      };

      applyProfileData(profileData);
      setSavedSnapshot(profileData);

      if (data) {
        setAverageRating(data.average_rating ? Number(data.average_rating) : 0.0);
        setTotalReviews(data.total_reviews ? Number(data.total_reviews) : 0);
        setIsExistingProfile(true);
        setIsEditing(false); // Default to View Mode when profile exists
      } else {
        setIsExistingProfile(false);
        setIsEditing(true); // First-time setup opens in Edit Mode
      }

      fetchDocuments();
    } catch (err: any) {
      console.error("Fetch delivery profile error:", err);
      toast.error('Failed to load delivery partner profile details.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDocuments() {
    if (!user) return;
    try {
      const { data, error } = await (supabase
        .from('delivery_documents') as any)
        .select('*')
        .eq('delivery_partner_id', user.id);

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
      setShowReplaceAadhaar(false);
      setShowReplacePan(false);
      setShowReplacePhoto(false);
    } catch (err: any) {
      console.error("Fetch delivery documents error:", err);
    }
  }

  useEffect(() => {
    if (!isEditing) {
      fetchDeliveryProfile();
    }
  }, [user?.id]);

  const isDirty = stagedAvatarFile !== null || (
    savedSnapshot ? (
      fullName.trim() !== (savedSnapshot.fullName || '') ||
      phoneNumber.trim() !== (savedSnapshot.phoneNumber || '') ||
      vehicleType !== savedSnapshot.vehicleType ||
      (vehicleNumber || '').trim() !== (savedSnapshot.vehicleNumber || '') ||
      (drivingLicenseNumber || '').trim() !== (savedSnapshot.drivingLicenseNumber || '') ||
      (insurancePolicyNumber || '').trim() !== (savedSnapshot.insurancePolicyNumber || '') ||
      (rcNumber || '').trim() !== (savedSnapshot.rcNumber || '') ||
      (bankName || '').trim() !== (savedSnapshot.bankName || '') ||
      (bankAccountNumber || '').trim() !== (savedSnapshot.bankAccountNumber || '') ||
      (bankIfscCode || '').trim() !== (savedSnapshot.bankIfscCode || '') ||
      (upiId || '').trim() !== (savedSnapshot.upiId || '') ||
      availability !== savedSnapshot.availability ||
      currentStatus !== savedSnapshot.currentStatus ||
      Number(operatingRadius) !== Number(savedSnapshot.operatingRadius)
    ) : false
  );

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isEditing && isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isEditing, isDirty]);

  const handleAvatarSelect = (file: File | null) => {
    if (!file) return;
    const valRes = fileEngine.validateFile(file, ['image/*'], 5);
    if (!valRes.isValid) {
      toast.error(valRes.error || 'Invalid image file');
      return;
    }
    setStagedAvatarFile(file);
    const objectUrl = URL.createObjectURL(file);
    setAvatarPreview(objectUrl);
  };

  const handleCancelEdit = () => {
    if (savedSnapshot) {
      applyProfileData(savedSnapshot);
    }
    setStagedAvatarFile(null);
    setAvatarPreview(null);
    setShowReplaceLicense(false);
    setShowReplaceRc(false);
    setShowReplaceInsurance(false);
    setShowReplaceAadhaar(false);
    setShowReplacePan(false);
    setShowReplacePhoto(false);
    setUploadedLicense(null);
    setUploadedRc(null);
    setUploadedInsurance(null);
    setUploadedAadhaar(null);
    setUploadedPan(null);
    setUploadedVehiclePhoto(null);
    setIsEditing(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // --- Strict Field Validation ---
    if (!fullName.trim()) {
      toast.error('Full Name is required.');
      return;
    }

    const phoneVal = validationEngine.validatePhone(phoneNumber);
    if (!phoneVal.isValid) {
      toast.error(phoneVal.error || 'Invalid phone number');
      return;
    }

    if (bankIfscCode) {
      const ifscVal = validationEngine.validateIFSC(bankIfscCode);
      if (!ifscVal.isValid) {
        toast.error(ifscVal.error || 'Invalid IFSC Code');
        return;
      }
    }

    if (upiId) {
      const upiVal = validationEngine.validateUPI(upiId);
      if (!upiVal.isValid) {
        toast.error(upiVal.error || 'Invalid UPI ID');
        return;
      }
    }

    if (bankAccountNumber) {
      const accVal = validationEngine.validateAccountNumber(bankAccountNumber);
      if (!accVal.isValid) {
        toast.error(accVal.error || 'Invalid account number');
        return;
      }
    }

    // --- Dirty State Detection ---
    if (!isDirty) {
      toast.info('No changes detected.');
      setIsEditing(false);
      return;
    }

    setSaving(true);

    try {
      let currentPhotoUrl = avatarUrl;

      // 1. Upload Avatar if selected
      if (stagedAvatarFile) {
        const ext = stagedAvatarFile.name.split('.').pop() || 'jpg';
        const path = `${user.id}/avatar_${Date.now()}.${ext}`;
        const uploadRes = await fileEngine.uploadFile('profile-images', path, stagedAvatarFile);
        if (!uploadRes.success) {
          throw new Error(`Avatar upload failed: ${uploadRes.error}`);
        }
        const signedRes = await fileEngine.getSignedUrl('profile-images', uploadRes.filePath || path);
        currentPhotoUrl = signedRes.url || uploadRes.filePath || null;
      }

      // 2. Update main `profiles` table with strict single row verification
      const targetUserId = profile?.id || user.id;
      const { data: updatedProf, error: profErr } = await (supabase.from('profiles') as any)
        .update({
          full_name: fullName.trim(),
          phone_number: phoneNumber.trim(),
          profile_photo: currentPhotoUrl,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetUserId)
        .select()
        .single();

      if (profErr || !updatedProf) {
        console.error("Profiles update error:", profErr);
        throw new Error(`Failed to update base profile: ${profErr?.message || 'No row updated'}`);
      }

      // 3. Upsert `delivery_partner_profiles` table with strict single row verification
      const payload = {
        id: targetUserId,
        vehicle_type: vehicleType,
        vehicle_number: vehicleNumber,
        driving_license_number: drivingLicenseNumber || null,
        insurance_policy_number: insurancePolicyNumber || null,
        rc_number: rcNumber || null,
        bank_name: bankName || null,
        bank_account_number: bankAccountNumber || null,
        bank_ifsc_code: bankIfscCode || null,
        upi_id: upiId || null,
        availability,
        current_status: currentStatus,
        operating_radius: Number(operatingRadius),
        updated_at: new Date().toISOString(),
      };

      const { data: updatedDp, error: dpErr } = await (supabase
        .from('delivery_partner_profiles') as any)
        .upsert(payload, { onConflict: 'id' })
        .select()
        .single();

      if (dpErr || !updatedDp) {
        throw new Error(`Failed to update delivery partner profile: ${dpErr?.message || 'No row updated'}`);
      }

      await auditEngine.logAdminAction('delivery_profile_update', user.id, {
        userId: user.id,
        role: 'delivery_partner',
      });

      const updatedSnapshot = {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        avatarUrl: currentPhotoUrl,
        vehicleType,
        vehicleNumber,
        drivingLicenseNumber,
        insurancePolicyNumber,
        rcNumber,
        bankName,
        bankAccountNumber,
        bankIfscCode,
        upiId,
        availability,
        currentStatus,
        operatingRadius: Number(operatingRadius),
      };

      setAvatarUrl(currentPhotoUrl);
      setStagedAvatarFile(null);
      setAvatarPreview(null);
      setSavedSnapshot(updatedSnapshot);
      setIsExistingProfile(true);
      setIsEditing(false); // Lock form post-save and switch to View Mode

      toast.success('Delivery partner profile updated successfully!');
      await refreshProfile();
      fetchDocuments();
    } catch (err: any) {
      console.error("Save delivery profile error:", err);
      toast.error(err.message || 'Failed to save delivery profile details.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSingleDocument = async (file: File, docType: string) => {
    if (!user) return;
    const valRes = fileEngine.validateFile(file, ['image/*', 'application/pdf'], 5);
    if (!valRes.isValid) {
      throw new Error(`[${docType}] Validation failed: ${valRes.error}`);
    }

    const ext = file.name.split('.').pop() || 'dat';
    const path = `${user.id}/${docType.toLowerCase()}_${Date.now()}.${ext}`;
    const uploadRes = await fileEngine.uploadFile('delivery-documents', path, file);
    if (!uploadRes.success) {
      throw new Error(`[${docType}] Upload failed: ${uploadRes.error}`);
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

    const uploads: { file: File; docType: string }[] = [];
    if (uploadedLicense) uploads.push({ file: uploadedLicense, docType: 'License' });
    if (uploadedRc) uploads.push({ file: uploadedRc, docType: 'RC' });
    if (uploadedInsurance) uploads.push({ file: uploadedInsurance, docType: 'Insurance' });
    if (uploadedAadhaar) uploads.push({ file: uploadedAadhaar, docType: 'Police' }); // Aadhaar / Police verification
    if (uploadedPan) uploads.push({ file: uploadedPan, docType: 'PAN' });
    if (uploadedVehiclePhoto) uploads.push({ file: uploadedVehiclePhoto, docType: 'Photo' });

    if (uploads.length === 0) {
      toast.error('No new document files selected to upload.');
      return;
    }

    setUploadingDocs(true);
    try {
      for (const item of uploads) {
        await handleUploadSingleDocument(item.file, item.docType);
      }
      toast.success('Logistics documents submitted for verification!');
      setUploadedLicense(null);
      setUploadedRc(null);
      setUploadedInsurance(null);
      setUploadedAadhaar(null);
      setUploadedPan(null);
      setUploadedVehiclePhoto(null);
      fetchDocuments();
    } catch (err: any) {
      toast.error(err.message || 'Failed uploading documents');
    } finally {
      setUploadingDocs(false);
    }
  };

  // Document Helpers
  const docLicense = documents.find((d) => d.document_type === 'License');
  const docRc = documents.find((d) => d.document_type === 'RC');
  const docInsurance = documents.find((d) => d.document_type === 'Insurance');
  const docPolice = documents.find((d) => d.document_type === 'Police');
  const docPan = documents.find((d) => d.document_type === 'PAN' || d.document_type === 'PAN Card');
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
        <span className="text-slate-400 font-bold animate-pulse">Loading delivery partner profile...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Delivery Partner Profile</h1>
          <p className="text-sm text-neutral mt-1">
            Manage your vehicle details, driving license, operating zones, and payout credentials.
          </p>
        </div>

        {/* Global Edit / Save / Cancel Actions Header */}
        <div className="flex items-center gap-3">
          {isEditing ? (
            <>
              {isExistingProfile && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancelEdit}
                  className="px-4 text-xs font-bold"
                >
                  Cancel
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSaveProfile}
                loading={saving}
                className="px-6 text-xs font-bold bg-primary text-white"
              >
                Save Changes
              </Button>
            </>
          ) : (
            <Button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsEditing(true);
              }}
              className="px-6 text-xs font-bold bg-primary text-white shadow-md hover:shadow-lg transition-all"
            >
              ✏️ Edit Profile
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-3">
        {/* Left Side: Setup Forms */}
        <div className="md:col-span-2 space-y-6">
          <Card className="p-6 border-slate-200 shadow-md">
            <form onSubmit={handleSaveProfile} className="space-y-6">
              
              {/* Account Identity & Avatar */}
              <div className="border-b pb-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-slate-800">1. Account Identity & Avatar</h3>
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 rounded-full border border-indigo-200 text-xs font-extrabold">
                      {totalReviews === 0 || averageRating === 0 ? (
                        <span>⭐ No ratings yet</span>
                      ) : (
                        <span>⭐ {Number(averageRating).toFixed(1)} ({totalReviews} {totalReviews === 1 ? 'review' : 'reviews'})</span>
                      )}
                    </div>
                  </div>
                  <span className={cn(
                    "px-2.5 py-0.5 text-xs font-extrabold rounded-full border",
                    isEditing ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-slate-100 text-slate-600 border-slate-200"
                  )}>
                    {isEditing ? 'Editing Mode' : 'View Mode (Saved)'}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-6">
                  {/* Avatar Circle */}
                  <div className="relative group">
                    <div className="w-24 h-24 rounded-full border-4 border-slate-100 shadow-inner overflow-hidden bg-slate-200 flex items-center justify-center">
                      {avatarPreview || avatarUrl ? (
                        <img
                          src={avatarPreview || avatarUrl || ''}
                          alt="Profile Avatar"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-3xl font-black text-slate-400">
                          {fullName ? fullName.slice(0, 2).toUpperCase() : 'DP'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 w-full">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Profile Photo / Avatar</label>
                      <FileUpload
                        accept="image/*"
                        disabled={!isEditing}
                        onFileSelect={handleAvatarSelect}
                      />
                      <p className="text-[10px] text-slate-400">Max size 5MB (JPG, PNG, WebP)</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      Full Name <span className="text-rose-500 font-extrabold">*</span>
                    </label>
                    <Input
                      required
                      disabled={!isEditing}
                      placeholder="e.g. Suresh Kumar"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      Phone Number <span className="text-rose-500 font-extrabold">*</span>
                    </label>
                    <Input
                      required
                      disabled={!isEditing}
                      placeholder="10-digit mobile number"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-slate-700">Account Email (Read-Only)</label>
                    <Input
                      disabled
                      value={user?.email || ''}
                      className="bg-slate-100 cursor-not-allowed font-medium text-slate-500"
                    />
                  </div>
                </div>
              </div>

              {/* Vehicle & Driving Credentials */}
              <div className="space-y-4 border-b pb-6">
                <h3 className="text-lg font-bold text-slate-800">2. Vehicle & License Details</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Vehicle Type</label>
                    <Select
                      disabled={!isEditing}
                      options={vehicleOptions}
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      Vehicle Registration Number <span className="text-rose-500 font-extrabold">*</span>
                    </label>
                    <Input
                      required
                      disabled={!isEditing}
                      placeholder="e.g. KA-01-EA-1234"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Driving License Number</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. KA01 20210001234"
                      value={drivingLicenseNumber}
                      onChange={(e) => setDrivingLicenseNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">RC Number</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. RC-987654321"
                      value={rcNumber}
                      onChange={(e) => setRcNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Insurance Policy Number</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. INS-44556677"
                      value={insurancePolicyNumber}
                      onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Operating Radius (in KM)</label>
                    <Input
                      type="number"
                      min="1"
                      disabled={!isEditing}
                      value={operatingRadius}
                      onChange={(e) => setOperatingRadius(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Payout & Bank Credentials */}
              <div className="space-y-4 border-b pb-6">
                <h3 className="text-lg font-bold text-slate-800">3. Payout Credentials</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">UPI ID</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. suresh@upi"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Bank Name</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. State Bank of India"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Bank IFSC Code</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. SBIN0001234"
                      value={bankIfscCode}
                      onChange={(e) => setBankIfscCode(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="11 to 16 digit Account Number"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Status Controls */}
              <div className="pt-2 flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <div className="flex items-center space-x-2">
                    <label className="text-xs font-bold text-slate-700">Availability</label>
                    <Select
                      disabled={!isEditing}
                      options={[
                        { value: 'Offline', label: 'Offline' },
                        { value: 'Online', label: 'Online' },
                      ]}
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <label className="text-xs font-bold text-slate-700">Work Status</label>
                    <Select
                      disabled={!isEditing}
                      options={[
                        { value: 'Available', label: 'Available' },
                        { value: 'Busy', label: 'Busy / On Run' },
                      ]}
                      value={currentStatus}
                      onChange={(e) => setCurrentStatus(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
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
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsEditing(true);
                      }}
                      className="px-6 text-xs font-bold bg-primary text-white"
                    >
                      Edit Profile
                    </Button>
                  ) : (
                    <Button type="submit" loading={saving} className="px-6 text-xs font-bold">
                      {isExistingProfile ? 'Save Changes' : 'Save Delivery Profile'}
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </Card>
        </div>

        {/* Right Side: Verification Status & Documents */}
        <div className="space-y-6">
          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Logistics Verification Status</h3>
            <div className="flex items-center justify-between py-2 text-xs">
              <span className="font-bold text-slate-500">Account Approval:</span>
              <span
                className={`px-3 py-1 font-extrabold rounded-full ${
                  profile?.is_verified
                    ? 'bg-success/10 text-success border border-success/20'
                    : 'bg-warning/10 text-warning border border-warning/20 animate-pulse'
                }`}
              >
                {profile?.is_verified ? 'Verified & Active' : 'Pending Verification'}
              </span>
            </div>
            <p className="text-[11px] text-neutral leading-relaxed">
              Logistics team verifies your driving license and RC details before dispatching high-value hardware repair requests.
            </p>
          </Card>

          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Document Verification Upload</h3>
            
            <div className="space-y-4">
              {renderDocUploadField('Driving License', docLicense, showReplaceLicense, setShowReplaceLicense, uploadedLicense, setUploadedLicense)}
              {renderDocUploadField('Vehicle RC', docRc, showReplaceRc, setShowReplaceRc, uploadedRc, setUploadedRc)}
              {renderDocUploadField('Vehicle Insurance', docInsurance, showReplaceInsurance, setShowReplaceInsurance, uploadedInsurance, setUploadedInsurance)}
              {renderDocUploadField('Police Clearance / Aadhaar', docPolice, showReplaceAadhaar, setShowReplaceAadhaar, uploadedAadhaar, setUploadedAadhaar)}
              {renderDocUploadField('PAN Card', docPan, showReplacePan, setShowReplacePan, uploadedPan, setUploadedPan)}
              {renderDocUploadField('Partner Photo', docPhoto, showReplacePhoto, setShowReplacePhoto, uploadedVehiclePhoto, setUploadedVehiclePhoto)}

              <Button
                disabled={!isEditing || (!uploadedLicense && !uploadedRc && !uploadedInsurance && !uploadedAadhaar && !uploadedPan && !uploadedVehiclePhoto)}
                loading={uploadingDocs}
                onClick={handleUploadDocuments}
                className="w-full mt-2 text-xs font-bold"
              >
                Upload Selected Documents
              </Button>
            </div>
          </Card>

          {/* List of uploaded documents */}
          {documents.length > 0 && (
            <Card className="p-5 border-slate-200 shadow-md space-y-3">
              <h3 className="font-bold text-slate-800 text-xs border-b pb-2">Submitted Logistics Credentials</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {documents.map((doc) => (
                  <div key={doc.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-700">{doc.document_type}</p>
                        {doc.previewUrl && (
                          <a
                            href={doc.previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-primary font-bold hover:underline"
                          >
                            Preview ↗
                          </a>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        Uploaded: {new Date(doc.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
                        doc.verification_status === 'Approved'
                          ? 'bg-success/10 text-success border border-success/15'
                          : doc.verification_status === 'Rejected'
                          ? 'bg-danger/10 text-danger border border-danger/15'
                          : 'bg-warning/10 text-warning border border-warning/15'
                      }`}
                    >
                      {doc.verification_status}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default DeliveryProfile;
