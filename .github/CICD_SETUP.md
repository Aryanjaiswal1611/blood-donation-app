# CI/CD Setup Guide

## Overview

This document describes the automated testing and CI/CD pipeline for the Blood Donation Platform. The pipeline ensures code quality, security, and reliable deployments through automated checks and workflows.

## Components

### 1. GitHub Actions Workflows

#### CI Workflow (`.github/workflows/ci.yml`)
Runs on every push and pull request to `main` and `develop` branches.

**Features:**
- Multi-version Node.js testing (18.x, 20.x)
- MongoDB and Redis service containers
- Automated linting and code formatting checks
- Full test suite execution
- Code coverage reporting with Codecov
- Build verification for both client and server
- Artifact upload for deployment

**Environment Variables Required:**
- `MONGODB_URI`: MongoDB connection string
- `REDIS_URL`: Redis connection URL
- `JWT_SECRET`: JWT signing secret
- `JWT_REFRESH_SECRET`: JWT refresh token secret

#### Security Workflow (`.github/workflows/security.yml`)
Runs on push, pull requests, and daily at 2 AM UTC.

**Features:**
- Dependency vulnerability scanning with `npm audit`
- CodeQL static analysis for security issues
- Secret scanning with TruffleHog
- SAST (Static Application Security Testing)
- Automated security reports

**Security Checks:**
- SQL injection vulnerabilities
- XSS (Cross-Site Scripting) vulnerabilities
- Authentication and authorization issues
- Sensitive data exposure
- Hardcoded secrets and credentials

#### Staging Deployment Workflow (`.github/workflows/staging-deploy.yml`)
Runs on push to `develop` branch or manual trigger.

**Features:**
- Automated testing before deployment
- Build creation and packaging
- AWS deployment (configurable for other platforms)
- Post-deployment health checks
- Smoke testing
- Deployment notifications

**Deployment Targets:**
- AWS Elastic Beanstalk
- Docker containers
- SSH-based deployment
- Kubernetes clusters

### 2. Pre-commit Hooks

Pre-commit hooks ensure code quality before commits are made.

#### Pre-commit Hook (`.husky/pre-commit`)
Runs before each commit.

**Checks:**
- Code linting with ESLint
- Code formatting with Prettier
- Unit and integration tests
- Prevents commits if checks fail

#### Commit Message Hook (`.husky/commit-msg`)
Validates commit message format.

**Format:** `type(scope): subject`

**Valid Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting)
- `refactor`: Code refactoring
- `test`: Test additions or modifications
- `chore`: Maintenance tasks
- `perf`: Performance improvements
- `ci`: CI/CD changes
- `build`: Build system changes
- `revert`: Revert previous commit

**Examples:**
```
feat(auth): add OAuth login support
fix(api): resolve race condition in matching algorithm
docs(readme): update installation instructions
test(donor): add property tests for cooldown enforcement
```

#### Pre-push Hook (`.husky/pre-push`)
Runs before pushing to remote.

**Checks:**
- Full test suite with coverage
- Security vulnerability scan
- Build verification
- Prevents push if checks fail

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

This will automatically run `husky install` via the `prepare` script.

### 2. Configure GitHub Secrets

Add the following secrets to your GitHub repository:

**For CI/CD:**
- `CODECOV_TOKEN`: Token for code coverage reporting

**For Staging Deployment:**
- `STAGING_MONGODB_URI`: MongoDB connection for staging
- `STAGING_REDIS_URL`: Redis connection for staging
- `STAGING_JWT_SECRET`: JWT secret for staging
- `STAGING_JWT_REFRESH_SECRET`: JWT refresh secret for staging
- `STAGING_API_URL`: API URL for staging environment
- `AWS_ACCESS_KEY_ID`: AWS access key (if using AWS)
- `AWS_SECRET_ACCESS_KEY`: AWS secret key (if using AWS)
- `AWS_REGION`: AWS region (if using AWS)
- `STAGING_BUCKET`: S3 bucket for deployments (if using AWS)

### 3. Enable GitHub Actions

1. Go to your repository settings
2. Navigate to Actions → General
3. Enable "Allow all actions and reusable workflows"
4. Save changes

### 4. Configure Branch Protection

Recommended branch protection rules for `main` and `develop`:

