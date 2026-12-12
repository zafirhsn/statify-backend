# statify-backend
Backend REST API for Statify app

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | Yes | Secret used to sign and verify API tokens. The server won't start without it. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `PASS` | Yes, unless `MONGODB_URI` is set | Password for the MongoDB Atlas cluster. |
| `FRONTEND_URL` | Yes | Origin allowed by CORS, e.g. `https://statifyfrontend.netlify.app`. |
| `MONGODB_URI` | No | Overrides the Atlas connection string, e.g. to use a local database. |
| `PORT` | No | Port to listen on (default `3000`). |

These can go in a local `.env` file, which is gitignored.
