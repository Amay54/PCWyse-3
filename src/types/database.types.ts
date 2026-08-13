export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          auth_user_id: string | null
          role: 'customer' | 'technician' | 'delivery_partner' | 'admin'
          full_name: string
          email: string
          phone_number: string
          profile_photo: string | null
          is_verified: boolean
          account_status: 'Pending' | 'Active' | 'Suspended' | 'Blocked'
          last_login: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          auth_user_id?: string | null
          role: 'customer' | 'technician' | 'delivery_partner' | 'admin'
          full_name: string
          email: string
          phone_number: string
          profile_photo?: string | null
          is_verified?: boolean
          account_status?: 'Pending' | 'Active' | 'Suspended' | 'Blocked'
          last_login?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          auth_user_id?: string | null
          role?: 'customer' | 'technician' | 'delivery_partner' | 'admin'
          full_name?: string
          email?: string
          phone_number?: string
          profile_photo?: string | null
          is_verified?: boolean
          account_status?: 'Pending' | 'Active' | 'Suspended' | 'Blocked'
          last_login?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          id: string
          customer_id: string
          address_line: string
          landmark: string | null
          city: string
          state: string
          postal_code: string
          latitude: number | null
          longitude: number | null
          is_default: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          address_line: string
          landmark?: string | null
          city: string
          state: string
          postal_code: string
          latitude?: number | null
          longitude?: number | null
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          customer_id?: string
          address_line?: string
          landmark?: string | null
          city?: string
          state?: string
          postal_code?: string
          latitude?: number | null
          longitude?: number | null
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      technician_profiles: {
        Row: {
          id: string
          profile_id: string
          shop_name: string | null
          freelancer: boolean
          experience_years: number
          qualification: string | null
          languages: string[]
          working_days: string[]
          working_hours: string | null
          shop_address: string | null
          latitude: number | null
          longitude: number | null
          service_radius: number | null
          upi_id: string | null
          bank_name: string | null
          account_number: string | null
          ifsc_code: string | null
          gst_number: string | null
          technician_class: 'A' | 'B' | 'C'
          average_rating: number
          completed_repairs: number
          availability_status: 'Available' | 'Busy' | 'Offline'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          profile_id: string
          shop_name?: string | null
          freelancer?: boolean
          experience_years?: number
          qualification?: string | null
          languages?: string[]
          working_days?: string[]
          working_hours?: string | null
          shop_address?: string | null
          latitude?: number | null
          longitude?: number | null
          service_radius?: number | null
          upi_id?: string | null
          bank_name?: string | null
          account_number?: string | null
          ifsc_code?: string | null
          gst_number?: string | null
          technician_class?: 'A' | 'B' | 'C'
          average_rating?: number
          completed_repairs?: number
          availability_status?: 'Available' | 'Busy' | 'Offline'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          profile_id?: string
          shop_name?: string | null
          freelancer?: boolean
          experience_years?: number
          qualification?: string | null
          languages?: string[]
          working_days?: string[]
          working_hours?: string | null
          shop_address?: string | null
          latitude?: number | null
          longitude?: number | null
          service_radius?: number | null
          upi_id?: string | null
          bank_name?: string | null
          account_number?: string | null
          ifsc_code?: string | null
          gst_number?: string | null
          technician_class?: 'A' | 'B' | 'C'
          average_rating?: number
          completed_repairs?: number
          availability_status?: 'Available' | 'Busy' | 'Offline'
          created_at?: string
          updated_at?: string
        }
      }
      technician_documents: {
        Row: {
          id: string
          technician_id: string
          document_type: 'Aadhaar' | 'PAN' | 'Qualification' | 'Certificate' | 'Profile Photo'
          file_url: string
          verification_status: 'Pending' | 'Approved' | 'Rejected'
          verified_by: string | null
          verified_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          technician_id: string
          document_type: 'Aadhaar' | 'PAN' | 'Qualification' | 'Certificate' | 'Profile Photo'
          file_url: string
          verification_status?: 'Pending' | 'Approved' | 'Rejected'
          verified_by?: string | null
          verified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          technician_id?: string
          document_type?: 'Aadhaar' | 'PAN' | 'Qualification' | 'Certificate' | 'Profile Photo'
          file_url?: string
          verification_status?: 'Pending' | 'Approved' | 'Rejected'
          verified_by?: string | null
          verified_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      repair_requests: {
        Row: {
          id: string
          customer_id: string
          technician_id: string | null
          delivery_partner_id: string | null
          brand: string
          model: string
          serial_number: string | null
          problem_category: string
          problem_description: string
          estimated_price: number
          priority_type: 'Normal' | 'Express' | 'Emergency'
          pickup_address_id: string
          preferred_date: string
          preferred_time: string
          repair_status: 'Submitted' | 'Accepted' | 'Travelling' | 'Pickup Assigned' | 'Laptop Picked' | 'Diagnosis' | 'Repairing' | 'Testing' | 'Completed' | 'Returning' | 'Delivered' | 'Cancelled'
          payment_status: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          delivery_required: boolean
          diagnostic_notes?: string | null
          part_cost?: number
          labor_cost?: number
          diagnostic_completed_at?: string | null
          repair_started_at?: string | null
          repair_completed_at?: string | null
          service_completed_at?: string | null
          deleted_at: string | null
          deleted_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          technician_id?: string | null
          delivery_partner_id?: string | null
          brand: string
          model: string
          serial_number?: string | null
          problem_category: string
          problem_description: string
          estimated_price?: number
          priority_type: 'Normal' | 'Express' | 'Emergency'
          pickup_address_id: string
          preferred_date: string
          preferred_time: string
          repair_status?: 'Submitted' | 'Accepted' | 'Travelling' | 'Pickup Assigned' | 'Laptop Picked' | 'Diagnosis' | 'Repairing' | 'Testing' | 'Completed' | 'Returning' | 'Delivered' | 'Cancelled'
          payment_status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          delivery_required?: boolean
          diagnostic_notes?: string | null
          part_cost?: number
          labor_cost?: number
          diagnostic_completed_at?: string | null
          repair_started_at?: string | null
          repair_completed_at?: string | null
          service_completed_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          customer_id?: string
          technician_id?: string | null
          delivery_partner_id?: string | null
          brand?: string
          model?: string
          serial_number?: string | null
          problem_category?: string
          problem_description?: string
          estimated_price?: number
          priority_type?: 'Normal' | 'Express' | 'Emergency'
          pickup_address_id?: string
          preferred_date?: string
          preferred_time?: string
          repair_status?: 'Submitted' | 'Accepted' | 'Travelling' | 'Pickup Assigned' | 'Laptop Picked' | 'Diagnosis' | 'Repairing' | 'Testing' | 'Completed' | 'Returning' | 'Delivered' | 'Cancelled'
          payment_status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          delivery_required?: boolean
          diagnostic_notes?: string | null
          part_cost?: number
          labor_cost?: number
          diagnostic_completed_at?: string | null
          repair_started_at?: string | null
          repair_completed_at?: string | null
          service_completed_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      repair_status_history: {
        Row: {
          id: string
          repair_request_id: string
          status: string
          changed_by: string
          remarks: string | null
          created_at: string
        }
        Insert: {
          id?: string
          repair_request_id: string
          status: string
          changed_by: string
          remarks?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          repair_request_id?: string
          status?: string
          changed_by?: string
          remarks?: string | null
          created_at?: string
        }
      }
      delivery_assignments: {
        Row: {
          id: string
          repair_request_id: string
          delivery_partner_id: string
          pickup_otp: string
          delivery_otp: string
          status: 'Assigned' | 'Picked' | 'Delivered to Technician' | 'Picked from Technician' | 'Delivered to Customer' | 'Completed'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          repair_request_id: string
          delivery_partner_id: string
          pickup_otp: string
          delivery_otp: string
          status?: 'Assigned' | 'Picked' | 'Delivered to Technician' | 'Picked from Technician' | 'Delivered to Customer' | 'Completed'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          repair_request_id?: string
          delivery_partner_id?: string
          pickup_otp?: string
          delivery_otp?: string
          status?: 'Assigned' | 'Picked' | 'Delivered to Technician' | 'Picked from Technician' | 'Delivered to Customer' | 'Completed'
          created_at?: string
          updated_at?: string
        }
      }
      delivery_tracking: {
        Row: {
          id: string
          assignment_id: string
          latitude: number
          longitude: number
          timestamp: string
        }
        Insert: {
          id?: string
          assignment_id: string
          latitude: number
          longitude: number
          timestamp?: string
        }
        Update: {
          id?: string
          assignment_id?: string
          latitude?: number
          longitude?: number
          timestamp?: string
        }
      }
      payments: {
        Row: {
          id: string
          repair_request_id: string | null
          customer_id: string
          payment_type: 'Repair' | 'Priority' | 'Video Consultation'
          amount: number
          currency: string
          payment_status: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          payment_provider: string
          provider_reference: string | null
          deleted_at: string | null
          deleted_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          repair_request_id?: string | null
          customer_id: string
          payment_type: 'Repair' | 'Priority' | 'Video Consultation'
          amount: number
          currency?: string
          payment_status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          payment_provider?: string
          provider_reference?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          repair_request_id?: string | null
          customer_id?: string
          payment_type?: 'Repair' | 'Priority' | 'Video Consultation'
          amount?: number
          currency?: string
          payment_status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded'
          payment_provider?: string
          provider_reference?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      payment_transactions: {
        Row: {
          id: string
          payment_id: string
          gateway_request: Json | null
          gateway_response: Json | null
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          payment_id: string
          gateway_request?: Json | null
          gateway_response?: Json | null
          status: string
          created_at?: string
        }
        Update: {
          id?: string
          payment_id?: string
          gateway_request?: Json | null
          gateway_response?: Json | null
          status?: string
          created_at?: string
        }
      }
      consultation_bookings: {
        Row: {
          id: string
          customer_id: string
          technician_id: string
          duration: '15 Minutes' | '30 Minutes' | '60 Minutes'
          scheduled_date: string
          scheduled_time: string
          consultation_status: 'Booked' | 'Accepted' | 'Completed' | 'Cancelled'
          payment_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          technician_id: string
          duration: '15 Minutes' | '30 Minutes' | '60 Minutes'
          scheduled_date: string
          scheduled_time: string
          consultation_status?: 'Booked' | 'Accepted' | 'Completed' | 'Cancelled'
          payment_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          customer_id?: string
          technician_id?: string
          duration?: '15 Minutes' | '30 Minutes' | '60 Minutes'
          scheduled_date?: string
          scheduled_time?: string
          consultation_status?: 'Booked' | 'Accepted' | 'Completed' | 'Cancelled'
          payment_id?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      video_consultations: {
        Row: {
          id: string
          booking_id: string
          meeting_provider: string
          meeting_room: string
          meeting_link: string
          meeting_start: string | null
          meeting_end: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          booking_id: string
          meeting_provider?: string
          meeting_room: string
          meeting_link: string
          meeting_start?: string | null
          meeting_end?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          booking_id?: string
          meeting_provider?: string
          meeting_room?: string
          meeting_link?: string
          meeting_start?: string | null
          meeting_end?: string | null
          notes?: string | null
          created_at?: string
        }
      }
      ratings: {
        Row: {
          id: string
          repair_request_id: string
          customer_id: string
          technician_rating: number | null
          delivery_rating: number | null
          overall_rating: number
          comment: string | null
          deleted_at: string | null
          deleted_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          repair_request_id: string
          customer_id: string
          technician_rating?: number | null
          delivery_rating?: number | null
          overall_rating: number
          comment?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          repair_request_id?: string
          customer_id?: string
          technician_rating?: number | null
          delivery_rating?: number | null
          overall_rating?: number
          comment?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
        }
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          title: string
          message: string
          notification_type: 'Repair' | 'Payment' | 'Delivery' | 'Video' | 'System'
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          message: string
          notification_type: 'Repair' | 'Payment' | 'Delivery' | 'Video' | 'System'
          is_read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          message?: string
          notification_type?: 'Repair' | 'Payment' | 'Delivery' | 'Video' | 'System'
          is_read?: boolean
          created_at?: string
        }
      }
      support_tickets: {
        Row: {
          id: string
          customer_id: string
          repair_request_id: string | null
          subject: string
          description: string
          status: 'Open' | 'In Progress' | 'Resolved' | 'Closed'
          assigned_admin: string | null
          deleted_at: string | null
          deleted_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          repair_request_id?: string | null
          subject: string
          description: string
          status?: 'Open' | 'In Progress' | 'Resolved' | 'Closed'
          assigned_admin?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          customer_id?: string
          repair_request_id?: string | null
          subject?: string
          description?: string
          status?: 'Open' | 'In Progress' | 'Resolved' | 'Closed'
          assigned_admin?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      activity_logs: {
        Row: {
          id: string
          user_id: string | null
          activity: string
          ip_address: string | null
          device: string | null
          deleted_at: string | null
          deleted_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          activity: string
          ip_address?: string | null
          device?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          activity?: string
          ip_address?: string | null
          device?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          created_at?: string
        }
      }
      system_settings: {
        Row: {
          id: string
          setting_key: string
          setting_value: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          setting_key: string
          setting_value: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          setting_key?: string
          setting_value?: string
          created_at?: string
          updated_at?: string
        }
      }
      priority_services: {
        Row: {
          id: string
          priority_type: 'Normal' | 'Express' | 'Emergency'
          extra_charge: number
          estimated_response_time: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          priority_type: 'Normal' | 'Express' | 'Emergency'
          extra_charge?: number
          estimated_response_time: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          priority_type?: 'Normal' | 'Express' | 'Emergency'
          extra_charge?: number
          estimated_response_time?: string
          created_at?: string
          updated_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
  }
}
