-- Complaint Management System Migration
CREATE TABLE IF NOT EXISTS customer_complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    repair_id UUID REFERENCES repair_requests(id) ON DELETE SET NULL,
    target_type TEXT NOT NULL, -- 'Technician', 'Delivery Partner', 'Repair Quality', 'Behaviour', 'Delay', 'Payment', 'Other'
    target_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    image_urls TEXT[] DEFAULT '{}',
    priority TEXT DEFAULT 'Medium', -- 'Low', 'Medium', 'High', 'Critical'
    status TEXT DEFAULT 'Pending', -- 'Pending', 'Under Review', 'Resolved', 'Rejected'
    assigned_admin_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    resolution_notes TEXT,
    admin_action_taken TEXT, -- 'Warning', 'Suspend', 'Revoke Verification', 'Archive Account', 'None'
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE customer_complaints ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Customers can view their own complaints"
    ON customer_complaints FOR SELECT
    USING (auth.uid() = customer_id);

CREATE POLICY "Customers can insert complaints"
    ON customer_complaints FOR INSERT
    WITH CHECK (auth.uid() = customer_id);

CREATE POLICY "Admins can view and manage all complaints"
    ON customer_complaints FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
    );
