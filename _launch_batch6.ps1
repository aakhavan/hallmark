# Batch 6 launcher (written by Claude, 25 Nov 2026). Run from the governor folder on main (batch 5 merged, a9f3227 or later).
# Creates branch batch6 from main, commits the batch-6 spec there, locks it and starts `factory supervise`
# (which runs `factory run --until-gate` and then waits for request files, so stops can be resumed remotely).
# Implementer: cursor-grok. Reviewer: claude-me-opus (your own Claude login; the Turing profiles expired 23 Nov).
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "[batch6] FAILED at: $what" -ForegroundColor Red; exit 1 } }
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { Write-Host "[batch6] expected to start on main, found $branch" -ForegroundColor Red; exit 1 }
git merge-base --is-ancestor a9f3227 main; Check 'batch 5 (a9f3227) is not on main'
git restore --source=HEAD --worktree -- STATUS.md 2>$null

# Pre-flight: the plan names profiles that must exist and be available in %USERPROFILE%\.factory\agents.yaml.
factory plan validate plan-batch6.yaml; Check 'factory plan validate (does agents.yaml have claude-me-opus and cursor-grok?)'
factory profiles

git switch -c batch6; Check 'git switch -c batch6'
if (-not (Select-String -Path AGENTS.md -Pattern 'Capstone batch 6' -Quiet)) { Get-Content plan\batch6\AGENTS-batch6.md | Add-Content AGENTS.md }
git add plan-batch6.yaml plan/prompts/X1.md plan/prompts/X2.md plan/prompts/X3.md plan/accept/accept_x1.py plan/accept/accept_x2.py plan/accept/accept_x3.py plan/batch6 docs/capstone/batch6.md AGENTS.md _launch_batch6.ps1
git commit -m "Batch 6 spec: console polish round 2 (six W5 gate items), written by Claude"; Check 'git commit spec'
$left = git status --porcelain --untracked-files=all
if ($left) { Write-Host '[batch6] the tree is not clean after the spec commit (the factory will refuse):' -ForegroundColor Red; $left; exit 1 }
factory lock --plan plan-batch6.yaml
if ($LASTEXITCODE -ne 0) { factory relock --plan plan-batch6.yaml --note 'batch 6 spec (console polish round 2), written by Claude' }
factory supervise --plan plan-batch6.yaml --start --implementer cursor-grok --reviewer "claude-me-opus,claude-me-sonnet" --max-cycles 12 @args
Write-Host '[batch6] supervisor ended'
