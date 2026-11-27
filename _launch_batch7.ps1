# Batch 7 launcher (written by Claude, 27 Nov 2026). Run from the governor folder on main (batch 6 merged, d4866ff or later).
# Creates branch batch7 from main, commits the batch-7 spec there, locks it and starts `factory supervise`
# (which runs `factory run --until-gate` and then waits for request files, so stops can be resumed remotely).
# Implementer: cursor-grok. Reviewer: claude-me-opus. Only H5 has a human gate.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "[batch7] FAILED at: $what" -ForegroundColor Red; exit 1 } }
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { Write-Host "[batch7] expected to start on main, found $branch" -ForegroundColor Red; exit 1 }
git merge-base --is-ancestor dcf9b43 main; Check 'batch 6 (X3, dcf9b43) is not on main'
$dirty = git status --porcelain --untracked-files=no
if ($dirty) { Write-Host '[batch7] tracked files are modified; commit or restore them first:' -ForegroundColor Red; $dirty; exit 1 }

# Pre-flight: the plan names profiles that must exist and be available in %USERPROFILE%\.factory\agents.yaml.
factory plan validate plan-batch7.yaml; Check 'factory plan validate (does agents.yaml have claude-me-opus and cursor-grok?)'
factory profiles

git switch -c batch7; Check 'git switch -c batch7'
if (-not (Select-String -Path AGENTS.md -Pattern 'Capstone batch 7' -Quiet)) { Get-Content plan\batch7\AGENTS-batch7.md | Add-Content AGENTS.md }
git add plan-batch7.yaml plan/prompts/H1.md plan/prompts/H2.md plan/prompts/H3.md plan/prompts/H4.md plan/prompts/H5.md plan/accept/_rename.py plan/accept/accept_h1.py plan/accept/accept_h2.py plan/accept/accept_h3.py plan/accept/accept_h4.py plan/accept/accept_h5.py plan/batch7 docs/capstone/batch7.md AGENTS.md _launch_batch7.ps1
git commit -m "Batch 7 spec: rename governor to Hallmark (H1-H5), written by Claude"; Check 'git commit spec'
$left = git status --porcelain --untracked-files=all
if ($left) { Write-Host '[batch7] the tree is not clean after the spec commit (the factory will refuse):' -ForegroundColor Red; $left; exit 1 }
factory lock --plan plan-batch7.yaml
if ($LASTEXITCODE -ne 0) { factory relock --plan plan-batch7.yaml --note 'batch 7 spec (rename governor to Hallmark), written by Claude' }
factory supervise --plan plan-batch7.yaml --start --implementer cursor-grok --reviewer claude-me-opus --max-cycles 12 @args
Write-Host '[batch7] supervisor ended'
