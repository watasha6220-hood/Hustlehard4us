# -----------------------------------------------------------------
# supabase_hardening.ps1 - Apply the reviewed Supabase hardening
# -----------------------------------------------------------------
# Credentials must be supplied through the process environment and
# must never be committed to this repository.
#
# Required environment variables:
#   SUPABASE_ACCESS_TOKEN  Supabase personal access token
#   SUPABASE_PROJECT_REF   Target Supabase project reference
# -----------------------------------------------------------------

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Env:SUPABASE_ACCESS_TOKEN)) {
  throw "SUPABASE_ACCESS_TOKEN is required. Set it in your local environment before running this script."
}

if ([string]::IsNullOrWhiteSpace($Env:SUPABASE_PROJECT_REF)) {
  throw "SUPABASE_PROJECT_REF is required. Set it in your local environment before running this script."
}

if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) {
  throw "The Supabase CLI is required. Install it and confirm that `supabase --version` works."
}

supabase link --project-ref $Env:SUPABASE_PROJECT_REF
if ($LASTEXITCODE -ne 0) {
  throw "Supabase project linking failed."
}

supabase db push
if ($LASTEXITCODE -ne 0) {
  throw "Supabase database push failed."
}

Write-Host "`nSupabase hardening migration applied. Verify the owner can sign in, public sign-ups are disabled, and the reviewed RLS policies are active."
