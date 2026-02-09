# Setup Guide for Lovable Project

## Step 1: Install Node.js

You need to install Node.js first. Here are your options:

### Option A: Direct Download (Easiest)
1. Go to https://nodejs.org/
2. Download the **LTS version** (recommended)
3. Run the installer and follow the setup wizard
4. Make sure to check "Add to PATH" during installation
5. Restart your terminal/PowerShell after installation

### Option B: Using Chocolatey (if you have it)
```powershell
choco install nodejs-lts
```

### Option C: Using Winget (Windows 10/11)
```powershell
winget install OpenJS.NodeJS.LTS
```

## Step 2: Verify Installation

After installing Node.js, open a **new** PowerShell window and run:
```powershell
node --version
npm --version
```

You should see version numbers for both.

## Step 3: Install Project Dependencies

Navigate to your project directory and run:
```powershell
npm install
```

## Step 4: Set Up Environment Variables (if needed)

The project uses Supabase. You may need to create a `.env` file in the root directory with:
```
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_key
```

## Step 5: Run the Development Server

```powershell
npm run dev
```

The server will start on `http://localhost:8080` (as configured in vite.config.ts)

## Troubleshooting

- If `npm` is still not recognized after installation, restart your terminal/PowerShell
- Make sure you're in the project directory when running commands
- If you get permission errors, run PowerShell as Administrator
