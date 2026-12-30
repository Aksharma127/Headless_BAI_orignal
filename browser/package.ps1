param([string] $Sdk, [string] $Compiler)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    & .\build.ps1 -Sdk $Sdk
    $version = [Reflection.AssemblyName]::GetAssemblyName((Resolve-Path '.\BAI Browser.exe').Path).Version.ToString(3)
    if (-not $Compiler) {
        # Keep the pinned portable Inno Setup compiler out of the source tree.
        $work = Join-Path $env:TEMP ('bai-pack-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $work | Out-Null
        $download = Join-Path $work 'compiler.exe'
        Invoke-WebRequest 'https://github.com/jrsoftware/issrc/releases/download/is-7_1_1/innosetup-7.1.1-x64.exe' -OutFile $download -UseBasicParsing
        if ((Get-FileHash -LiteralPath $download).Hash -ne '8a5a6711c3766a6e5fb74f280ba0e3551e719ce94538d901fdbd1f8f9920b3f0' -or
            (Get-AuthenticodeSignature -FilePath $download).Status -ne 'Valid') {throw 'Compiler verification failed.'}
        $folder = Join-Path $work 'Inno'
        $install = Start-Process -FilePath $download -WindowStyle Hidden -Wait -PassThru -ArgumentList '/PORTABLE=1','/VERYSILENT','/NOICONS','/CURRENTUSER','/SP-','/NORESTART',('/DIR="' + $folder + '"')
        if ($install.ExitCode -ne 0) {throw 'Could not prepare the Inno Setup compiler.'}
        $Compiler = Join-Path $folder 'ISCC.exe'
    }

    # Build both downloads from exactly the same curated file list.
    $dist = Join-Path $PSScriptRoot 'dist'
    $stage = Join-Path $dist 'portable\BAI Browser'
    if (Test-Path -LiteralPath $stage) {
        $prior = Join-Path $dist ('previous-' + [guid]::NewGuid().ToString('N'))
        if ((Resolve-Path -LiteralPath $stage).Path -ne "$PSScriptRoot\dist\portable\BAI Browser") {throw 'Unexpected package path'}
        Move-Item -LiteralPath $stage -Destination $prior
    }
    $ui = Join-Path $stage 'ui'
    New-Item -ItemType Directory -Path $ui -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\LICENSE') -Destination $stage
    foreach ($file in 'BAI Browser.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll',
                       'WebView2Loader.dll','WebView2-LICENSE.txt','WebView2-NOTICE.txt','Simple-Icons-LICENSE.md','README.md','DESIGN.md') {
        Copy-Item -LiteralPath $file -Destination $stage
    }
    foreach ($file in 'browser.html','browser.css','browser.js','model.js','site.js','dm-sans-latin-wght-normal.woff2',
                       'DM-Sans-OFL.txt','summit.webp','mark.svg','gmail.svg','github.svg','maps.svg','youtube.svg') {
        Copy-Item -LiteralPath (Join-Path 'ui' $file) -Destination $ui
    }
    $prefix = "BAI-Browser-$version-Windows-x64"
    $zip = Join-Path $dist "$prefix-Portable.zip"
    $setup = Join-Path $dist "$prefix-Setup.exe"
    Compress-Archive -LiteralPath $stage -DestinationPath $zip -CompressionLevel Optimal -Force
    & $Compiler '/Q' "/DAppVersion=$version" 'setup.iss'
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $setup)) {throw 'Installer compilation failed.'}
    $checksums = foreach ($item in $setup,$zip) {
        $hash = (Get-FileHash -LiteralPath $item -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $([IO.Path]::GetFileName($item))"
    }
    $checksums | Set-Content -LiteralPath (Join-Path $dist 'SHA256SUMS.txt') -Encoding ascii
    $checksums
} finally {
    Pop-Location
}
