param([string] $Sdk)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not $Sdk) {
        $version = '1.0.4402.50'
        $cache = Join-Path $env:LOCALAPPDATA "BAI.Build\WebView2-$version"
        New-Item -ItemType Directory -Force -Path $cache | Out-Null
        $zip = Join-Path $cache 'sdk.zip'
        Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $zip -UseBasicParsing
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') { throw 'Unexpected WebView2 package.' }
        $Sdk = Join-Path $cache 'unpacked'
        Expand-Archive -LiteralPath $zip -DestinationPath $Sdk -Force
    }
    foreach ($name in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll') {
        Copy-Item -LiteralPath "$Sdk\lib\net462\$name" -Destination . -Force
    }
    Copy-Item -LiteralPath "$Sdk\runtimes\win-x64\native\WebView2Loader.dll" -Destination . -Force
    Copy-Item -LiteralPath "$Sdk\LICENSE.txt" -Destination WebView2-LICENSE.txt -Force
    Copy-Item -LiteralPath "$Sdk\NOTICE.txt" -Destination WebView2-NOTICE.txt -Force
    & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ /win32manifest:browser.manifest /win32icon:browser.ico '/out:BAI Browser.exe' /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll Browser.cs
    if ($LASTEXITCODE) {throw 'Compilation failed. Close BAI Browser before rebuilding.'}
} finally {
    Pop-Location
}
