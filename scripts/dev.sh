#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

export NVM_DIR="$HOME/.nvm"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  . "$NVM_DIR/nvm.sh"
  nvm use 22.18.0 >/dev/null 2>&1 || nvm install 22.18.0 >/dev/null
fi

if [ -x "/usr/libexec/java_home" ]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 25 2>/dev/null || /usr/libexec/java_home -v 25.0 2>/dev/null || /usr/libexec/java_home -v 25.0.5 2>/dev/null || true)"
  if [ -n "$JAVA_HOME" ]; then
    export JAVA_HOME
    export PATH="$JAVA_HOME/bin:$PATH"
  fi
fi

if [ -z "${JAVA_HOME:-}" ]; then
  for j in \
    "/Library/Java/JavaVirtualMachines/temurin-25.jdk/Contents/Home" \
    "/Library/Java/JavaVirtualMachines/temurin-25.jdk/Contents/Home" \
    "/usr/lib/jvm/temurin-25" \
    "/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home" \
    "/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home"; do
    if [ -x "$j/bin/java" ]; then
      export JAVA_HOME="$j"
      export PATH="$JAVA_HOME/bin:$PATH"
      break
    fi
  done
fi

if [ -f "/usr/bin/python3" ] && [ ! -e "/usr/local/bin/python" ]; then
  ln -sf /usr/bin/python3 /usr/local/bin/python 2>/dev/null || true
fi

if [ -f "/opt/homebrew/bin/python3" ] && [ ! -e "/opt/homebrew/bin/python" ]; then
  ln -sf /opt/homebrew/bin/python3 /opt/homebrew/bin/python 2>/dev/null || true
fi

if [ -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "Frontend dependencies already installed."
else
  cd "$ROOT_DIR/frontend"
  npm install
  cd "$ROOT_DIR"
fi

cd "$ROOT_DIR"
concurrently -n backend,frontend -c blue,green \
  "cd backend && ./mvnw spring-boot:run" \
  "cd frontend && npm run dev"
