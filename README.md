# LearnScope

[![CI](https://github.com/TanishSen/Learn-Scope/actions/workflows/ci.yml/badge.svg)](https://github.com/TanishSen/Learn-Scope/actions/workflows/ci.yml)

A place for students to help each other: ask a question, answer one you know, or talk a problem through on a call.

**[Open the live app](https://learn-scope.onrender.com)** (the server sleeps when nobody is using it, so the first visit can take up to a minute)

![A solved question with its accepted answer](docs/question.webp)

## What it does

- **Questions and answers.** Post a question under one of six subjects, search and filter what others asked, and mark the answer that solved it.
- **Live help.** Ask for a call. Someone who can help pastes a meeting link, which only the two of you can see. LearnScope does not host the video itself.
- **Points.** Helping earns points: 10 for an answer, 15 more if it is accepted, 20 for a live session. Answering your own question earns nothing.
- **Profiles.** Your questions, answers and achievements, plus a list of the top helpers.

| Dashboard | Live help |
| --- | --- |
| ![Dashboard with subjects, latest questions and progress](docs/dashboard.webp) | ![Live help requests, one in progress and one waiting](docs/live-help.webp) |

## How it is built

| Part | Tools |
| --- | --- |
| Pages | React 18, TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Query, React Hook Form |
| API | Express, Passport, Zod |
| Data | PostgreSQL with Drizzle ORM |
| Tests | Vitest and Supertest for the API, Playwright for the browser |

```text
client/src     pages and components
server/app.ts  the API: security headers, sessions, routes, errors
server/db.ts   storage in PostgreSQL
server/storage.ts  the storage interface, and an in-memory version of it
shared/schema.ts   tables, types and validation used by both sides
migrations/    SQL that the server applies when it starts
```

Some decisions worth knowing about:

- **One set of rules.** The Zod schemas in `shared/schema.ts` check forms in the browser and requests on the server.
- **Two storages, one test suite.** Without `DATABASE_URL` the app runs in memory, so it starts with no setup. The API tests run against both.
- **Races are settled by the database.** Two people offering help at once, or a double click on "This solved it", can't both succeed or give points twice.
- **Accounts.** Passwords are hashed with scrypt, sessions live in PostgreSQL behind an HTTP-only cookie, sign-ups and failed sign-ins are limited, and responses about other people never include their email.

## Run it

You need Node.js 24 or 22 (22.12 or newer).

```bash
git clone https://github.com/TanishSen/Learn-Scope.git
cd Learn-Scope
npm install
npm run dev
```

Open <http://localhost:5000>. Everything is kept in memory until you give it a database:

```bash
DATABASE_URL=postgres://user:password@localhost:5432/learnscope npm run dev
```

The tables are created on the first start. [.env.example](.env.example) lists all the settings; set them in your shell or your host's dashboard.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app with live reload |
| `npm run build` and `npm start` | Builds and runs it for production |
| `npm test` | API tests. Set `TEST_DATABASE_URL` to include PostgreSQL; that database is wiped |
| `npm run test:e2e` | Browser tests, in memory unless `TEST_DATABASE_URL` is set. Run `npm run build` and `npx playwright install chromium` first |
| `npm run typecheck` | Checks the types |
| `npm run db:generate` | Writes a migration after a change to `shared/schema.ts` |

On macOS, AirPlay may already use port 5000. Start with `PORT=5001 npm run dev` instead.

## Deploy

[render.yaml](render.yaml) describes the service for [Render](https://render.com): `npm install && npm run build`, then `npm start`. Add a PostgreSQL database and put its connection string in `DATABASE_URL`; without one, accounts and questions disappear on every restart.

## Design

The screens started from this [design board](docs/design.webp).
