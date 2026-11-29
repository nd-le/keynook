#!/usr/bin/env bash
set -euo pipefail

CERT_NAME="Keynook Local Signer"
if security find-identity -v -p codesigning | grep -q "$CERT_NAME"; then
  echo "Certificate '$CERT_NAME' already exists in your login Keychain."
  exit 0
fi

TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT

cat > "$TMPD/cert.cfg" << 'EOF'
[ req ]
default_bits       = 2048
distinguished_name = req_dn
x509_extensions    = v3_code_sign
prompt             = no

[ req_dn ]
CN = Keynook Local Signer

[ v3_code_sign ]
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
basicConstraints = critical, CA:false
EOF

openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -keyout "$TMPD/key.pem" -out "$TMPD/cert.pem" -config "$TMPD/cert.cfg" 2>/dev/null

openssl pkcs12 -export -legacy -out "$TMPD/cert.p12" \
  -inkey "$TMPD/key.pem" -in "$TMPD/cert.pem" -passout pass:keynook 2>/dev/null || \
openssl pkcs12 -export -out "$TMPD/cert.p12" \
  -inkey "$TMPD/key.pem" -in "$TMPD/cert.pem" -passout pass:keynook 2>/dev/null

security import "$TMPD/cert.p12" -k ~/Library/Keychains/login.keychain-db -P keynook -T /usr/bin/codesign
security add-trusted-cert -p codeSign -k ~/Library/Keychains/login.keychain-db "$TMPD/cert.pem"

echo "Created and trusted '$CERT_NAME' in your login Keychain."
echo "Now run: ./scripts/build.sh --install"
