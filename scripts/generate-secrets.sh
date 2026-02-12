#!/bin/bash
# Generate secure secrets for production deployment

set -e

echo "🔐 Generating secure secrets for Blood Donation Platform..."
echo ""

# Function to generate random string
generate_secret() {
  local length=$1
  openssl rand -base64 $length | tr -d "=+/" | cut -c1-$length
}

# Function to generate hex string
generate_hex() {
  local length=$1
  openssl rand -hex $length
}

echo "# Generated Secrets for Production"
echo "# Generated on: $(date)"
echo "# IMPORTANT: Store these securely and never commit to version control!"
echo ""
echo "# Copy these values to your .env.production file"
echo "# ================================================"
echo ""

echo "# JWT Secrets (minimum 32 characters)"
JWT_ACCESS_SECRET=$(generate_secret 48)
JWT_REFRESH_SECRET=$(generate_secret 48)
echo "JWT_ACCESS_SECRET=$JWT_ACCESS_SECRET"
echo "JWT_REFRESH_SECRET=$JWT_REFRESH_SECRET"
echo ""

echo "# Session Secret (minimum 32 characters)"
SESSION_SECRET=$(generate_secret 48)
echo "SESSION_SECRET=$SESSION_SECRET"
echo ""

echo "# Encryption Key (64 hex characters for AES-256)"
ENCRYPTION_KEY=$(generate_hex 32)
echo "ENCRYPTION_KEY=$ENCRYPTION_KEY"
echo ""

echo "# Database Backup Encryption Key"
DB_BACKUP_ENCRYPTION_KEY=$(generate_hex 32)
echo "DB_BACKUP_ENCRYPTION_KEY=$DB_BACKUP_ENCRYPTION_KEY"
echo ""

echo "# MongoDB Root Password"
MONGO_ROOT_PASSWORD=$(generate_secret 32)
echo "MONGO_ROOT_PASSWORD=$MONGO_ROOT_PASSWORD"
echo ""

echo "# Redis Password"
REDIS_PASSWORD=$(generate_secret 32)
echo "REDIS_PASSWORD=$REDIS_PASSWORD"
echo ""

echo ""
echo "✅ Secrets generated successfully!"
echo ""
echo "⚠️  SECURITY REMINDERS:"
echo "  1. Store these secrets in a secure password manager"
echo "  2. Use environment-specific secrets for staging and production"
echo "  3. Rotate secrets regularly (every 90 days recommended)"
echo "  4. Never commit .env.production to version control"
echo "  5. Use a secrets management service (AWS Secrets Manager, HashiCorp Vault, etc.)"
echo ""
