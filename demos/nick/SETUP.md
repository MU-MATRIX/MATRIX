# CHIP demo: setup

Built and tested with Angular 22 + Tailwind CSS 4. It adds no new npm packages.

## 1. Copy the files into your project

Replace your project's `src/` folder with the `src/` folder from this zip.
Then delete these default files if they are still there:

- `src/app/app.css`
- `src/app/app.spec.ts`

## 2. Make sure Tailwind is set up (skip if you already did this)

```bash
npm install tailwindcss @tailwindcss/postcss postcss
```

Create `.postcssrc.json` in the project root (next to `package.json`):

```json
{
  "plugins": {
    "@tailwindcss/postcss": {}
  }
}
```

The `src/styles.css` in this zip already starts with `@import 'tailwindcss';`
and holds the dark theme colors in its `@theme` block.

## 3. Run it

```bash
ng serve
```

Open http://localhost:4200 and pick a user on the sign-in page.

## Things to try

- **Sign in as different roles.** Pat = admin, Maya/Ben = custodians (can edit only their
  own department's machines), Sam = read-only (assigned-user names are hidden).
- **Import → "Use a sample file with problems".** Shows the row-by-row preview with
  errors (3XX room, placeholder date, duplicate serial), matching on serial number, and
  changed fields.
- **Edit an asset → "Demo: simulate another user saving this record" → Save.** Shows how
  the app stops two people from silently overwriting each other's changes (NFR-11).
- **Assets → tick a few rows → Move.** Bulk move between rooms.
- **Audit log.** Every change, with before/after values.
- **Settings → Reset demo data** to start over (data is kept in the browser's localStorage).

## Where things live

```
src/app/
  core/models.ts    data types + fixed lists (statuses, types, required fields)
  core/seed.ts      sample inventory, with deliberate data-quality problems
  core/store.ts     all state, validation, permissions, history and audit logging
  core/csv.ts       ITS column layout, CSV import/export
  shared/ui.ts      status badge + bar chart components
  pages/*.ts        one file per screen
  app.ts/.html      layout (sidebar + header)
  app.routes.ts     routes + role guards
```

`core/store.ts` stands in for the backend. In the real system its methods become API
calls, and the server must enforce the same permission checks (NFR-4).
