param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'local.clashlocale.edge'
$key = "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$name"
$manifest = Join-Path $PSScriptRoot 'bridge\host.json'
$exe = Join-Path $PSScriptRoot 'bridge\Bridge.exe'
if (Test-Path -LiteralPath $key) {
    $previous = (Get-Item -LiteralPath $key).GetValue('')
    if ($previous -ne $manifest) { throw 'Another installation is registered. Uninstall it first.' }
}
if ($Remove) {
    if (Test-Path -LiteralPath $key) {Remove-Item -LiteralPath $key}
    Write-Output 'Native host unregistered. Remove the extension from edge://extensions as well.'
    exit 0
}
$compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /codepage:65001 /r:System.Web.Extensions.dll "/out:$exe" (Join-Path $PSScriptRoot 'bridge\Bridge.cs')
if ($LASTEXITCODE -ne 0) {throw 'Build failed. Close the extension and retry.'}
$spec = @{
    name=$name; description='Clash Locale for Edge'; path=$exe; type='stdio'
    allowed_origins=@('chrome-extension://ogoponlicjdmjlbnplfdcbccibajennn/')
}
[IO.File]::WriteAllText($manifest,($spec|ConvertTo-Json),(New-Object System.Text.UTF8Encoding($false)))
New-Item -Path $key -Force | Out-Null
Set-Item -LiteralPath $key -Value $manifest
Write-Output 'Registered for the current user. Current node region:'
& $exe --check
Write-Output "Edge > edge://extensions > Developer mode > Load unpacked > $PSScriptRoot\extension"
