# Secrets Management

This directory contains all sensitive configuration files for the Boilerplate SaaS application.

## Security Requirements

⚠️ **IMPORTANT**: Never commit actual secret files to version control. These files should be:
- Added to `.gitignore`
- Managed through secure secret management systems in production
- Generated using secure random generation methods

## Required Secret Files

### Database Password
- **File**: `postgres_password.txt`
- **Description**: PostgreSQL database password
- **Requirements**: Minimum 32 characters, mix of uppercase, lowercase, numbers, and symbols
- **Generation**: `openssl rand -base64 32`

### Better Auth Secret
- **File**: `better_auth_secret.txt`
- **Description**: Secret key for Better Auth authentication
- **Requirements**: Minimum 64 characters, cryptographically secure random string
- **Generation**: `openssl rand -hex 64`

### Grafana Admin Password
- **File**: `grafana_admin_password.txt`
- **Description**: Grafana dashboard admin password
- **Requirements**: Minimum 12 characters, strong password policy
- **Generation**: Use a password manager or `openssl rand -base64 16`

### Google AI API Key
- **File**: `google_ai_api_key.txt`
- **Description**: Google Generative AI API key for AI features
- **Requirements**: Valid Google AI API key from Google Cloud Console
- **Generation**: Obtain from Google Cloud Console

### Polar Access Token
- **File**: `polar_access_token.txt`
- **Description**: Polar.sh payment processing access token
- **Requirements**: Valid Polar.sh API token
- **Generation**: Obtain from Polar.sh dashboard

### Backup Encryption Key (Production Only)
- **File**: `backup_encryption_key.txt`
- **Description**: Encryption key for database backups
- **Requirements**: 256-bit encryption key
- **Generation**: `openssl rand -hex 32`

### Grafana Secret Key (Production Only)
- **File**: `grafana_secret_key.txt`
- **Description**: Grafana security secret key
- **Requirements**: Cryptographically secure random string
- **Generation**: `openssl rand -hex 32`

## Environment-Specific Secrets

### Development Environment
For development, you can use the provided example files:
```bash
cp secrets.example/* secrets/
```

### Staging Environment
Use the staging-specific secret files:
```bash
cp secrets.staging/* secrets/
```

### Production Environment
Use production-specific secret files with maximum security:
```bash
cp secrets.production/* secrets/
```

## Secret Generation Scripts

### Generate All Secrets
```bash
./scripts/generate-secrets.sh
```

### Generate Individual Secrets
```bash
# Database password
echo -n "your-secure-password-here" > secrets/postgres_password.txt

# Better Auth secret
openssl rand -hex 64 > secrets/better_auth_secret.txt

# Grafana password
openssl rand -base64 16 > secrets/grafana_admin_password.txt
```

## Secret Rotation

### Rotating Database Password
1. Generate new password: `openssl rand -base64 32 > secrets/postgres_password.txt.new`
2. Update database password in PostgreSQL
3. Replace old file: `mv secrets/postgres_password.txt.new secrets/postgres_password.txt`
4. Restart services: `docker-compose restart postgres pgbouncer`

### Rotating Better Auth Secret
1. Generate new secret: `openssl rand -hex 64 > secrets/better_auth_secret.txt.new`
2. Update application configuration
3. Replace old file: `mv secrets/better_auth_secret.txt.new secrets/better_auth_secret.txt`
4. Restart backend: `docker-compose restart backend`

## Integration with Secret Managers

### AWS Secrets Manager
```bash
# Store secrets in AWS Secrets Manager
aws secretsmanager create-secret --name "boilerplate/postgres-password" --secret-string "$(cat secrets/postgres_password.txt)"
```

### Azure Key Vault
```bash
# Store secrets in Azure Key Vault
az keyvault secret set --vault-name "boilerplate-vault" --name "postgres-password" --value "$(cat secrets/postgres_password.txt)"
```

### HashiCorp Vault
```bash
# Store secrets in Vault
vault kv put secret/boilerplate/postgres-password value="$(cat secrets/postgres_password.txt)"
```

## Security Best Practices

1. **File Permissions**: Ensure secret files have restrictive permissions (600)
2. **Encryption at Rest**: Use encrypted filesystems for production
3. **Access Control**: Limit access to secret files to authorized personnel
4. **Audit Logging**: Log all access to secret files
5. **Rotation Policy**: Implement regular secret rotation (90 days recommended)
6. **Backup Security**: Encrypt backup files containing secrets
7. **Environment Separation**: Use different secrets for each environment

## SOC2 Compliance

All secret management practices comply with SOC2 Type II requirements:
- Comprehensive audit logging of secret access
- Multi-factor authentication for secret management
- Regular security assessments
- Incident response procedures
- Data encryption at rest and in transit