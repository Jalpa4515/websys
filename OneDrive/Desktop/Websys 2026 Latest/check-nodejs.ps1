# Quick script to check if Node.js is installed and ready
Write-Host "Checking Node.js installation..." -ForegroundColor Cyan
Write-Host ""

$nodeVersion = node --version 2>$null
$npmVersion = npm --version 2>$null

if ($nodeVersion) {
    Write-Host "✓ Node.js is installed!" -ForegroundColor Green
    Write-Host "  Version: $nodeVersion" -ForegroundColor Green
    Write-Host "  npm Version: $npmVersion" -ForegroundColor Green
    Write-Host ""
    Write-Host "You can now run:" -ForegroundColor Cyan
    Write-Host "  npm install" -ForegroundColor Yellow
    Write-Host "  npm run dev" -ForegroundColor Yellow
} else {
    Write-Host "✗ Node.js is not found in PATH" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please try:" -ForegroundColor Yellow
    Write-Host "1. Close and reopen this terminal" -ForegroundColor Cyan
    Write-Host "2. If still not working, install manually from https://nodejs.org/" -ForegroundColor Cyan
}
