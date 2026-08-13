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

export const TechnicianProfile: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();
  
  // Basic Info state (from profiles table)
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Profile settings state (from technician_profiles table)
  const [techProfileId, setTechProfileId] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState<number>(0.0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [freelancer, setFreelancer] = useState(true);
  const [serviceMode, setServiceMode] = useState<'OnsiteRepair' | 'WorkshopRepair' | 'Both'>('WorkshopRepair');
  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [experienceYears, setExperienceYears] = useState(0);
  const [qualification, setQualification] = useState('');
  const [workingHours, setWorkingHours] = useState('09:00 AM - 06:00 PM');
  const [serviceRadius, setServiceRadius] = useState(10);
  
  // Weekly availability array
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  
  // Payment & Registration info
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState('Offline');

  // Operating Profile UX Mode State
  const [isExistingProfile, setIsExistingProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<any>(null);

  // Document upload state
  const [uploadedAadhaar, setUploadedAadhaar] = useState<File | null>(null);
  const [uploadedPan, setUploadedPan] = useState<File | null>(null);
  const [uploadedCertificates, setUploadedCertificates] = useState<File | null>(null);
  const [uploadedLicense, setUploadedLicense] = useState<File | null>(null);
  const [documents, setDocuments] = useState<any[]>([]);

  // Replacement toggle state variables
  const [showReplaceAadhaar, setShowReplaceAadhaar] = useState(false);
  const [showReplacePan, setShowReplacePan] = useState(false);
  const [showReplaceCert, setShowReplaceCert] = useState(false);
  const [showReplaceLicense, setShowReplaceLicense] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const [dynamicSkills, setDynamicSkills] = useState<any[]>([]);
  const [dynamicDeviceTypes, setDynamicDeviceTypes] = useState<any[]>([]);

  useEffect(() => {
    async function loadCatalogOptions() {
      try {
        const { data: skills } = await (supabase.from('technician_skills') as any)
          .select('*')
          .eq('is_enabled', true)
          .eq('is_archived', false)
          .order('display_order', { ascending: true });
        if (skills) setDynamicSkills(skills);

        const { data: devices } = await (supabase.from('device_types') as any)
          .select('*')
          .eq('is_enabled', true)
          .eq('is_archived', false)
          .order('display_order', { ascending: true });
        if (devices) setDynamicDeviceTypes(devices);
      } catch (err) {
        console.error('Failed to load technician catalog options:', err);
      }
    }
    loadCatalogOptions();
  }, []);

  const applyProfileData = (d: any) => {
    setFullName(d.fullName || '');
    setPhoneNumber(d.phoneNumber || '');
    setAvatarUrl(d.avatarUrl || null);
    setFreelancer(d.freelancer ?? true);
    setShopName(d.shopName || '');
    setShopAddress(d.shopAddress || '');
    setExperienceYears(d.experienceYears ?? 0);
    setQualification(d.qualification || '');
    setWorkingHours(d.workingHours || '09:00 AM - 06:00 PM');
    setServiceRadius(d.serviceRadius ?? 10);
    setSelectedDays(d.selectedDays || []);
    setUpiId(d.upiId || '');
    setBankName(d.bankName || '');
    setAccountNumber(d.accountNumber || '');
    setIfscCode(d.ifscCode || '');
    setGstNumber(d.gstNumber || '');
    setAvailabilityStatus(d.availabilityStatus || 'Offline');
    setServiceMode(d.serviceMode || (d.freelancer ? 'OnsiteRepair' : 'WorkshopRepair'));
  };

  async function fetchTechProfile() {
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

      // 2. Fetch technician_profiles details
      const { data, error } = await (supabase
        .from('technician_profiles') as any)
        .select('*')
        .eq('profile_id', profile?.id || user.id)
        .maybeSingle();

      if (error) throw error;

      const profileData = {
        fullName: initialName,
        phoneNumber: initialPhone,
        avatarUrl: initialPhoto,
        freelancer: data?.freelancer ?? true,
        shopName: data?.shop_name || '',
        shopAddress: data?.shop_address || '',
        experienceYears: data?.experience_years ?? 0,
        qualification: data?.qualification || '',
        workingHours: data?.working_hours || '09:00 AM - 06:00 PM',
        serviceRadius: data?.service_radius ?? 10,
        selectedDays: data?.working_days || [],
        upiId: data?.upi_id || '',
        bankName: data?.bank_name || '',
        accountNumber: data?.account_number || '',
        ifscCode: data?.ifsc_code || '',
        gstNumber: data?.gst_number || '',
        availabilityStatus: data?.availability_status || 'Offline',
        serviceMode: data?.service_mode || (data?.freelancer ? 'OnsiteRepair' : 'WorkshopRepair'),
      };

      if (data) {
        setTechProfileId(data.id);
        setAverageRating(data.average_rating ? Number(data.average_rating) : 0.0);
        setTotalReviews(data.total_reviews ? Number(data.total_reviews) : 0);
        applyProfileData(profileData);
        setSavedSnapshot(profileData);
        setIsExistingProfile(true);
        setIsEditing(false); // Default to View Mode when profile exists
        fetchDocuments(data.id);
      } else {
        applyProfileData(profileData);
        setSavedSnapshot(profileData);
        setIsExistingProfile(false);
        setIsEditing(true); // First-time setup opens in Edit Mode
      }
    } catch (err: any) {
      console.error("Fetch tech profile error:", err);
      toast.error('Failed to load technician profile details.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDocuments(techId: string) {
    try {
      const { data, error } = await (supabase
        .from('technician_documents') as any)
        .select('*')
        .eq('technician_id', techId);

      if (error) throw error;

      const docsWithUrls = await Promise.all((data || []).map(async (doc: any) => {
        const urlRes = await fileEngine.getSignedUrl('technician-documents', doc.file_url);
        return {
          ...doc,
          previewUrl: urlRes.url || null
        };
      }));

      setDocuments(docsWithUrls || []);
      setShowReplaceAadhaar(false);
      setShowReplacePan(false);
      setShowReplaceCert(false);
      setShowReplaceLicense(false);
    } catch (err: any) {
      console.error("Fetch tech documents error:", err);
    }
  }

  useEffect(() => {
    if (!isEditing) {
      fetchTechProfile();
    }
  }, [user?.id]);

  const isDirty = stagedAvatarFile !== null || (
    savedSnapshot ? (
      fullName.trim() !== (savedSnapshot.fullName || '') ||
      phoneNumber.trim() !== (savedSnapshot.phoneNumber || '') ||
      freelancer !== savedSnapshot.freelancer ||
      (shopName || '').trim() !== (savedSnapshot.shopName || '') ||
      (shopAddress || '').trim() !== (savedSnapshot.shopAddress || '') ||
      Number(experienceYears) !== Number(savedSnapshot.experienceYears) ||
      (qualification || '').trim() !== (savedSnapshot.qualification || '') ||
      (workingHours || '').trim() !== (savedSnapshot.workingHours || '') ||
      Number(serviceRadius) !== Number(savedSnapshot.serviceRadius) ||
      JSON.stringify((selectedDays || []).slice().sort()) !== JSON.stringify((savedSnapshot.selectedDays || []).slice().sort()) ||
      (upiId || '').trim() !== (savedSnapshot.upiId || '') ||
      (bankName || '').trim() !== (savedSnapshot.bankName || '') ||
      (accountNumber || '').trim() !== (savedSnapshot.accountNumber || '') ||
      (ifscCode || '').trim() !== (savedSnapshot.ifscCode || '') ||
      (gstNumber || '').trim() !== (savedSnapshot.gstNumber || '') ||
      availabilityStatus !== savedSnapshot.availabilityStatus ||
      serviceMode !== savedSnapshot.serviceMode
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

  const toggleDay = (day: string) => {
    if (!isEditing) return;
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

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
    setShowReplaceAadhaar(false);
    setShowReplacePan(false);
    setShowReplaceCert(false);
    setShowReplaceLicense(false);
    setUploadedAadhaar(null);
    setUploadedPan(null);
    setUploadedCertificates(null);
    setUploadedLicense(null);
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

    if (ifscCode) {
      const ifscVal = validationEngine.validateIFSC(ifscCode);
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

    if (gstNumber) {
      const gstVal = validationEngine.validateGST(gstNumber);
      if (!gstVal.isValid) {
        toast.error(gstVal.error || 'Invalid GST Number');
        return;
      }
    }

    if (accountNumber) {
      const accVal = validationEngine.validateAccountNumber(accountNumber);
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
        // Obtain signed or public URL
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

      // 3. Upsert `technician_profiles` table with strict single row verification
      const payload = {
        profile_id: targetUserId,
        freelancer,
        shop_name: freelancer ? null : shopName,
        shop_address: freelancer ? null : shopAddress,
        experience_years: Number(experienceYears),
        qualification,
        working_hours: workingHours,
        service_radius: Number(serviceRadius),
        working_days: selectedDays,
        upi_id: upiId || null,
        bank_name: bankName || null,
        account_number: accountNumber || null,
        ifsc_code: ifscCode || null,
        gst_number: gstNumber || null,
        availability_status: availabilityStatus,
        service_mode: serviceMode,
        updated_at: new Date().toISOString(),
      };

      let techId = techProfileId;
      
      if (!techId) {
        const { data: existingTech } = await (supabase
          .from('technician_profiles') as any)
          .select('id')
          .eq('profile_id', payload.profile_id)
          .maybeSingle();

        if (existingTech) {
          techId = existingTech.id;
          setTechProfileId(techId);
        }
      }

      if (techId) {
        const { data: updatedTech, error: techUpdateErr } = await (supabase
          .from('technician_profiles') as any)
          .update(payload)
          .eq('id', techId)
          .select()
          .single();

        if (techUpdateErr || !updatedTech) {
          throw new Error(`Failed to update technician profile: ${techUpdateErr?.message || 'No row updated'}`);
        }
      } else {
        const { data: newTech, error: techInsertErr } = await (supabase
          .from('technician_profiles') as any)
          .insert(payload)
          .select()
          .single();

        if (techInsertErr || !newTech) {
          throw new Error(`Failed to insert technician profile: ${techInsertErr?.message || 'No row created'}`);
        }
        techId = newTech.id;
        setTechProfileId(techId);
      }

      await auditEngine.logAdminAction('tech_profile_update', techId || user.id, {
        userId: user.id,
        role: 'technician',
      });

      const updatedSnapshot = {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        avatarUrl: currentPhotoUrl,
        freelancer,
        shopName: freelancer ? '' : shopName,
        shopAddress: freelancer ? '' : shopAddress,
        experienceYears: Number(experienceYears),
        qualification,
        workingHours,
        serviceRadius: Number(serviceRadius),
        selectedDays,
        upiId,
        bankName,
        accountNumber,
        ifscCode,
        gstNumber,
        availabilityStatus,
        serviceMode,
      };

      setAvatarUrl(currentPhotoUrl);
      setStagedAvatarFile(null);
      setAvatarPreview(null);
      setSavedSnapshot(updatedSnapshot);
      setIsExistingProfile(true);
      setIsEditing(false); // Lock form post-save and switch to View Mode

      toast.success('Technician profile updated successfully!');
      await refreshProfile();
      if (techId) {
        fetchDocuments(techId);
      }
    } catch (err: any) {
      console.error("Save profile error:", err);
      toast.error(err.message || 'Failed to save profile details.');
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
    const uploadRes = await fileEngine.uploadFile('technician-documents', path, file);
    if (!uploadRes.success) {
      throw new Error(`[${docType}] Upload failed: ${uploadRes.error}`);
    }

    const { data: existingDoc } = await (supabase
      .from('technician_documents') as any)
      .select('id, file_url')
      .eq('technician_id', techProfileId)
      .eq('document_type', docType)
      .maybeSingle();

    if (existingDoc) {
      if (existingDoc.file_url) {
        fileEngine.deleteFile('technician-documents', [existingDoc.file_url]).catch(console.error);
      }

      const { error } = await (supabase
        .from('technician_documents') as any)
        .update({
          file_url: uploadRes.filePath,
          verification_status: 'Pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingDoc.id);

      if (error) throw error;
    } else {
      const { error } = await (supabase
        .from('technician_documents') as any)
        .insert({
          technician_id: techProfileId,
          document_type: docType,
          file_url: uploadRes.filePath,
          verification_status: 'Pending',
        });

      if (error) throw error;
    }
  };

  const handleUploadDocuments = async () => {
    if (!techProfileId) {
      toast.error('Please save your Operating Profile basic details first!');
      return;
    }

    const uploads: { file: File; docType: string }[] = [];
    if (uploadedAadhaar) uploads.push({ file: uploadedAadhaar, docType: 'Aadhaar Card' });
    if (uploadedPan) uploads.push({ file: uploadedPan, docType: 'PAN Card' });
    if (uploadedCertificates) uploads.push({ file: uploadedCertificates, docType: 'Certificates' });
    if (uploadedLicense) uploads.push({ file: uploadedLicense, docType: 'Qualification' });

    if (uploads.length === 0) {
      toast.error('No new document files selected to upload.');
      return;
    }

    setUploadingDocs(true);
    try {
      for (const item of uploads) {
        await handleUploadSingleDocument(item.file, item.docType);
      }
      toast.success('KYC documents submitted for verification!');
      setUploadedAadhaar(null);
      setUploadedPan(null);
      setUploadedCertificates(null);
      setUploadedLicense(null);
      fetchDocuments(techProfileId);
    } catch (err: any) {
      toast.error(err.message || 'Failed uploading documents');
    } finally {
      setUploadingDocs(false);
    }
  };

  // Document Helpers
  const docAadhaar = documents.find((d) => d.document_type === 'Aadhaar Card');
  const docPan = documents.find((d) => d.document_type === 'PAN Card');
  const docCert = documents.find((d) => d.document_type === 'Certificates');
  const docLicense = documents.find((d) => d.document_type === 'Qualification');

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
        <span className="text-slate-400 font-bold animate-pulse">Loading profile settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Technician Profile Configuration</h1>
          <p className="text-sm text-neutral mt-1">
            Complete shop details, experience history, service areas, and verification documents.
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
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded-full border border-amber-200 text-xs font-extrabold">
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
                          {fullName ? fullName.slice(0, 2).toUpperCase() : 'TECH'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 w-full">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Profile Photo / Logo</label>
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
                      placeholder="e.g. Rajesh Kumar"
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
                      placeholder="10-digit mobile number (e.g. 9876543210)"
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

              {/* Service Mode Selection */}
              <div className="space-y-4 border-b pb-6">
                <h3 className="text-lg font-bold text-slate-800">2. Operating Setup</h3>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-2">Service Mode</label>
                  <p className="text-[11px] text-slate-500 mb-3">
                    This determines how the dispatch system routes jobs to you. Choose accurately.
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    {([
                      { key: 'OnsiteRepair', label: '🏠 Onsite / Freelance', sub: 'I visit customer location' },
                      { key: 'Both', label: '↔ Both Modes', sub: 'Onsite + Workshop' },
                      { key: 'WorkshopRepair', label: '🏪 Workshop / Lab', sub: 'Customers send devices' },
                    ] as const).map(({ key, label, sub }) => (
                      <button
                        key={key}
                        type="button"
                        disabled={!isEditing}
                        onClick={() => {
                          setServiceMode(key);
                          // Keep freelancer field in sync for backward-compat
                          setFreelancer(key === 'OnsiteRepair' || key === 'Both');
                        }}
                        className={`p-3 border rounded-lg text-center transition-all disabled:cursor-not-allowed ${
                          serviceMode === key
                            ? 'border-primary bg-primary/5 text-primary shadow-sm shadow-primary/10'
                            : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-sm">{label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                  {serviceMode === 'OnsiteRepair' && isEditing && (
                    <p className="text-[11px] text-amber-600 font-semibold mt-2">
                      ⚡ Onsite mode: your GPS location must be shared and fresh (within 5 minutes) to receive onsite job offers.
                    </p>
                  )}
                </div>

                {!freelancer && (
                  <div className="grid gap-4 sm:grid-cols-2 animate-fadeIn pt-2">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Shop Name</label>
                      <Input
                        required
                        disabled={!isEditing}
                        placeholder="e.g. PC Fix Bengaluru"
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Shop Address</label>
                      <Input
                        required
                        disabled={!isEditing}
                        placeholder="e.g. 10th Cross, Indiranagar"
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Expertise & Schedule */}
              <div className="space-y-4 border-b pb-6">
                <h3 className="text-lg font-bold text-slate-800">3. Expertise & Schedule</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Years of Experience</label>
                    <Input
                      type="number"
                      min="0"
                      disabled={!isEditing}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Highest Qualification</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. Diploma in hardware, Certified Engineer"
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Daily Operating Hours</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. 09:00 AM - 07:00 PM"
                      value={workingHours}
                      onChange={(e) => setWorkingHours(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Service Area Radius (in KM)</label>
                    <Input
                      type="number"
                      min="1"
                      disabled={!isEditing}
                      value={serviceRadius}
                      onChange={(e) => setServiceRadius(Number(e.target.value))}
                    />
                  </div>
                </div>

                {/* Weekly days checkboxes */}
                <div className="space-y-2 pt-2">
                  <label className="text-xs font-bold text-slate-700">Working Days Availability</label>
                  <div className="flex flex-wrap gap-2">
                    {daysOfWeek.map((day) => {
                      const isSelected = selectedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={!isEditing}
                          onClick={() => toggleDay(day)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-full border transition-all disabled:cursor-not-allowed ${
                            isSelected
                              ? 'bg-primary text-white border-primary'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(dynamicDeviceTypes.length > 0 || dynamicSkills.length > 0) && (
                  <div className="space-y-2 pt-3 border-t">
                    <label className="text-xs font-bold text-slate-700">Platform Active Devices & Technical Skills</label>
                    <div className="flex flex-wrap gap-1.5">
                      {dynamicDeviceTypes.map((dt) => (
                        <span key={dt.id} className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-[11px] font-bold border border-slate-200">
                          {dt.icon || '💻'} {dt.name}
                        </span>
                      ))}
                      {dynamicSkills.map((sk) => (
                        <span key={sk.id} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-md text-[11px] font-bold border border-indigo-200">
                          ⚡ {sk.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Payout Credentials */}
              <div className="space-y-4 border-b pb-6">
                <h3 className="text-lg font-bold text-slate-800">4. Payout Credentials</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">UPI Address (UPI ID)</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. fixedtech@okhdfc"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">GST Registration Number (Optional)</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="29AAAAA1111A1Z1"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Bank Name</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. HDFC Bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">IFSC Code</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="e.g. HDFC0001234"
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
                    <Input
                      disabled={!isEditing}
                      placeholder="12-digit Account Number"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom bar */}
              <div className="pt-2 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <label className="text-xs font-bold text-slate-700">Availability Status</label>
                  <Select
                    disabled={!isEditing}
                    options={[
                      { value: 'Offline', label: 'Offline' },
                      { value: 'Available', label: 'Online & Available' },
                      { value: 'Busy', label: 'Online & Busy' },
                    ]}
                    value={availabilityStatus}
                    onChange={(e) => setAvailabilityStatus(e.target.value)}
                  />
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
                      {isExistingProfile ? 'Save Changes' : 'Save Operating Profile'}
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
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Practitioner Status</h3>
            <div className="flex items-center justify-between py-2 text-xs">
              <span className="font-bold text-slate-500">Manual Verification:</span>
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
              Once you submit your Aadhaar card and PAN details, our admin panel will verify the licenses within 24 hours.
            </p>
          </Card>

          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">KYC Document Submission</h3>
            
            <div className="space-y-4">
              {renderDocUploadField('Aadhaar Card', docAadhaar, showReplaceAadhaar, setShowReplaceAadhaar, uploadedAadhaar, setUploadedAadhaar)}
              {renderDocUploadField('PAN Card', docPan, showReplacePan, setShowReplacePan, uploadedPan, setUploadedPan)}
              {renderDocUploadField('Certificates', docCert, showReplaceCert, setShowReplaceCert, uploadedCertificates, setUploadedCertificates)}
              {renderDocUploadField('Repair License', docLicense, showReplaceLicense, setShowReplaceLicense, uploadedLicense, setUploadedLicense)}

              <Button
                disabled={!isEditing || (!uploadedAadhaar && !uploadedPan && !uploadedCertificates && !uploadedLicense)}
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
              <h3 className="font-bold text-slate-800 text-xs border-b pb-2">Submitted Credentials</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {documents.map((doc) => (
                  <div key={doc.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-700">{doc.document_type === 'Qualification' ? 'Repair License' : doc.document_type}</p>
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

export default TechnicianProfile;
