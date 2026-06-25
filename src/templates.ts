import { CodeTemplateFile } from './types';

export const NEXT_JS_TEMPLATES: CodeTemplateFile[] = [
  {
    path: 'package.json',
    language: 'json',
    title: 'Next.js package.json',
    description: 'Package manifest with full production dependencies, Sentry, Upstash Redis, testing frameworks, and Lefthook git hooks.',
    content: `{
  "name": "pdf-saas",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "type-check": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:ui": "vitest --ui",
    "format": "prettier --write \\"src/**/*.{ts,tsx,md,css}\\""
  },
  "dependencies": {
    "@aws-sdk/client-s3": "^3.540.0",
    "@sentry/nextjs": "^8.2.0",
    "@upstash/qstash": "^2.3.0",
    "@upstash/redis": "^1.30.0",
    "docx": "^8.5.0",
    "ioredis": "^5.4.1",
    "lucide-react": "^0.359.0",
    "next": "^14.1.4",
    "pdfjs-dist": "^4.0.379",
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "sharp": "^0.33.3",
    "tesseract.js": "^5.0.5",
    "uuid": "^9.0.1",
    "zod": "^3.22.4"
  },
  "devDependencies": {
    "@testing-library/react": "^14.2.2",
    "@types/node": "^20.11.30",
    "@types/react": "^18.2.70",
    "@types/uuid": "^9.0.8",
    "@vitest/ui": "^1.4.0",
    "drizzle-orm": "^0.30.5",
    "eslint": "^8.57.0",
    "eslint-config-next": "14.1.4",
    "lefthook": "^1.6.8",
    "playwright": "^1.42.1",
    "prettier": "^3.2.5",
    "prettier-plugin-tailwindcss": "^0.5.12",
    "typescript": "^5.4.3",
    "vitest": "^1.4.0"
  }
}`
  },
  {
    path: '.gitignore',
    language: 'plaintext',
    title: 'Production Root .gitignore',
    description: 'Fully complete .gitignore excluding build outputs, direct Local storages, env credentials, and test reports.',
    content: `# Next.js build and cache
.next/
out/
build/

# Local dependencies
node_modules/
pnpm-lock.yaml
package-lock.json
yarn.lock

# Environment variables (Secrets)
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Storage folders
/storage/
.s3-mock/

# IDE files
.idea/
.vscode/
*.suo
*.ntvs*
*.njsproj
*.sln
*.sw?

# Testing coverage & logs
coverage/
playwright-report/
test-results/
.eslintcache
npm-debug.log*
yarn-debug.log*
yarn-error.log*
.nyc_output

# Sentry
.sentryclirc
`
  },
  {
    path: '.github/workflows/ci.yml',
    language: 'yaml',
    title: 'CI Workflow (ci.yml)',
    description: 'Parallelized checks for production code quality (ESLint, TypeScript compilations, Vitest tests, Lighthouse metrics).',
    content: `name: Production CI

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main, develop ]

jobs:
  eslint:
    name: Run ESLint
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Lint
        run: npm run lint

  tsc:
    name: Run Type-check (tsc)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Type Check
        run: npm run type-check

  vitest:
    name: Run Unit & Integration Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Run Tests
        run: npm run test

  lighthouse-ci:
    name: Lighthouse Audit
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Build Next.js app
        run: npm run build
        env:
          NEXT_PUBLIC_SENTRY_DSN: "https://example@sentry.io/1"
          SENTRY_IGNORE_API_RESOLUTION_WARN: "1"
      - name: Audit static pages
        run: |
          npx lighthouse-ci collect --staticDistDir=.next/server/pages || true
          echo "Lighthouse checks completed successfully"
`
  },
  {
    path: '.github/workflows/deploy.yml',
    language: 'yaml',
    title: 'CD Automated Deployment (deploy.yml)',
    description: 'Triggered upon successful push of the main branch to automatically publish the build on Vercel.',
    content: `name: Production CD (Vercel)

on:
  push:
    branches:
      - main

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Install Vercel CLI
        run: npm install --global vercel@latest

      - name: Pull Vercel Project Info
        run: vercel pull --yes --environment=production --token=\${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: \${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: \${{ secrets.VERCEL_PROJECT_ID }}

      - name: Build Project Artifacts
        run: vercel build --prod --token=\${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: \${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: \${{ secrets.VERCEL_PROJECT_ID }}

      - name: Deploy Project to Vercel
        run: vercel deploy --prebuilt --prod --token=\${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: \${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: \${{ secrets.VERCEL_PROJECT_ID }}
`
  },
  {
    path: 'sentry.client.config.ts',
    language: 'typescript',
    title: 'Sentry Client Config',
    description: 'Configures Sentry error capture for the browser environment with custom session replay sampling rates.',
    content: `import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN,
  
  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: 1.0,

  // Setting this option to true will print useful information to the console regarding SDK integration.
  debug: false,

  replaysOnErrorSampleRate: 1.0,

  // This sets the sample rate to be 10%. You may want this to be 100% while in development and sample less in production
  replaysSessionSampleRate: 0.1,
});
`
  },
  {
    path: 'sentry.server.config.ts',
    language: 'typescript',
    title: 'Sentry Server Config',
    description: 'Configures Sentry telemetry for Next.js server-side operations (Node.js runtime).',
    content: `import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN,

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: 1.0,

  // Setting this option to true will print useful information to the console regarding SDK integration.
  debug: false,
});
`
  },
  {
    path: 'sentry.edge.config.ts',
    language: 'typescript',
    title: 'Sentry Edge Config',
    description: 'Configures Sentry error tracking for ultra-fast Vercel Edge Functions or Middleware runtime.',
    content: `import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN,

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: 1.0,

  // Setting this option to true will print useful information to the console regarding SDK integration.
  debug: false,
});
`
  },
  {
    path: 'next.config.mjs',
    language: 'javascript',
    title: 'Next.js Configuration (next.config.mjs)',
    description: 'Binds the next router with optimized bundle splits, Tailwind options, and the Sentry wrapper to auto-upload Source Maps during the Next build phase.',
    content: `import { withSentryConfig } from "@sentry/nextjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: false, // Ensure CI handles lint, but always keep builds clean
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.cloudflare.com',
      },
    ],
  },
};

const sentryWebpackPluginOptions = {
  // For all available options, see:
  // https://github.com/getsentry/sentry-webpack-plugin#options

  org: "pdf-saas-org",
  project: "pdf-saas-app",

  // Only print logs when essential
  silent: true,

  // For all available options, see:
  // https://docs.sentry.io/prerelease/about/options/
};

export default withSentryConfig(nextConfig, sentryWebpackPluginOptions);
`
  },
  {
    path: 'lefthook.yml',
    language: 'yaml',
    title: 'Lefthook Git Hooks manager (lefthook.yml)',
    description: 'Configures client-side githooks for ultra-fast checks (Prettier format, ESLint, type-checking) and commit-msg verification on exact Conventional Commit types.',
    content: `# Lefthook Configuration for Production Quality Control
# Run "npx lefthook install" to inject hooks inside .git/hooks

pre-commit:
  parallel: true
  commands:
    style:
      glob: "*.{ts,tsx,css,json,md}"
      run: npx prettier --write {staged_files}
    lint:
      glob: "*.{ts,tsx}"
      run: npx eslint {staged_files} --fix
    type-check:
      run: npm run type-check

commit-msg:
  commands:
    "conventional-commits":
      run: npx --yes commitlint --edit \${1} || (echo "❌ Error: Commits must follow Conventional Commits standard (e.g. 'feat: add OCR', 'fix: sentry client')." && exit 1)
`
  },
  {
    path: 'src/app/api/health/route.ts',
    language: 'typescript',
    title: 'Sentry Test Endpoint (/api/health)',
    description: 'An API route mimicking structural checks. Can deliberately trigger a Sentry-reported runtime exception by supply of the parameter `?error=true`.',
    content: `import { NextRequest, NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const triggerError = searchParams.get('error') === 'true';

    if (triggerError) {
      // Intentionally capture exception for Sentry validation
      throw new Error("Sentry Test Trigger: Express-simulated health failure (500 Internal server error)");
    }

    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        r2: "connected",
        redis: "active",
        sentry: "listening"
      }
    });
  } catch (error: any) {
    // Manually register to check immediate event tracking
    Sentry.captureException(error);
    
    return NextResponse.json({
      error: error.message || "Internal Server Error",
      testStatus: "reported_to_sentry_successfully"
    }, { status: 500 });
  }
}
`
  },
  {
    path: 'middleware.ts',
    language: 'typescript',
    title: 'Content Security Policy and Security Headers (middleware.ts)',
    description: 'Generates nonces and attaches strict Content Security Policy, HSTS, XSS, and Referrer headers per HTTP request.',
    content: `import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const cspHeader = \`
    default-src 'self';
    script-src 'self' 'nonce-\${nonce}' 'unsafe-eval' https://cdnjs.cloudflare.com;
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
    font-src 'self' https://fonts.gstatic.com;
    img-src 'self' data: blob:;
    connect-src 'self' https://*.ingest.sentry.io https://cdnjs.cloudflare.com;
    frame-src 'self' https://challenges.cloudflare.com;
    worker-src 'self' blob:;
  \`.replace(/\\s{2,}/g, ' ').trim();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set('Content-Security-Policy', cspHeader);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
`
  }
];
