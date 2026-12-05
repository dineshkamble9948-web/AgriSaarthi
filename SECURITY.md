# Security Policy & Incident Remediation

## Secret Rotation Notice

Any credentials, API keys, or connection strings previously committed or stored in `.env` files during early development **must be considered compromised and rotated immediately** before deploying to production:

1. **MongoDB (`MONGO_URI`)**: Rotate the database user password in MongoDB Atlas and restrict Network Access IP allowlists.
2. **JWT Signing Secret (`JWT_SECRET`)**: Generate a cryptographically random secret of at least 32 characters (e.g., `openssl rand -base64 48`). Changing `JWT_SECRET` invalidates all existing session tokens.
3. **OpenWeather (`OPENWEATHER_API_KEY`)**: Revoke the old API key in the OpenWeather dashboard and issue a new key.
4. **Pl@ntNet (`PLANTNET_API_KEY`)**: Regenerate the API key in the Pl@ntNet developer portal.
5. **Copernicus Data Space Ecosystem (`CDSE_CLIENT_ID`, `CDSE_CLIENT_SECRET`)**: Revoke existing OAuth client credentials and create fresh ones.

## Reporting a Vulnerability

Do not open public GitHub issues for security vulnerabilities. Please report security concerns directly to the project maintainers with reproduction steps and impact assessment.

## Security Controls Enforced

- `bcryptjs` (cost factor 12) password hashing with strict password complexity validation (`zod`).
- Mandatory `JWT_SECRET` (minimum 32 characters) enforced at server startup.
- Helmet HTTP security headers, Express-5-compatible NoSQL operator sanitization, and tiered rate limiting (300 req/15 min global, 10 req/15 min on authentication endpoints).
- Strict production CORS restricted to origins configured in `CLIENT_URL`.
- Magic-byte inspection (JPEG/PNG/WebP) and 5 MB upload ceiling on image analysis endpoints.
- Authenticated and paginated access (`/api/datasets/*`, max `limit=100`).
- Production fail-fast behavior if MongoDB is unavailable (in-memory fallback restricted to dev/test).
