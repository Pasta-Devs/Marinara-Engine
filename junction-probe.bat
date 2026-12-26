@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
set "PNPM_RUNNER=%~1"
for /f "usebackq delims=" %%i in (`node -p "JSON.parse(require('fs').readFileSync('package.json','utf8')).packageManager?.replace(/^^pnpm@/, '') || ''"`) do set "PNPM_DESCRIPTOR=%%i"
for /f "tokens=1 delims=+" %%i in ("!PNPM_DESCRIPTOR!") do set "PNPM_VERSION=%%i"
echo [probe] ===== %PNPM_RUNNER% %~2 from %CD% =====
call :run_pnpm --version
call :run_pnpm clean:stale-client
call :run_pnpm --filter @marinara-engine/shared run clean
call :run_pnpm --filter @marinara-engine/server run clean
call :run_pnpm --filter @marinara-engine/client run clean
node junction-probe.mjs report "after the clean commands"
if /I "%~2"=="root" (
    call :run_pnpm build
    echo [probe] pnpm build ended with !errorlevel!
    node junction-probe.mjs report "after pnpm build"
    exit /b 0
)
call :run_pnpm --filter @marinara-engine/shared build
echo [probe] shared build ended with !errorlevel!
node junction-probe.mjs report "after the shared build"
if /I "%~2"=="shared" exit /b 0
call :run_pnpm --filter @marinara-engine/server --filter @marinara-engine/client --parallel run build
echo [probe] server and client build ended with !errorlevel!
node junction-probe.mjs report "after the server and client build"
exit /b 0

:run_pnpm
if /I "%PNPM_RUNNER%"=="corepack" (
    call corepack pnpm@%PNPM_DESCRIPTOR% --config.trustPolicy=off --config.confirmModulesPurge=false %*
) else (
    if /I "%PNPM_RUNNER%"=="npx" (
        call npx --yes pnpm@%PNPM_VERSION% --config.trustPolicy=off --config.confirmModulesPurge=false %*
    ) else (
        call pnpm --config.trustPolicy=off --config.confirmModulesPurge=false %*
    )
)
exit /b %errorlevel%
