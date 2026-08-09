# ============================================================
# Configure Cloudflare edge caching for AZMUSIC audio (PowerShell)
# Usage (in PowerShell):
#   $env:CLOUDFLARE_API_TOKEN="<your API token>"
#   .\deploy\cf-cache-audio.ps1
# Token permissions: Zone | Zone Read + Cache Rules Edit
# ============================================================
$ErrorActionPreference = "Stop"

if (-not $env:CLOUDFLARE_API_TOKEN) {
    Write-Error "Please set env var CLOUDFLARE_API_TOKEN first, e.g. `$env:CLOUDFLARE_API_TOKEN=`"xxxx`""
    exit 1
}

$ZoneName = "azayu.top"
$Api = "https://api.cloudflare.com/client/v4"
$Headers = @{
    Authorization = "Bearer $($env:CLOUDFLARE_API_TOKEN)"
    "Content-Type" = "application/json"
}

Write-Host "== 1/4 Find zone: $ZoneName =="
$zoneResp = Invoke-RestMethod -Uri "$Api/zones?name=$ZoneName" -Headers $Headers -Method Get
if (-not $zoneResp.success -or $zoneResp.result.Count -eq 0) {
    Write-Error "Zone not found or token lacks permission: $($zoneResp | ConvertTo-Json -Depth 5)"
    exit 1
}
$zoneId = $zoneResp.result[0].id
Write-Host "Zone ID: $zoneId"

Write-Host "== 2/4 Read existing http_cache_rules (append, do not overwrite) =="
$rulesetUri = "$Api/zones/$zoneId/rulesets/phases/http_request_cache_settings/entrypoint"
$existing = @()
try {
    $rulesetResp = Invoke-RestMethod -Uri $rulesetUri -Headers $Headers -Method Get
    if ($rulesetResp.success -and $rulesetResp.result.rules) {
        $existing = @($rulesetResp.result.rules | Where-Object { $_.description -ne "Cache AZMUSIC audio at edge" })
    }
} catch {
    Write-Host "(No existing rules yet)"
}
Write-Host "Existing rules: $($existing.Count), appending 1"

$newRule = @{
    action = "set_cache_settings"
    action_parameters = @{
        cache = $true
        edge_ttl = @{
            mode = "override_origin"
            default = 604800
        }
    }
    expression = '(http.host eq "azmusic.azayu.top" and starts_with(http.request.uri.path, "/api/azmusic/audio/") and http.request.method eq "GET")'
    description = "Cache AZMUSIC audio at edge"
    enabled = $true
}

$rules = @($existing) + @($newRule)
$body = @{ rules = $rules } | ConvertTo-Json -Depth 10

Write-Host "== 3/4 Upload merged rules =="
$putJson = $null
try {
    $putResp = Invoke-WebRequest -Uri $rulesetUri -Headers $Headers -Method Put -Body $body -ContentType "application/json"
    $putJson = $putResp.Content | ConvertFrom-Json
} catch {
    $resp = $_.Exception.Response
    if ($resp) {
        $reader = New-Object System.IO.StreamReader($resp.GetResponseStream())
        $errBody = $reader.ReadToEnd()
        Write-Error "Upload failed (HTTP $([int]$resp.StatusCode)): $errBody"
    } else {
        Write-Error "Upload failed: $($_.Exception.Message)"
    }
    exit 1
}
if (-not $putJson.success) {
    Write-Error "Upload failed: $($putJson | ConvertTo-Json -Depth 6)"
    exit 1
}
$putResp = $putJson
foreach ($r in $putResp.result.rules) {
    Write-Host "Rule: $($r.description) | enabled: $($r.enabled)"
}

Write-Host "== 4/4 Verify: request audio twice, check cf-cache-status =="
$id = $null
try {
    $dataResp = Invoke-RestMethod -Uri "http://localhost:3006/api/azmusic/data" -TimeoutSec 10
    $id = $dataResp.data.albums[0].tracks[0].fileId
} catch {
    Write-Host "(Could not get audio ID locally, skip verify)"
}
if ($id) {
    $url = "https://azmusic.azayu.top/api/azmusic/audio/$id"
    Write-Host "Request 1 (should be origin, DYNAMIC or MISS):"
    curl.exe -sk -o NUL -D - -H "Range: bytes=0-0" $url --max-time 60 | Select-String -Pattern "^HTTP/|cf-cache-status|^age:"
    Start-Sleep -Seconds 1
    Write-Host "Request 2 (should hit cache, HIT):"
    curl.exe -sk -o NUL -D - -H "Range: bytes=0-0" $url --max-time 60 | Select-String -Pattern "^HTTP/|cf-cache-status|^age:"
}
Write-Host "Done."
