#!/bin/bash
# Generate MongoDB keyfile for replica set authentication

set -e

KEYFILE_PATH="./scripts/mongodb-keyfile"

echo "Generating MongoDB keyfile..."

# Generate a random 1024-byte key
openssl rand -base64 756 > "$KEYFILE_PATH"

# Set proper permissions (MongoDB requires 400 or 600)
chmod 400 "$KEYFILE_PATH"

echo "MongoDB keyfile generated at: $KEYFILE_PATH"
echo "IMPORTANT: Keep this file secure and never commit it to version control!"
