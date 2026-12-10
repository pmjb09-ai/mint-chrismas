$ErrorActionPreference = 'Stop'
$folder = Join-Path $PSScriptRoot 'assets/ornarments'
if (-not (Test-Path -LiteralPath $folder -PathType Container)) { throw "PNG folder missing: $folder" }

$items = @(Get-ChildItem -LiteralPath $folder -File -Filter '*.png' | Sort-Object Name | ForEach-Object {
  $mintHasher = [Security.Cryptography.SHA256]::Create()
  try {
    $bytes = $mintHasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($_.Name))
    $id = [BitConverter]::ToString($bytes).Replace('-', '').Substring(0, 12).ToLowerInvariant()
  } finally {
    $mintHasher.Dispose()
  }
  [ordered]@{
    id = "static-$id"
    name = $_.BaseName
    image = './assets/ornarments/' + [uri]::EscapeDataString($_.Name)
  }
})
if (@($items.id | Sort-Object -Unique).Count -ne $items.Count) { throw 'Duplicate ornament ID' }
$json = ConvertTo-Json -InputObject $items -Depth 3
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'ornament-catalog.json'), $json, [Text.UTF8Encoding]::new($false))
Write-Output ("Ornaments: " + $items.Count)
