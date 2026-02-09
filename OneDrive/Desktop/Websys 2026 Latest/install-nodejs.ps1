# PowerShell script to download and install Node.js LTS
# Run this script as Administrator for best results

Write-Host "Installing Node.js LTS..." -ForegroundColor Cyan

# Check if running as Administrator
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "Note: Not running as Administrator. Installation may require elevation." -ForegroundColor Yellow
}

# Try using winget first (Windows 10/11)
Write-Host "Attempting to install via winget..." -ForegroundColor Cyan
try {
    $wingetCheck = winget --version 2>$null
    if ($wingetCheck) {
        Write-Host "Found winget. Installing Node.js LTS..." -ForegroundColor Green
        winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
        Write-Host "Installation completed via winget!" -ForegroundColor Green
        Write-Host ""
        Write-Host "IMPORTANT: Please close and reopen your terminal for changes to take effect." -ForegroundColor Yellow
        Write-Host "Then run: node --version" -ForegroundColor Yellow
        exit 0
    }
} catch {
    Write-Host "winget not available or failed." -ForegroundColor Yellow
}

# Alternative: Download and install manually
Write-Host ""
Write-Host "winget method not available. Please install Node.js manually:" -ForegroundColor Yellow
Write-Host "1. Go to: https://nodejs.org/" -ForegroundColor Cyan
Write-Host "2. Download the LTS version (Windows Installer .msi)" -ForegroundColor Cyan
Write-Host "3. Run the installer" -ForegroundColor Cyan
Write-Host "4. Make sure 'Add to PATH' is checked during installation" -ForegroundColor Cyan
Write-Host "5. Restart your terminal" -ForegroundColor Cyan
Write-Host ""
Write-Host "Or use Chocolatey (if installed): choco install nodejs-lts" -ForegroundColor Cyan

# Try to open the download page
Write-Host ""
$response = Read-Host "Would you like to open the Node.js download page? (Y/N)"
if ($response -eq 'Y' -or $response -eq 'y') {
    Start-Process "https://nodejs.org/"
}