1. Require pull request reviews before merging
2. Require status checks to pass before merging:
   - Test (Node 18.x)
   - Test (Node 20.x)
   - Build
   - CodeQL Analysis
   - Dependency Scan
3. Require branches to be up to date before merging
4. Require linear history
5. Include administrators in restrictions

### 5. Set Up Environments

Create GitHub environments for deployment:

**Staging Environment:**
1. Go to Settings → Environments
2. Create "staging" environment
3. Add environment secrets
4. Configure deployment protection rules (optional)

**Production Environment:**
1. Create "production" environment
2. Add production secrets
3. Require manual approval for deployments
4. Restrict to specific branches (main only)

## Local Development

### Running Pre-commit Checks Manually

```bash
# Run linter
npm run lint

# Run formatter
npm run format

# Run tests
npm test

# Run all checks
npm run lint && npm run format && npm test
```

### Bypassing Hooks (Not Recommended)

```bash
# Skip pre-commit hooks
git commit --no-verify -m "message"

# Skip pre-push hooks
git push --no-verify
```

**Warning:** Only bypass hooks in emergency situations. All checks will still run in CI.

## Continuous Integration Flow

```
┌─────────────────┐
│  Code Push/PR   │
└────────┬────────┘
         │
         ├──────────────────────────────────┐
         │                                  │
         ▼                                  ▼
┌─────────────────┐              ┌──────────────────┐
│   CI Workflow   │              │ Security Workflow │
│                 │              │                   │
│ • Lint          │              │ • Dependency Scan │
│ • Test          │              │ • CodeQL Analysis │
│ • Build         │              │ • Secret Scan     │
│ • Coverage      │              │ • SAST            │
└────────┬────────┘              └──────────────────┘
         │
         ▼
┌─────────────────┐
│  All Checks     │
│     Pass?       │
└────────┬────────┘
         │
    ┌────┴────┐
    │   Yes   │
    └────┬────┘
         │
         ▼
┌─────────────────┐
│  Ready to       │
│  Merge/Deploy   │
└─────────────────┘
```

## Deployment Flow

```
┌─────────────────┐
│ Push to develop │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Run CI Tests   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Build App      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Deploy Staging  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Health Checks  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Smoke Tests    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Notify Team   │
└─────────────────┘
```

## Monitoring and Alerts

### Code Coverage

- Minimum coverage threshold: 80%
- Coverage reports uploaded to Codecov
- PR comments with coverage changes

### Security Alerts

- Daily security scans at 2 AM UTC
- Immediate alerts for critical vulnerabilities
- GitHub Security Advisories integration

### Deployment Status

- Slack/Discord notifications (configure in workflows)
- Email notifications for failed deployments
- GitHub deployment status tracking

## Troubleshooting

### CI Tests Failing

1. Check the GitHub Actions logs
2. Run tests locally: `npm test`
3. Verify environment variables are set correctly
4. Check MongoDB and Redis connectivity

### Pre-commit Hooks Not Running

1. Ensure Husky is installed: `npm run prepare`
2. Check hook permissions: `chmod +x .husky/*`
3. Verify Git hooks are enabled: `git config core.hooksPath`

### Deployment Failures

1. Check deployment logs in GitHub Actions
2. Verify all secrets are configured correctly
3. Test deployment package locally
4. Check staging environment health

### Security Scan Failures

1. Review npm audit report: `npm audit`
2. Update vulnerable dependencies: `npm audit fix`
3. Check CodeQL alerts in Security tab
4. Review and rotate any exposed secrets

## Best Practices

1. **Always run tests locally** before pushing
2. **Write meaningful commit messages** following the convention
3. **Keep dependencies updated** regularly
4. **Review security alerts** promptly
5. **Monitor CI/CD pipeline** for failures
6. **Test deployments** in staging before production
7. **Document infrastructure changes** in this file
8. **Rotate secrets** periodically
9. **Review code coverage** trends
10. **Keep workflows updated** with latest actions

## Additional Resources

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [Husky Documentation](https://typicode.github.io/husky/)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [CodeQL Documentation](https://codeql.github.com/docs/)
- [npm audit Documentation](https://docs.npmjs.com/cli/v8/commands/npm-audit)

## Support

For issues or questions about the CI/CD pipeline:
1. Check this documentation
2. Review GitHub Actions logs
3. Contact the DevOps team
4. Create an issue in the repository
