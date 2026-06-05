#!/usr/bin/env pwsh
# Development script with environment variables.
# Override the host below to point the desktop app at a remote backend;
# defaults target a local server started via docker-compose.dev.yml.

if (-not $env:VITE_API_BASE_URL) { $env:VITE_API_BASE_URL = "http://127.0.0.1:8008" }
if (-not $env:VITE_WS_BASE_URL) { $env:VITE_WS_BASE_URL = "ws://127.0.0.1:8008/ws" }

Write-Host "Starting Tauri dev with:"
Write-Host "  API: $env:VITE_API_BASE_URL"
Write-Host "  WS:  $env:VITE_WS_BASE_URL"
Write-Host ""

pnpm tauri dev
