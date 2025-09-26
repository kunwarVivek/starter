#!/bin/bash

# Secrets Generation Script for Boilerplate SaaS
# This script generates secure random secrets for the application

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if secrets directory exists
if [ ! -d "secrets" ]; then
    print_error "Secrets directory not found. Please create it first."
    exit 1
fi

# Function to generate a secure password
generate_password() {
    openssl rand -base64 32
}

# Function to generate a secure hex key
generate_hex_key() {
    openssl rand -hex "$1"
}

# Function to generate a secure base64 key
generate_base64_key() {
    openssl rand -base64 "$1"
}

print_status "Generating secure secrets for Boilerplate SaaS..."

# Generate PostgreSQL password
print_status "Generating PostgreSQL password..."
generate_password > secrets/postgres_password.txt
chmod 600 secrets/postgres_password.txt
print_status "✓ PostgreSQL password generated"

# Generate Better Auth secret
print_status "Generating Better Auth secret..."
generate_hex_key 64 > secrets/better_auth_secret.txt
chmod 600 secrets/better_auth_secret.txt
print_status "✓ Better Auth secret generated"

# Generate Grafana admin password
print_status "Generating Grafana admin password..."
generate_base64_key 16 > secrets/grafana_admin_password.txt
chmod 600 secrets/grafana_admin_password.txt
print_status "✓ Grafana admin password generated"

# Generate Grafana secret key (for production)
print_status "Generating Grafana secret key..."
generate_hex_key 32 > secrets/grafana_secret_key.txt
chmod 600 secrets/grafana_secret_key.txt
print_status "✓ Grafana secret key generated"

# Generate backup encryption key (for production)
print_status "Generating backup encryption key..."
generate_hex_key 32 > secrets/backup_encryption_key.txt
chmod 600 secrets/backup_encryption_key.txt
print_status "✓ Backup encryption key generated"

print_status ""
print_warning "⚠️  IMPORTANT SECURITY NOTES:"
echo "1. These secrets have been generated with cryptographically secure random generation"
echo "2. Never commit actual secret files to version control"
echo "3. Use the provided .example files as templates"
echo "4. Rotate secrets regularly (recommended: every 90 days)"
echo "5. Store secrets securely using secret management systems in production"
echo "6. File permissions have been set to 600 (owner read/write only)"

print_status ""
print_status "Generated secrets:"
echo "  - secrets/postgres_password.txt"
echo "  - secrets/better_auth_secret.txt"
echo "  - secrets/grafana_admin_password.txt"
echo "  - secrets/grafana_secret_key.txt"
echo "  - secrets/backup_encryption_key.txt"

print_status ""
print_status "Next steps:"
echo "1. Copy .env.example to .env and configure your environment"
echo "2. Copy the example secret files and replace with actual values:"
echo "   cp secrets/*example secrets/"
echo "3. For production, integrate with secret management systems"
echo "4. Test your configuration: docker-compose up"

print_status ""
print_status "Secret generation completed successfully! 🎉"