# Script to install dependencies and run the Lovable project
# Run this after Node.js is installed and you've restarted your terminal

Write-Host "Checking Node.js installation..." -ForegroundColor Cyan
$nodeVersion = node --version 2>$null
$npmVersion = npm --version 2>$null

if (-not $nodeVersion) {
    Write-Host "ERROR: Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please install Node.js from https://nodejs.org/ and restart your terminal." -ForegroundColor Yellow
    exit 1
}

Write-Host "✓ Node.js version: $nodeVersion" -ForegroundColor Green
Write-Host "✓ npm version: $npmVersion" -ForegroundColor Green
Write-Host ""

Write-Host "Installing project dependencies..." -ForegroundColor Cyan
npm install

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Failed to install dependencies." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✓ Dependencies installed successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "Starting development server..." -ForegroundColor Cyan
Write-Host "The app will be available at http://localhost:8080" -ForegroundColor Yellow
Write-Host ""

npm run dev
