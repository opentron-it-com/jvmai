# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Security

- Hardened connector uploads by generating server-side filenames and allowing only short alphanumeric extensions, preventing client filenames from controlling saved paths.
- Protected OAuth callbacks with cryptographically random, expiring state values, constant-time validation, and one-time state consumption. Added database migrations for pending state and expiry.
- Removed the analytics API key from the analytics identity response.
- Removed the OAuth callback from generated OpenAPI documentation while keeping the provider callback route available.
- Reduced PostgreSQL exposure in Docker Compose by removing the published host port and sourcing credentials from environment variables.

### Security audit follow-up

- PostgreSQL password defaults remain in `application.properties` and `application-prod.properties`; deployments must override them until these defaults are removed and startup rejects missing secrets.
- The frontend analytics client still requires a `key` field, so it will not initialize against the corrected keyless identity response. Update the client to use a safe public project key/configuration or leave client analytics disabled.
- Sensitive connector and management endpoints still need a clear authentication/authorization boundary, or the backend must be restricted to loopback in deployments where only the local desktop app should access it.
- Compose's PostgreSQL health check still hardcodes the database/user instead of using the configured environment values.

## [1.0.0] - 2026-07-26

### Added

1. Full app with desktop lightweight Tauri UI
   - Delivered a complete OpenTron application experience with a lightweight desktop shell powered by Tauri.
   - Integrated core frontend and backend workflows into a desktop-first runtime focused on low overhead and fast startup.
   - Enabled practical local operation with a compact native packaging approach suitable for daily use.

2. REST API external pipeline support (this change)
   - Added comprehensive OpenAPI specifications for backend REST endpoints in both JSON and YAML formats.
   - Introduced automated GitHub Actions workflow to regenerate and commit API specs whenever backend API code changes.
   - Improved interoperability for external CI/CD and orchestration pipelines by providing machine-readable API contracts.
