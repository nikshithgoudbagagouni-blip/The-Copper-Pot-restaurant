# Git & GitHub Workflow Guide

All five group members follow this standard GitHub Flow so each member's commits, branches, and Pull Requests remain cleanly separated and visible in GitHub Insights.

---

## 1. One-Time Setup for Each Member

1. Accept the repository collaborator invitation on GitHub using your own GitHub account.
2. Clone the repository:
   ```bash
   git clone <REPOSITORY_URL>
   cd "Five Guys"
   ```
3. Configure your personal Git identity locally (never copy another member's identity):
   ```bash
   git config user.name "<Your Full Name or GitHub Handle>"
   git config user.email "<your-github-email>"
   ```
4. Install dependencies and configure local environment variables safely:
   ```bash
   npm install --prefix backend
   npm install --prefix frontend
   cp backend/.env.example backend/.env
   ```
   Fill in your own local/test values inside `backend/.env`. **Never commit `backend/.env`.**

---

## 2. Daily Feature Branch Workflow

### Step 1 — Sync `main` and Switch to Your Assigned Branch
```bash
git checkout main
git pull origin main
git checkout feature/<your-branch>
git merge main
```

Assigned branches:
- Member 1: `feature/atlas-config`
- Member 2: `feature/network-dns`
- Member 3: `feature/mongoose`
- Member 4: `feature/native-mongodb`
- Member 5: `feature/testing-integration`

### Step 2 — Make Scoped Changes & Verify Security
Edit only files belonging to your assigned area. Before staging:
```bash
git status
```
Confirm `.env`, SQLite `.sqlite`/`.db` files, `node_modules/`, `dist/`, and uploaded media do **not** appear in `git status`.

Stage and inspect your exact diff:
```bash
git add <changed-files>
git diff --staged
```

### Step 3 — Commit with Meaningful Messages
Use clear, conventional commit prefixes (`feat:`, `fix:`, `docs:`, `test:`, `chore:`):
```bash
git commit -m "feat(mongoose): add pagination bounds to feedback query"
```

### Step 4 — Run Tests Before Pushing
```bash
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

### Step 5 — Push Your Branch (Never Force Push)
```bash
git push -u origin feature/<your-branch>
```

---

## 3. Pull Request & Merge Procedure

1. Open GitHub and create a **Pull Request** from `feature/<your-branch>` into `main`.
2. In the PR description, include:
   - Summary of changes and files touched.
   - Commands run and observed test results (`npm test --prefix backend`, `test:live-mongo`, `test:newman`, etc.).
   - Confirmation that no `.env` files or credentials are included in the diff.
3. **Member 5 (Testing & Integration)** coordinates cross-branch integration testing and reviews PRs alongside at least one other member.
4. **Never merge unfinished work or failing tests into `main`.**
5. Merge via GitHub Pull Request (**Merge commit** or **Squash and merge** as agreed by the team) only after review approval and green checks. Do **not** delete or force-push commits on `main`.
