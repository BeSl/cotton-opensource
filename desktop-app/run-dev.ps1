#!/usr/bin/env pwsh
# Development script with environment variables

$env:VITE_API_BASE_URL="http://45.131.214.96:8008"
$env:VITE_WS_BASE_URL="ws://45.131.214.96:8008/ws"

Write-Host "Starting Tauri dev with:"
Write-Host "  API: $env:VITE_API_BASE_URL"
Write-Host "  WS:  $env:VITE_WS_BASE_URL"
Write-Host ""

pnpm tauri dev
