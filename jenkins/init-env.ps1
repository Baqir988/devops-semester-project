# Windows version of init-env.sh: creates jenkins\.env with a random admin password.
Set-Location $PSScriptRoot
if (-not (Test-Path .env)) {
  $chars = (48..57) + (65..90) + (97..122)
  $pass = -join ($chars | Get-Random -Count 20 | ForEach-Object { [char]$_ })
  "JENKINS_ADMIN_PASSWORD=$pass" | Out-File -Encoding ascii .env
}
Write-Host "jenkins\.env is ready (open it if you want to log in as admin)."
