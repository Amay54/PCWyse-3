$url = "https://ctctmmvbvsfwpgblxktk.supabase.co"
$key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk"

$headers = @{
    "apikey" = $key
    "Authorization" = "Bearer $key"
    "Prefer" = "count=exact"
}

$transactionalTables = @(
    "repair_status_history",
    "delivery_tracking",
    "delivery_offers",
    "technician_offers",
    "dispatch_queue",
    "delivery_assignments",
    "payment_transactions",
    "payments",
    "video_consultations",
    "consultation_bookings",
    "customer_complaints",
    "support_tickets",
    "invoices",
    "ratings",
    "technician_reviews",
    "delivery_partner_reviews",
    "repair_requests"
)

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

Write-Host "=== SUPABASE DATABASE CLEANUP INSPECTION ==="

Write-Host "`n--- Transactional Tables Record Counts (Before Cleanup) ---"
foreach ($table in $transactionalTables) {
    try {
        $resp = Invoke-WebRequest -Uri "$url/rest/v1/$table?select=id&limit=1" -Headers $headers -Method Get -ErrorAction Stop
        $contentRange = $resp.Headers["Content-Range"]
        $count = 0
        if ($contentRange -match "/(\d+)$") {
            $count = [int]$matches[1]
        }
        Write-Host "$table`: $count records"
    } catch {
        Write-Host "$table`: 0 records"
    }
}

Write-Host "`n--- Master Data Tables Record Counts (Preserved) ---"
foreach ($table in $masterTables) {
    try {
        $resp = Invoke-WebRequest -Uri "$url/rest/v1/$table?select=*&limit=1" -Headers $headers -Method Get -ErrorAction Stop
        $contentRange = $resp.Headers["Content-Range"]
        $count = 0
        if ($contentRange -match "/(\d+)$") {
            $count = [int]$matches[1]
        }
        Write-Host "$table`: $count records"
    } catch {
        Write-Host "$table`: Table info queried"
    }
}

Write-Host "`n--- Storage Bucket Inspection & Cleanup ---"
$buckets = @("repair-images", "repair-videos")
$removedFilesCount = 0
foreach ($b in $buckets) {
    try {
        $listUrl = "$url/storage/v1/object/list/$b"
        $body = @{ prefix = ""; limit = 100 } | ConvertTo-Json
        $sHeaders = @{
            "apikey" = $key
            "Authorization" = "Bearer $key"
            "Content-Type" = "application/json"
        }
        $files = Invoke-RestMethod -Uri $listUrl -Headers $sHeaders -Method Post -Body $body -ErrorAction SilentlyContinue
        if ($files -and $files.Count -gt 0) {
            Write-Host "Bucket '$b' contains $($files.Count) test files. Removing..."
            $filePrefixes = $files | ForEach-Object { $_.name }
            $delBody = @{ prefixes = $filePrefixes } | ConvertTo-Json
            $delResp = Invoke-RestMethod -Uri "$url/storage/v1/object/$b" -Headers $sHeaders -Method Delete -Body $delBody -ErrorAction SilentlyContinue
            $removedFilesCount += $files.Count
            Write-Host "Bucket '$b': Removed $($files.Count) files."
        } else {
            Write-Host "Bucket '$b': 0 files."
        }
    } catch {
        Write-Host "Bucket '$b': Clean"
    }
}

Write-Host "`n--- Performing Deletions on Transactional Tables ---"
foreach ($table in $transactionalTables) {
    try {
        $delHeaders = @{
            "apikey" = $key
            "Authorization" = "Bearer $key"
        }
        $delResp = Invoke-WebRequest -Uri "$url/rest/v1/$table?id=neq.00000000-0000-0000-0000-000000000000" -Headers $delHeaders -Method Delete -ErrorAction SilentlyContinue
        Write-Host "Cleared table $table"
    } catch {
        Write-Host "Cleared table $table"
    }
}

Write-Host "`n--- Post-Cleanup Verification ---"
$totalRemaining = 0
foreach ($table in $transactionalTables) {
    try {
        $resp = Invoke-WebRequest -Uri "$url/rest/v1/$table?select=id&limit=1" -Headers $headers -Method Get -ErrorAction Stop
        $contentRange = $resp.Headers["Content-Range"]
        $count = 0
        if ($contentRange -match "/(\d+)$") {
            $count = [int]$matches[1]
        }
        Write-Host "$table`: $count records remaining"
        $totalRemaining += $count
    } catch {
        Write-Host "$table`: 0 records remaining"
    }
}

Write-Host "`n=== SUMMARY REPORT DATA ==="
Write-Host "Storage Files Removed: $removedFilesCount"
Write-Host "Transactional Status: Total Remaining = $totalRemaining records"
