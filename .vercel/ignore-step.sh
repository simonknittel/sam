#!/bin/bash

# Related: https://vercel.com/guides/how-do-i-use-the-ignored-build-step-field-on-vercel

# Git pushes never create a deployment. Only the Release workflow
# (.github/workflows/release.yml) creates production deployments, through the
# Vercel CLI.
if [[ "$VERCEL_ENV" == "production" ]] ; then
  echo "✅ - Build can proceed (production release)"
  exit 1;
fi

echo "🛑 - Build cancelled (not a production release)"
exit 0;
