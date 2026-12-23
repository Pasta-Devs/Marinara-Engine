# Checks a Windows installer that SignPath signed, before the run uses it (.github/workflows/sign-windows-installer.yml).
# The signed installer passes only if all of these hold:
# - It carries an Authenticode signature whose digest is SHA-256, with a timestamp.
# - Its signer is the one the policy gives. release: a certificate whose subject's name is SignPath Foundation, and the
#   status Valid. test: SignPath's test certificate, whose root Windows does not trust, so exactly the status that an
#   untrusted root gives (UnknownError for CERT_E_UNTRUSTEDROOT) and no other. The signer's subject is printed.
# - Its version resource reads the product name Marinara Engine and the product version -Version.
# - Apart from the signature it is the installer that was built: the built file, byte for byte, with the PE checksum
#   and the certificate table's directory entry filled in, followed by at most 7 zero bytes of padding and the
#   certificate table, which ends the file.
#
# Usage: pwsh check-signed-installer.ps1 -Signed <folder> -Unsigned <folder> -Policy test|release -Version <version>
# Each folder holds one .exe (in any subfolder), under the same name. Needs Windows: Get-AuthenticodeSignature and the
# version resource are read with Windows' own calls.
param(
  [Parameter(Mandatory)][string]$Signed,
  [Parameter(Mandatory)][string]$Unsigned,
  [Parameter(Mandatory)][ValidateSet('test', 'release')][string]$Policy,
  [Parameter(Mandatory)][string]$Version
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Security.Cryptography.Pkcs

function Get-Installer([string]$folder) {
  $found = @(Get-ChildItem -LiteralPath $folder -Recurse -File -Filter '*.exe')
  if ($found.Count -ne 1) { throw "Expected one .exe in $folder, found $($found.Count): $($found.Name -join ', ')" }
  $found[0]
}

# Where the PE header keeps the checksum and the certificate table's directory entry, and what that entry says.
function Get-PeLayout([byte[]]$bytes) {
  $pe = [BitConverter]::ToInt32($bytes, 0x3C)
  if ([BitConverter]::ToUInt32($bytes, $pe) -ne 0x4550) { throw 'Not a PE file' }
  $optional = $pe + 24
  # The data directories start 96 bytes into a PE32 optional header and 112 into a PE32+ one; the certificate table
  # is the fifth.
  $entry = $optional + $(if ([BitConverter]::ToUInt16($bytes, $optional) -eq 0x20B) { 112 } else { 96 }) + 4 * 8
  [pscustomobject]@{
    Checksum = $optional + 64
    Entry = $entry
    Offset = [BitConverter]::ToUInt32($bytes, $entry)
    Size = [BitConverter]::ToUInt32($bytes, $entry + 4)
  }
}

$failures = [System.Collections.Generic.List[string]]::new()
$signedFile = Get-Installer $Signed
$builtFile = Get-Installer $Unsigned
if ($signedFile.Name -cne $builtFile.Name) {
  $failures.Add("The signed installer is named $($signedFile.Name), the built one $($builtFile.Name).")
}
Write-Host "Checking $($signedFile.Name) ($($signedFile.Length) bytes, built $($builtFile.Length)) for $Policy signing."

$signature = Get-AuthenticodeSignature -LiteralPath $signedFile.FullName
$signer = $signature.SignerCertificate
Write-Host "Signature status: $($signature.Status): $($signature.StatusMessage)"
Write-Host "Signer: $(if ($signer) { "$($signer.Subject), issued by $($signer.Issuer), thumbprint $($signer.Thumbprint)" } else { 'none' })"
Write-Host "Timestamp: $(if ($signature.TimeStamperCertificate) { $signature.TimeStamperCertificate.Subject } else { 'none' })"
if ($signature.SignatureType -ne 'Authenticode') { $failures.Add("It carries no Authenticode signature ($($signature.Status)).") }
if (-not $signature.TimeStamperCertificate) { $failures.Add('The signature has no timestamp.') }
if ($Policy -eq 'release') {
  if ($signature.Status -ne 'Valid') { $failures.Add("Release signing must give the status Valid, not $($signature.Status).") }
  if (-not $signer -or $signer.GetNameInfo('SimpleName', $false) -cne 'SignPath Foundation') {
    $failures.Add('Release signing must use a certificate issued to SignPath Foundation.')
  }
} elseif ($signature.Status -ne 'UnknownError' -or
  $signature.StatusMessage -notlike '*terminated in a root certificate which is not trusted*') {
  $failures.Add("Test signing must give the status of an untrusted root, not $($signature.Status): $($signature.StatusMessage)")
}

$info = $signedFile.VersionInfo
Write-Host (("Version resource: product name '{0}', product version '{1}', file version '{2}', company '{3}', " +
    "description '{4}', copyright '{5}'") -f $info.ProductName, $info.ProductVersion, $info.FileVersion,
  $info.CompanyName, $info.FileDescription, $info.LegalCopyright)
if ($info.ProductName -cne 'Marinara Engine') { $failures.Add("The product name is '$($info.ProductName)'.") }
if ($info.ProductVersion -cne $Version) { $failures.Add("The product version is '$($info.ProductVersion)', not '$Version'.") }

$bytes = [System.IO.File]::ReadAllBytes($signedFile.FullName)
$built = [System.IO.File]::ReadAllBytes($builtFile.FullName)
$layout = Get-PeLayout $bytes
$builtLayout = Get-PeLayout $built
if ($builtLayout.Size -ne 0) { $failures.Add('The built installer was signed already.') }
if ($layout.Size -eq 0) {
  $failures.Add('Its header lists no certificate table.')
} else {
  $length = $built.Length
  $padding = [long]$layout.Offset - $length
  $fits = $layout.Entry -eq $builtLayout.Entry -and $padding -ge 0 -and $padding -le 7 -and
    [long]$layout.Offset + $layout.Size -eq $bytes.Length
  for ($i = 0; $fits -and $i -lt $padding; $i++) { $fits = $bytes[$length + $i] -eq 0 }
  if (-not $fits) {
    $failures.Add("The certificate table ($($layout.Size) bytes at $($layout.Offset)) does not follow the built file's $length bytes and end the file.")
  } else {
    # The signature: a WIN_CERTIFICATE, whose 8-byte header gives its length, holding a PKCS #7 SignedData.
    $certificateLength = [BitConverter]::ToUInt32($bytes, $layout.Offset)
    $cms = [System.Security.Cryptography.Pkcs.SignedCms]::new()
    $cms.Decode($bytes[($layout.Offset + 8)..($layout.Offset + $certificateLength - 1)])
    $digests = @($cms.SignerInfos | ForEach-Object { $_.DigestAlgorithm })
    $names = ($digests | ForEach-Object { "$($_.FriendlyName) ($($_.Value))" }) -join ', '
    Write-Host "Signature digest: $names"
    # 2.16.840.1.101.3.4.2.1 is SHA-256.
    if ($digests.Count -ne 1 -or $digests[0].Value -ne '2.16.840.1.101.3.4.2.1') {
      $failures.Add("The signature's digest is $names, not SHA-256 alone.")
    }
    # Put back the built file's checksum and directory entry, then the first $length bytes must be the built file.
    [Array]::Copy($built, $layout.Checksum, $bytes, $layout.Checksum, 4)
    [Array]::Copy($built, $layout.Entry, $bytes, $layout.Entry, 8)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $signedHash = [Convert]::ToHexString($sha.ComputeHash($bytes, 0, $length))
    $builtHash = [Convert]::ToHexString($sha.ComputeHash($built))
    Write-Host "SHA-256 without the signature: $signedHash; built: $builtHash"
    if ($signedHash -ne $builtHash) { $failures.Add('Apart from the signature, it is not the installer that was built.') }
  }
}

if ($failures.Count -gt 0) {
  foreach ($failure in $failures) { Write-Host "::error::$($signedFile.Name): $failure" }
  exit 1
}
Write-Host "$($signedFile.Name) passed: $Policy signature, version resource, and the built file under the signature."
