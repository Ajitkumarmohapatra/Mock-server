#!/bin/bash
cd "$(dirname "$0")" || exit 1

pause_and_exit() {
  echo
  read -n 1 -s -r -p "Press any key to close this window."
  exit 1
}

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed."
  echo "Install the LTS version from https://nodejs.org, then double-click start.command again."
  pause_and_exit
fi

if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)"; then
  echo "Node.js 22.18 or newer is required. You have $(node -v)."
  echo "Install the LTS version from https://nodejs.org, then try again."
  pause_and_exit
fi

if [ ! -d node_modules/express ]; then
  echo "Installing the mock server (first run only, needs internet)..."
  if ! npm install --omit=dev --no-audit --no-fund; then
    echo "Installation failed. Check your internet connection and try again."
    pause_and_exit
  fi
fi

npm start || pause_and_exit
