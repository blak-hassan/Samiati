$ErrorActionPreference = 'Continue'
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$outDir = 'C:\Users\pc\Documents\samiati-1.0\docs\reviews\screenshots'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Wait for dev server
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    try {
        $r = Invoke-WebRequest -Uri 'http://localhost:3000/dashboard' -UseBasicParsing -TimeoutSec 5
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
}
if (-not $ready) { throw 'Dev server did not become ready' }

$routes = @(
    @{ name = 'dashboard-chat';        path = '/dashboard' },
    @{ name = 'discover';              path = '/dashboard/discover' },
    @{ name = 'saved-conversations';   path = '/dashboard/saved-conversations' },
    @{ name = 'communities';           path = '/dashboard/communities' },
    @{ name = 'messages';              path = '/dashboard/messages' },
    @{ name = 'changa';                path = '/dashboard/changa' },
    @{ name = 'profile';               path = '/dashboard/profile' },
    @{ name = 'settings-account';      path = '/dashboard/settings/account' },
    @{ name = 'settings-appearance';  path = '/dashboard/settings/appearance' },
    @{ name = 'billing';               path = '/settings/billing' },
    @{ name = 'pricing';               path = '/pricing' },
    @{ name = 'sign-in';               path = '/sign-in' },
    @{ name = 'onboarding';            path = '/onboarding' },
    @{ name = 'waitlist';              path = '/waitlist' },
    @{ name = 'languages';             path = '/languages' }
)

$index = 0
foreach ($r in $routes) {
    $index++
    $file = Join-Path $outDir ("{0}-{1}.png" -f $r.name, 'desktop')
    $profile = Join-Path $env:TEMP ("samiati-review-edge-{0}" -f $index)
    $url = "http://localhost:3000" + $r.path
    & $edge --headless=new --disable-gpu --no-first-run --no-default-browser-check --hide-scrollbars --virtual-time-budget=6000 --window-size=1280,800 "--user-data-dir=$profile" "--screenshot=$file" $url 2>$null | Out-Null
    if (Test-Path $file) { Write-Output ("OK desktop {0}" -f $r.name) } else { Write-Output ("FAIL desktop {0}" -f $r.name) }
}

foreach ($name in @('dashboard-chat','discover','communities','sign-in')) {
    $r = $routes | Where-Object { $_.name -eq $name }
    $file = Join-Path $outDir ("{0}-{1}.png" -f $r.name, 'mobile')
    $profile = Join-Path $env:TEMP ("samiati-review-edge-m-{0}" -f $name)
    $url = "http://localhost:3000" + $r.path
    & $edge --headless=new --disable-gpu --no-first-run --no-default-browser-check --hide-scrollbars --virtual-time-budget=6000 --window-size=390,844 "--user-data-dir=$profile" "--screenshot=$file" $url 2>$null | Out-Null
    if (Test-Path $file) { Write-Output ("OK mobile {0}" -f $r.name) } else { Write-Output ("FAIL mobile {0}" -f $r.name) }
}
