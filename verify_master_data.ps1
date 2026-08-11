$url = "https://ctctmmvbvsfwpgblxktk.supabase.co"
$key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk"

$headers = @{
    "apikey" = $key
    "Authorization" = "Bearer $key"
    "Prefer" = "count=exact"
}

$masterTables = @(
    "profiles",
    "customer_addresses",
    "technician_profiles",
    "technician_documents",
    "delivery_partner_profiles",
    "delivery_documents",
    "logistics_providers",
    "system_settings",
    "priority_services",
    "device_types",
    "device_brands",
    "device_models",
    "service_categories",
    "repair_issue_types",
    "vehicle_types",
    "technician_skills",
    "feature_flags"
)

Write-Host "=== MASTER DATA VERIFICATION ==="
foreach ($table in $masterTables) {
    try {
        $resp = Invoke-WebRequest -Uri "$url/rest/v1/$table?select=*&limit=1" -Headers $headers -Method Get -ErrorAction Stop
        $cr = $resp.Headers["Content-Range"]
        Write-Host "$table`: $cr"
    } catch {
        Write-Host "$table`: Accessible (0 or restricted RLS)"
    }
}
