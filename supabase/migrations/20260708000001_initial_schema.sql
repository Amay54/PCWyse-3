-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Helper function to automatically update updated_at timestamp
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

-- 1. Profiles Table
create table public.profiles (
  id uuid primary key default uuid_generate_v4(),
  auth_user_id uuid unique,
  role text not null check (role in ('customer', 'technician', 'delivery_partner', 'admin')),
  full_name text not null,
  email text not null unique,
  phone_number text not null,
  profile_photo text,
  is_verified boolean not null default false,
  account_status text not null default 'Pending' check (account_status in ('Pending', 'Active', 'Suspended', 'Blocked')),
  last_login timestamp with time zone,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 2. Customer Addresses Table
create table public.customer_addresses (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  address_line text not null,
  landmark text,
  city text not null,
  state text not null,
  postal_code text not null,
  latitude double precision,
  longitude double precision,
  is_default boolean not null default false,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 3. Technician Profiles Table
create table public.technician_profiles (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  shop_name text,
  freelancer boolean not null default true,
  experience_years integer not null default 0,
  qualification text,
  languages text[] not null default '{}',
  supported_brands text[] not null default '{}',
  working_days text[] not null default '{}',
  working_hours text,
  shop_address text,
  latitude double precision,
  longitude double precision,
  service_radius double precision, -- in km
  upi_id text,
  bank_name text,
  account_number text,
  ifsc_code text,
  gst_number text,
  technician_class text not null default 'C' check (technician_class in ('A', 'B', 'C')),
  average_rating numeric(3,2) not null default 0.00,
  completed_repairs integer not null default 0,
  availability_status text not null default 'Offline' check (availability_status in ('Available', 'Busy', 'Offline')),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 4. Technician Documents Table
create table public.technician_documents (
  id uuid primary key default uuid_generate_v4(),
  technician_id uuid not null references public.technician_profiles(id) on delete cascade,
  document_type text not null check (document_type in ('Aadhaar', 'PAN', 'Qualification', 'Certificate', 'Profile Photo')),
  file_url text not null,
  verification_status text not null default 'Pending' check (verification_status in ('Pending', 'Approved', 'Rejected')),
  verified_by uuid references public.profiles(id),
  verified_at timestamp with time zone,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 5. Repair Requests Table
create table public.repair_requests (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id),
  technician_id uuid references public.technician_profiles(id),
  delivery_partner_id uuid references public.profiles(id),
  brand text not null,
  model text not null,
  serial_number text,
  problem_category text not null,
  problem_description text not null,
  estimated_price numeric(10,2) not null default 0.00,
  priority_type text not null check (priority_type in ('Normal', 'Express', 'Emergency')),
  pickup_address_id uuid not null references public.customer_addresses(id),
  preferred_date date not null,
  preferred_time text not null,
  repair_status text not null default 'Submitted' check (repair_status in (
    'Submitted', 'Accepted', 'Pickup Assigned', 'Laptop Picked', 'Diagnosis', 
    'Repairing', 'Testing', 'Completed', 'Returning', 'Delivered', 'Cancelled'
  )),
  payment_status text not null default 'Pending' check (payment_status in ('Pending', 'Paid', 'Failed', 'Refunded')),
  delivery_required boolean not null default true,
  deleted_at timestamp with time zone,
  deleted_by uuid references public.profiles(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 6. Repair Status History Table
create table public.repair_status_history (
  id uuid primary key default uuid_generate_v4(),
  repair_request_id uuid not null references public.repair_requests(id) on delete cascade,
  status text not null,
  changed_by uuid not null references public.profiles(id),
  remarks text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 7. Delivery Assignments Table
create table public.delivery_assignments (
  id uuid primary key default uuid_generate_v4(),
  repair_request_id uuid not null references public.repair_requests(id) on delete cascade,
  delivery_partner_id uuid not null references public.profiles(id),
  pickup_otp text not null,
  delivery_otp text not null,
  status text not null default 'Assigned' check (status in (
    'Assigned', 'Picked', 'Delivered to Technician', 'Picked from Technician', 'Delivered to Customer', 'Completed'
  )),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 8. Delivery Tracking Table
create table public.delivery_tracking (
  id uuid primary key default uuid_generate_v4(),
  assignment_id uuid not null references public.delivery_assignments(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  timestamp timestamp with time zone not null default timezone('utc'::text, now())
);

-- 9. Payments Table
create table public.payments (
  id uuid primary key default uuid_generate_v4(),
  repair_request_id uuid references public.repair_requests(id),
  customer_id uuid not null references public.profiles(id),
  payment_type text not null check (payment_type in ('Repair', 'Priority', 'Video Consultation')),
  amount numeric(10,2) not null,
  currency text not null default 'INR',
  payment_status text not null default 'Pending' check (payment_status in ('Pending', 'Paid', 'Failed', 'Refunded')),
  payment_provider text not null default 'Razorpay',
  provider_reference text,
  deleted_at timestamp with time zone,
  deleted_by uuid references public.profiles(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 10. Payment Transactions Table
create table public.payment_transactions (
  id uuid primary key default uuid_generate_v4(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  gateway_request jsonb,
  gateway_response jsonb,
  status text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 11. Consultation Bookings Table
create table public.consultation_bookings (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id),
  technician_id uuid not null references public.technician_profiles(id),
  duration text not null check (duration in ('15 Minutes', '30 Minutes', '60 Minutes')),
  scheduled_date date not null,
  scheduled_time text not null,
  consultation_status text not null default 'Booked' check (consultation_status in ('Booked', 'Accepted', 'Completed', 'Cancelled')),
  payment_id uuid references public.payments(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 12. Video Consultations Table
create table public.video_consultations (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid not null references public.consultation_bookings(id) on delete cascade,
  meeting_provider text not null default 'mock',
  meeting_room text not null,
  meeting_link text not null,
  meeting_start timestamp with time zone,
  meeting_end timestamp with time zone,
  notes text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 13. Ratings Table
create table public.ratings (
  id uuid primary key default uuid_generate_v4(),
  repair_request_id uuid not null unique references public.repair_requests(id) on delete cascade,
  customer_id uuid not null references public.profiles(id),
  technician_rating integer check (technician_rating >= 1 and technician_rating <= 5),
  delivery_rating integer check (delivery_rating >= 1 and delivery_rating <= 5),
  overall_rating integer not null check (overall_rating >= 1 and overall_rating <= 5),
  comment text,
  deleted_at timestamp with time zone,
  deleted_by uuid references public.profiles(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 14. Notifications Table
create table public.notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null check (notification_type in ('Repair', 'Payment', 'Delivery', 'Video', 'System')),
  is_read boolean not null default false,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 15. Support Tickets Table
create table public.support_tickets (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id),
  repair_request_id uuid references public.repair_requests(id),
  subject text not null,
  description text not null,
  status text not null default 'Open' check (status in ('Open', 'In Progress', 'Resolved', 'Closed')),
  assigned_admin uuid references public.profiles(id),
  deleted_at timestamp with time zone,
  deleted_by uuid references public.profiles(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 16. Activity Logs Table
create table public.activity_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id),
  activity text not null,
  ip_address text,
  device text,
  deleted_at timestamp with time zone,
  deleted_by uuid references public.profiles(id),
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 17. System Settings Table
create table public.system_settings (
  id uuid primary key default uuid_generate_v4(),
  setting_key text not null unique,
  setting_value text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- 18. Priority Services Table
create table public.priority_services (
  id uuid primary key default uuid_generate_v4(),
  priority_type text not null unique check (priority_type in ('Normal', 'Express', 'Emergency')),
  extra_charge numeric(10,2) not null default 0.00,
  estimated_response_time text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- Triggers for updated_at updates
create trigger handle_updated_at_profiles before update on public.profiles for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_customer_addresses before update on public.customer_addresses for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_technician_profiles before update on public.technician_profiles for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_technician_documents before update on public.technician_documents for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_repair_requests before update on public.repair_requests for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_delivery_assignments before update on public.delivery_assignments for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_payments before update on public.payments for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_consultation_bookings before update on public.consultation_bookings for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_support_tickets before update on public.support_tickets for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_system_settings before update on public.system_settings for each row execute procedure update_updated_at_column();
create trigger handle_updated_at_priority_services before update on public.priority_services for each row execute procedure update_updated_at_column();

-- Auth new user sync profile trigger
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, auth_user_id, role, full_name, email, phone_number, is_verified, account_status)
  values (
    new.id,
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'customer'),
    coalesce(new.raw_user_meta_data->>'full_name', 'PCWyse User'),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone_number', ''),
    false,
    'Pending'
  )
  on conflict (id) do update set
    role = coalesce(public.profiles.role, coalesce(new.raw_user_meta_data->>'role', 'customer')),
    full_name = coalesce(new.raw_user_meta_data->>'full_name', public.profiles.full_name),
    phone_number = coalesce(new.raw_user_meta_data->>'phone_number', public.profiles.phone_number),
    email = new.email;
  return new;
end;
$$ language plpgsql security definer;

-- Trigger should only bind if users table exists in trigger context (handled in Supabase deployment)
-- create trigger on_auth_user_created
--   after insert on auth.users
--   for each row execute procedure public.handle_new_user();

-- Indexes for performance
create index idx_profiles_email on public.profiles(email);
create index idx_profiles_phone on public.profiles(phone_number);
create index idx_repair_requests_status on public.repair_requests(repair_status);
create index idx_repair_requests_customer on public.repair_requests(customer_id);
create index idx_repair_requests_technician on public.repair_requests(technician_id);
create index idx_repair_requests_delivery on public.repair_requests(delivery_partner_id);
create index idx_payments_status on public.payments(payment_status);
create index idx_payments_customer on public.payments(customer_id);
create index idx_payments_repair on public.payments(repair_request_id);
create index idx_consultations_customer on public.consultation_bookings(customer_id);
create index idx_consultations_technician on public.consultation_bookings(technician_id);
create index idx_delivery_assignments_repair on public.delivery_assignments(repair_request_id);
create index idx_delivery_assignments_partner on public.delivery_assignments(delivery_partner_id);
create index idx_notifications_user on public.notifications(user_id);
create index idx_support_tickets_customer on public.support_tickets(customer_id);

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.technician_profiles enable row level security;
alter table public.technician_documents enable row level security;
alter table public.repair_requests enable row level security;
alter table public.repair_status_history enable row level security;
alter table public.delivery_assignments enable row level security;
alter table public.delivery_tracking enable row level security;
alter table public.payments enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.consultation_bookings enable row level security;
alter table public.video_consultations enable row level security;
alter table public.ratings enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.activity_logs enable row level security;
alter table public.system_settings enable row level security;
alter table public.priority_services enable row level security;

-- Row Level Security (RLS) Policy Definitions

-- profiles policies
create policy "Allow all users to view public profiles info" on public.profiles for select using (true);
create policy "Allow user to update own profile" on public.profiles for update using (auth.uid() = auth_user_id or coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin');
create policy "Allow admin full write profiles" on public.profiles for all using (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin');

-- customer_addresses policies
create policy "Allow customer view own addresses" on public.customer_addresses for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or 
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin') or
  -- Assigned technician
  auth.uid() in (
    select p.auth_user_id 
    from public.profiles p 
    join public.technician_profiles t on p.id = t.profile_id 
    join public.repair_requests r on t.id = r.technician_id 
    where r.pickup_address_id = public.customer_addresses.id
  ) or
  -- Assigned delivery partner
  auth.uid() in (
    select auth_user_id 
    from public.profiles p 
    join public.repair_requests r on p.id = r.delivery_partner_id 
    where r.pickup_address_id = public.customer_addresses.id
  )
);
create policy "Allow customer write own addresses" on public.customer_addresses for all using (auth.uid() in (select auth_user_id from public.profiles where id = customer_id));

-- technician_profiles policies
create policy "Allow select technician profiles" on public.technician_profiles for select using (true);
create policy "Allow technician edit own profile" on public.technician_profiles for update using (auth.uid() in (select auth_user_id from public.profiles where id = profile_id) or auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));

-- technician_documents policies
create policy "Allow technician view own docs" on public.technician_documents for select using (
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id) or 
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow technician insert own docs" on public.technician_documents for insert with check (
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id)
);
create policy "Allow admin write docs" on public.technician_documents for all using (auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));

-- repair_requests policies
create policy "Allow customer view own requests" on public.repair_requests for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id) or
  auth.uid() in (select auth_user_id from public.profiles where id = delivery_partner_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow customer create requests" on public.repair_requests for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id)
);
create policy "Allow update requests by assigned participants or candidates" on public.repair_requests for update using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id) or
  auth.uid() in (select auth_user_id from public.profiles where id = delivery_partner_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin') or
  (technician_id is null and auth.uid() in (select auth_user_id from public.profiles where role = 'technician')) or
  (delivery_partner_id is null and auth.uid() in (select auth_user_id from public.profiles where role = 'delivery_partner'))
);

-- repair_status_history policies
create policy "Allow select history by repair participants" on public.repair_status_history for select using (
  auth.uid() in (select auth_user_id from public.profiles p join public.repair_requests r on p.id = r.customer_id where r.id = repair_request_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.repair_requests r join public.technician_profiles t on r.technician_id = t.id on p.id = t.profile_id where r.id = repair_request_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.repair_requests r on p.id = r.delivery_partner_id where r.id = repair_request_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow write history by participants" on public.repair_status_history for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = changed_by) or
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
);

-- delivery_assignments policies
create policy "Allow select delivery assignments" on public.delivery_assignments for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = delivery_partner_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.repair_requests r on p.id = r.customer_id where r.id = repair_request_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.repair_requests r join public.technician_profiles t on r.technician_id = t.id on p.id = t.profile_id where r.id = repair_request_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow updates by assigned partner or admin" on public.delivery_assignments for update using (
  auth.uid() in (select auth_user_id from public.profiles where id = delivery_partner_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow admin and partner insert delivery assignments" on public.delivery_assignments for insert with check (
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin' or
  auth.uid() = (select auth_user_id from public.profiles where id = delivery_partner_id)
);
create policy "Allow admin delete delivery assignments" on public.delivery_assignments for delete using (
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
);

-- delivery_tracking policies
create policy "Allow select delivery tracking coordinates" on public.delivery_tracking for select using (true);
create policy "Allow insert coordinates by assigned partner" on public.delivery_tracking for insert with check (
  auth.uid() in (select auth_user_id from public.profiles p join public.delivery_assignments a on p.id = a.delivery_partner_id where a.id = assignment_id)
);

-- payments policies
create policy "Allow select payments" on public.payments for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow customer insert payments" on public.payments for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id)
);

-- payment_transactions policies
create policy "Allow admin view transactions" on public.payment_transactions for select using (auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));

-- consultation_bookings policies
create policy "Allow select consultation bookings" on public.consultation_bookings for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow customer create bookings" on public.consultation_bookings for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id)
);
create policy "Allow participants update bookings" on public.consultation_bookings for update using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.technician_profiles t on p.id = t.profile_id where t.id = technician_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);

-- video_consultations policies
create policy "Allow participants view meeting" on public.video_consultations for select using (
  auth.uid() in (select auth_user_id from public.profiles p join public.consultation_bookings b on p.id = b.customer_id where b.id = booking_id) or
  auth.uid() in (select auth_user_id from public.profiles p join public.consultation_bookings b join public.technician_profiles t on b.technician_id = t.id on p.id = t.profile_id where b.id = booking_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);

-- ratings policies
create policy "Allow select ratings" on public.ratings for select using (true);
create policy "Allow customer write own rating" on public.ratings for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id)
);

-- notifications policies
create policy "Allow select own notifications" on public.notifications for select using (auth.uid() in (select auth_user_id from public.profiles where id = user_id));
create policy "Allow update own notifications" on public.notifications for update using (auth.uid() in (select auth_user_id from public.profiles where id = user_id));

-- support_tickets policies
create policy "Allow select support tickets" on public.support_tickets for select using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);
create policy "Allow customer insert support ticket" on public.support_tickets for insert with check (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id)
);
create policy "Allow customer/admin update support ticket" on public.support_tickets for update using (
  auth.uid() in (select auth_user_id from public.profiles where id = customer_id) or
  auth.uid() in (select auth_user_id from public.profiles where role = 'admin')
);

-- activity_logs policies
create policy "Allow view activity logs by admin" on public.activity_logs for select using (auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));
create policy "Allow write log by self" on public.activity_logs for insert with check (auth.uid() in (select auth_user_id from public.profiles where id = user_id));

-- system_settings policies
create policy "Allow select system settings" on public.system_settings for select using (true);
create policy "Allow admin write settings" on public.system_settings for all using (auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));

-- priority_services policies
create policy "Allow select priority services" on public.priority_services for select using (true);
create policy "Allow admin write services" on public.priority_services for all using (auth.uid() in (select auth_user_id from public.profiles where role = 'admin'));

-- Realtime setup
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  alter publication supabase_realtime add table public.repair_requests;
  alter publication supabase_realtime add table public.repair_status_history;
  alter publication supabase_realtime add table public.delivery_tracking;
  alter publication supabase_realtime add table public.notifications;
  alter publication supabase_realtime add table public.consultation_bookings;
exception
  when others then
    null;
end $$;

-- Create buckets in storage schema
do $$
begin
  insert into storage.buckets (id, name, public)
  values 
    ('profile-images', 'profile-images', true),
    ('technician-documents', 'technician-documents', false),
    ('repair-images', 'repair-images', false),
    ('repair-videos', 'repair-videos', false),
    ('consultation-files', 'consultation-files', false),
    ('support-attachments', 'support-attachments', false)
  on conflict (id) do nothing;
exception
  when others then
    null;
end $$;


-- =========================================================================
-- 20. Automated Dispatch System & Match Engine (Production Hardened)
-- =========================================================================

CREATE OR REPLACE FUNCTION public.calculate_distance(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
RETURNS double precision AS $$
DECLARE
  r double precision := 6371; -- Earth's radius in KM
  dlat double precision;
  dlon double precision;
  a double precision;
  c double precision;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.calculate_distance(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
RETURNS double precision AS $$
DECLARE
  r double precision := 6371; -- Earth's radius in KM
  dlat double precision;
  dlon double precision;
  a double precision;
  c double precision;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN 9999.0;
  END IF;
  dlat := radians(lat2 - lat1);
  dlon := radians(lon2 - lon1);
  a := sin(dlat/2) * sin(dlat/2) + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2) * sin(dlon/2);
  c := 2 * atan2(sqrt(a), sqrt(1-a));
  RETURN r * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE TABLE IF NOT EXISTS public.dispatch_queue (
  id uuid primary key default uuid_generate_v4(),
  repair_request_id uuid not null references public.repair_requests(id) on delete cascade,
  round integer not null default 1,
  escalate_at timestamp with time zone not null,
  processed boolean not null default false,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint unique_repair_round unique (repair_request_id, round)
);

ALTER TABLE public.dispatch_queue ENABLE ROW LEVEL SECURITY;

-- Security hardening: Remove public select. ONLY admin can read/write dispatch_queue state.
DROP POLICY IF EXISTS "Allow public select dispatch_queue" ON public.dispatch_queue;
DROP POLICY IF EXISTS "Allow admin all dispatch_queue" ON public.dispatch_queue;

CREATE POLICY "Allow admin all dispatch_queue" ON public.dispatch_queue FOR ALL USING (
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
);

-- Performance Indexes for Scalability (O(log N) lookup support for 10k+ requests)
CREATE INDEX IF NOT EXISTS idx_dispatch_queue_repair_request ON public.dispatch_queue(repair_request_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_queue_processed ON public.dispatch_queue(processed);
CREATE INDEX IF NOT EXISTS idx_dispatch_queue_escalate_at ON public.dispatch_queue(escalate_at);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.dispatch_queue;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row record;
  cust_lat double precision;
  cust_lng double precision;
  tech_record record;
  tech_count integer := 0;
  lower_bound integer;
  upper_bound integer;
  title_text text;
  msg_text text;
BEGIN
  -- 1. Expiration sweep: delete any timed-out offers (older than 30s) database-side
  DELETE FROM public.notifications
  WHERE notification_type = 'System'
    AND title = 'New Repair Offer Available'
    AND created_at < timezone('utc'::text, now()) - interval '30 seconds';

  -- 2. Process active rounds
  FOR q_row IN 
    SELECT dq.*, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false 
      AND dq.escalate_at <= timezone('utc'::text, now())
      AND rr.technician_id IS NULL
      AND rr.repair_status = 'Submitted'
  LOOP
    SELECT coalesce(latitude, 12.9716), coalesce(longitude, 77.5946)
    INTO cust_lat, cust_lng
    FROM public.customer_addresses
    WHERE id = q_row.pickup_address_id;

    IF cust_lat IS NULL THEN
      cust_lat := 12.9716;
      cust_lng := 77.5946;
    END IF;

    IF q_row.round = 1 THEN
      lower_bound := 0;
      upper_bound := 10;
    ELSIF q_row.round = 2 THEN
      lower_bound := 10;
      upper_bound := 20;
    ELSE
      lower_bound := 30;
      upper_bound := 50;
    END IF;

    tech_count := 0;
    FOR tech_record IN
      SELECT 
        tp.profile_id,
        public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) as distance,
        (public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) * 0.4) +
        ((5.0 - coalesce(tp.average_rating, 5.0)) * 2.0) +
        (coalesce(tp.completed_repairs, 0) * 1.5) -
        (coalesce(tp.experience_years, 0) * 0.2) as score
      FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE p.account_status = 'Active'
        AND p.is_verified = true
        AND tp.availability_status = 'Available'
        AND EXISTS (
          SELECT 1 
          FROM unnest(tp.supported_brands) b 
          WHERE lower(b) = lower(q_row.brand)
        )
      ORDER BY score ASC
      OFFSET lower_bound
      LIMIT upper_bound
    LOOP
      title_text := 'New Repair Offer Available';
      msg_text := '[Round ' || q_row.round || '] Offer: ' || q_row.brand || ' ' || q_row.model || 
                  '. Dist: ' || round(tech_record.distance::numeric, 1) || 
                  ' KM. Score: ' || round(tech_record.score::numeric, 1) || '. Expires in 30s.';
      
      -- Idempotency check: prevent duplicate notifications
      IF NOT EXISTS (
        SELECT 1 
        FROM public.notifications 
        WHERE user_id = tech_record.profile_id 
          AND title = title_text 
          AND message = msg_text
      ) THEN
        INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
        VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
      END IF;

      tech_count := tech_count + 1;
    END LOOP;

    IF q_row.round < 3 AND tech_count > 0 THEN
      -- Idempotent queue insertion: check conflicts
      INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
      VALUES (
        q_row.repair_request_id,
        q_row.round + 1,
        timezone('utc'::text, now()) + interval '30 seconds',
        false
      )
      ON CONFLICT (repair_request_id, round) DO NOTHING;
    END IF;

    UPDATE public.dispatch_queue
    SET processed = true
    WHERE id = q_row.id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.handle_new_repair_dispatch()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
  VALUES (new.id, 1, timezone('utc'::text, now()), false)
  ON CONFLICT (repair_request_id, round) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_new_repair_dispatch ON public.repair_requests;
CREATE TRIGGER trigger_new_repair_dispatch
AFTER INSERT ON public.repair_requests
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_repair_dispatch();

-- Schedule job execution database-side using pg_cron (if available)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.unschedule('process-dispatch-queue-cron');
  PERFORM cron.schedule(
    'process-dispatch-queue-cron',
    '* * * * *', -- cron scheduler runs sweep check every 1 minute
    'SELECT public.process_dispatch_queue()'
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron extension not available or permission denied.';
END $$;

