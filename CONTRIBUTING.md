# Contributing to Smart Restaurant Management System (The Copper Pot Restaurant)

Thank you for contributing to the **Smart Restaurant Management System**. To keep `main` stable and make every group member's individual GitHub contributions clearly traceable, all work must follow the branch, security, and Pull Request rules below.

---

## 1. Repository Rules

- **Never commit directly to `main`.** All work happens on your assigned `feature/*` branch.
- **Work under your own GitHub account and Git identity:**
  ```bash
  git config user.name "<Your Name>"
  git config user.email "<your-github-email>"
  ```
  Never commit code using another member's Git author/email or GitHub account.
- **Do not modify files outside your assigned scope** unless coordinated with the owning member and Member 5 (Testing & Integration).
- **Never rewrite shared history:** Do not run `git push --force` on `main` or shared branches, and do not delete or reset other members' commits.

---

## 2. Security & Secret Hygiene (Mandatory Before Every Commit)

- **Never commit `.env` files**, database passwords, Atlas `mongodb+srv://` URIs, JWT secrets, or API keys.
- Use [`backend/.env.example`](backend/.env.example) as a template for local setup (`cp backend/.env.example backend/.env` and fill in your own local or assigned test values).
- **Never commit runtime artifacts:** `.gitignore` excludes `node_modules/`, `dist/`, `.env`, `*.sqlite`, `*.sqlite3`, `*.db`, logs, and uploaded files under `backend/uploads/`. Keep those rules intact.
- Before staging/committing, always inspect what will be committed:
  ```bash
  git status
  git diff --staged
  ```
- If a credential is ever committed accidentally, report it to the team immediately, remove it properly, and **rotate the exposed password/secret** in MongoDB Atlas or `.env` right away.

---

## 3. Team Branches & Responsibilities

| Member | Role | Assigned Branch |
|---|---|---|
| Member 1 | Atlas Configuration | `feature/atlas-config` |
| Member 2 | Network and DNS | `feature/network-dns` |
| Member 3 | Mongoose Integration | `feature/mongoose` |
| Member 4 | Native MongoDB Integration | `feature/native-mongodb` |
| Member 5 | Testing and Integration | `feature/testing-integration` |

See [`docs/TEAM_ROLES.md`](docs/TEAM_ROLES.md) for exact file ownership and [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) for step-by-step Git and Pull Request instructions.

---

## 4. Verification Before Opening a Pull Request

Run checks locally before pushing your branch:

```bash
# Backend Jest unit & integration tests
npm test --prefix backend

# Frontend lint and production build
npm run lint --prefix frontend
npm run build --prefix frontend

# Live MongoDB integration & Postman/Newman suite (when MongoDB/Atlas is configured)
npm run test:live-mongo --prefix backend
npm run test:newman --prefix backend
```

Only open a Pull Request targeting `main` after your local checks pass cleanly.
