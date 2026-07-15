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
import { auditEngine } from '@/utils/auditEngine';
import { cn } from '@/lib/utils';

export const TechnicianProfile: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();
  
  // Profile settings state
  const [techProfileId, setTechProfileId] = useState<string | null>(null);
  const [freelancer, setFreelancer] = useState(true);
  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [experienceYears, setExperienceYears] = useState(0);
  const [qualification, setQualification] = useState('');
  const [workingHours, setWorkingHours] = useState('09:00 AM - 06:00 PM');
  const [serviceRadius, setServiceRadius] = useState(10);
  
  // Weekly availability array
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  
  // Payment info
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState('Offline');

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

  async function fetchTechProfile() {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await (supabase
        .from('technician_profiles') as any)
        .select('*')
        .eq('profile_id', profile?.id || user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setTechProfileId(data.id);
        setFreelancer(data.freelancer);
        setShopName(data.shop_name || '');
        setShopAddress(data.shop_address || '');
        setExperienceYears(data.experience_years);
        setQualification(data.qualification || '');
        setWorkingHours(data.working_hours || '09:00 AM - 06:00 PM');
        setServiceRadius(data.service_radius || 10);
        setSelectedDays(data.working_days || []);
        setUpiId(data.upi_id || '');
        setBankName(data.bank_name || '');
        setAccountNumber(data.account_number || '');
        setIfscCode(data.ifsc_code || '');
        setGstNumber(data.gst_number || '');
        setAvailabilityStatus(data.availability_status || 'Offline');

        // Fetch documents
        fetchDocuments(data.id);
      }
    } catch {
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
      // Reset replace flags on fresh fetch
      setShowReplaceAadhaar(false);
      setShowReplacePan(false);
      setShowReplaceCert(false);
      setShowReplaceLicense(false);
    } catch (err: any) {
      console.error(err);
    }
  }

  useEffect(() => {
    fetchTechProfile();
  }, [user]);

  const toggleDay = (day: string) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    const payload = {
      profile_id: profile?.id || user.id,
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
    };

    try {
      let techId = techProfileId;
      
      // Prevent duplicates by checking profile_id unique key on first save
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
        // Update profile
        const { error } = await (supabase
          .from('technician_profiles') as any)
          .update(payload)
          .eq('id', techId);

        if (error) throw error;
      } else {
        // Insert new profile
        const { data, error } = await (supabase
          .from('technician_profiles') as any)
          .insert(payload)
          .select()
          .single();

        if (error) throw error;
        techId = data.id;
        setTechProfileId(techId);
      }

      await auditEngine.logAdminAction('tech_profile_update', techId || 'new', {
        userId: user.id,
        role: 'technician',
      });

      toast.success('Technician profile saved successfully!');
      refreshProfile();
      if (techId) {
        fetchDocuments(techId);
      }
    } catch (err: any) {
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
      toast.warning('Please save your profile information first before uploading credentials.');
      return;
    }

    setUploadingDocs(true);
    try {
      if (uploadedAadhaar) {
        await handleUploadSingleDocument(uploadedAadhaar, 'Aadhaar');
        setUploadedAadhaar(null);
      }
      if (uploadedPan) {
        await handleUploadSingleDocument(uploadedPan, 'PAN');
        setUploadedPan(null);
      }
      if (uploadedCertificates) {
        await handleUploadSingleDocument(uploadedCertificates, 'Certificate');
        setUploadedCertificates(null);
      }
      if (uploadedLicense) {
        await handleUploadSingleDocument(uploadedLicense, 'Qualification');
        setUploadedLicense(null);
      }

      toast.success('KYC documents submitted for verification review.');
      fetchDocuments(techProfileId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload verification documents.');
    } finally {
      setUploadingDocs(false);
    }
  };

  const docAadhaar = documents.find((d) => d.document_type === 'Aadhaar');
  const docPan = documents.find((d) => d.document_type === 'PAN');
  const docCert = documents.find((d) => d.document_type === 'Certificate');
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
        <span className="text-slate-400 font-bold animate-pulse">Loading profile settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Technician Profile Configuration</h1>
        <p className="text-sm text-neutral mt-1">
          Complete shop details, experience history, service areas, and verification documents.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-3">
        {/* Left Side: Setup Forms */}
        <div className="md:col-span-2 space-y-6">
          <Card className="p-6 border-slate-200 shadow-md">
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <h3 className="text-lg font-bold text-slate-800 border-b pb-2">1. Operating Setup</h3>

              {/* Freelancer vs Shop selection */}
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setFreelancer(true)}
                  className={`p-4 border rounded-lg text-center font-bold transition-all ${
                    freelancer
                      ? 'border-primary bg-primary/5 text-primary shadow-sm shadow-primary/10'
                      : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
                  }`}
                >
                  Freelancer / On-site Tech
                </button>
                <button
                  type="button"
                  onClick={() => setFreelancer(false)}
                  className={`p-4 border rounded-lg text-center font-bold transition-all ${
                    !freelancer
                      ? 'border-primary bg-primary/5 text-primary shadow-sm shadow-primary/10'
                      : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
                  }`}
                >
                  Shop Owner / Service Hub
                </button>
              </div>

              {!freelancer && (
                <div className="grid gap-4 sm:grid-cols-2 animate-fadeIn">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Shop Name</label>
                    <Input
                      required
                      placeholder="e.g. PC Fix Bengaluru"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Shop Address</label>
                    <Input
                      required
                      placeholder="e.g. 10th Cross, Indiranagar"
                      value={shopAddress}
                      onChange={(e) => setShopAddress(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <h3 className="text-lg font-bold text-slate-800 border-b pb-2">2. Expertise & Schedule</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Years of Experience</label>
                  <Input
                    type="number"
                    min="0"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Highest Qualification</label>
                  <Input
                    placeholder="e.g. Diploma in hardware, Certified Engineer"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Daily Operating Hours</label>
                  <Input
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
                    value={serviceRadius}
                    onChange={(e) => setServiceRadius(Number(e.target.value))}
                  />
                </div>
              </div>

              {/* Weekly days checkboxes */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">Working Days Availability</label>
                <div className="flex flex-wrap gap-2">
                  {daysOfWeek.map((day) => {
                    const isSelected = selectedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-full border transition-all ${
                          isSelected
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <h3 className="text-lg font-bold text-slate-800 border-b pb-2">3. Payout Credentials</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">UPI Address (UPI ID)</label>
                  <Input
                    placeholder="e.g. fixedtech@okhdfc"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">GST Registration Number (Optional)</label>
                  <Input
                    placeholder="29AAAAA1111A1Z1"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Bank Name</label>
                  <Input
                    placeholder="e.g. HDFC Bank"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">IFSC Code</label>
                  <Input
                    placeholder="e.g. HDFC0001234"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
                  <Input
                    placeholder="12-digit Account Number"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="border-t pt-4 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <label className="text-xs font-bold text-slate-700">Availability status</label>
                  <Select
                    options={[
                      { value: 'Offline', label: 'Offline' },
                      { value: 'Available', label: 'Online & Available' },
                      { value: 'Busy', label: 'Online & Busy' },
                    ]}
                    value={availabilityStatus}
                    onChange={(e) => setAvailabilityStatus(e.target.value)}
                  />
                </div>
                <Button type="submit" loading={saving} className="px-6">
                  Save Operating Profile
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Right Side: Verification Status & Documents */}
        <div className="space-y-6">
          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Practitioner Status</h3>
            <div className="flex items-center justify-between py-2 text-xs">
              <span className="font-bold text-slate-500">Manual verification:</span>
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
                disabled={!uploadedAadhaar && !uploadedPan && !uploadedCertificates && !uploadedLicense}
                loading={uploadingDocs}
                onClick={handleUploadDocuments}
                className="w-full mt-2"
              >
                Upload Documents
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
