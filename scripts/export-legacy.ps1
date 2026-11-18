param(
  [Parameter(Mandatory)][string]$Database,
  [Parameter(Mandatory)][string]$Output
)

$ErrorActionPreference = 'Stop'
if ([Environment]::Is64BitProcess) {
  throw 'Run this script with 32-bit Windows PowerShell from SysWOW64.'
}
$source = (Resolve-Path -LiteralPath $Database).Path
$destination = [IO.Path]::GetFullPath($Output)
if (Test-Path -LiteralPath $destination) { throw 'The output file already exists.' }
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path + [IO.Path]::DirectorySeparatorChar
if ($destination.StartsWith($workspace, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Choose an output path outside the repository.'
}
$temp = Join-Path ([IO.Path]::GetTempPath()) ('stars-' + [Guid]::NewGuid() + '.mdb')
$tables = 'TblKandidati','TblKandidati_Proben','TblRabotnici','TblAvtomobili','TblSkolaDnevnik','TblSkolaDnevnik_Lis'
try {
  Copy-Item -LiteralPath $source -Destination $temp
  $engine = New-Object -ComObject DAO.DBEngine.36
  $db = $engine.OpenDatabase($temp, $true, $true)
  $stream = [IO.File]::Open($destination, [IO.FileMode]::CreateNew)
  try {
    $writer = [IO.StreamWriter]::new($stream, [Text.UTF8Encoding]::new($false))
    $writer.WriteLine((@{ format = 1; source_sha256 = (Get-FileHash -LiteralPath $temp).Hash } | ConvertTo-Json -Compress))
    foreach ($table in $tables) {
      $rows = $db.OpenRecordset("SELECT * FROM [$table]")
      try {
        $count = 0
        while (!$rows.EOF) {
          $record = [ordered]@{}
          foreach ($field in $rows.Fields) {
            $value = $field.Value
            if ($value -is [datetime]) { $value = $value.ToString('yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture) }
            $record[$field.Name] = $value
          }
          $writer.WriteLine((@{ table = $table; row = $record } | ConvertTo-Json -Compress -Depth 4))
          $count++
          $rows.MoveNext()
        }
        Write-Output "$table $count"
      } finally { $rows.Close() }
    }
  } finally {
    if ($writer) { $writer.Dispose() }
    $stream.Dispose()
  }
} finally {
  if ($db) { $db.Close() }
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
}
