---
name: backend-design
description: Guidance for building backend code in a new codebase - project layout, layering, API design, validation, errors, data access, security, configuration, logging and tests. Use when adding or changing an endpoint, service, model, migration, job or integration, when starting the backend of a new project, or when the user asks "how should I structure this", "add an API for X", "where does this logic go", or "is this backend code ok".
---

# Backend Design

Starter guidance for a backend that has little or no code yet. It is stack-neutral: apply it with the idioms of the framework this project uses. Once the project has its own patterns, they win over anything here; follow the neighbouring code first.

## Start small

- Build the simplest thing that meets the requirement. No layer, abstraction, queue, cache or service split until a real need shows up.
- One way to do each thing. Before adding a second pattern for routing, validation or data access, change the first one.
- Prefer the framework's built-in feature and the standard library over a new dependency.

## Layout and layering

Keep three responsibilities apart, whatever the folders are called:

| Layer | Does | Does not |
| --- | --- | --- |
| Transport (routes, controllers, handlers) | Parse and validate input, call one service, shape the response | Hold business rules or query the database |
| Service (use cases) | Business rules, orchestration, transactions | Know about HTTP, request or response objects |
| Data access (models, repositories) | Read and write storage | Decide business outcomes |

- Dependencies point inward: transport calls service, service calls data access, never the reverse.
- Group by feature once there are more than a few features (`users/`, `orders/`), each with its own handler, service and data access.
- Shared code goes in one clearly named place (`lib/` or `common/`); move code there only on its second real use.

## API design

- Resource nouns in the plural, HTTP verbs for the action: `GET /orders`, `POST /orders`, `GET /orders/{id}`, `PATCH /orders/{id}`, `DELETE /orders/{id}`.
- Status codes mean what they say: 200 read or update, 201 create, 204 no body, 400 bad input, 401 not signed in, 403 not allowed, 404 not found, 409 conflict, 422 failed validation, 500 our fault.
- One error shape for the whole API, for example `{ "error": { "code": "ORDER_NOT_FOUND", "message": "..." } }`. Codes are stable; messages are for people.
- Every list endpoint is paginated and has a maximum page size from the first version.
- Never return a storage record directly. Map it to a response shape so internal and secret fields cannot leak.
- Make retried writes safe: accept an idempotency key or make the operation naturally repeatable.
- A breaking change gets a new version; additive changes do not.

## Validation and errors

- Validate every input at the boundary (body, query, path, headers, messages from queues) against a schema: types, required fields, lengths, ranges, allowed values. Reject unknown fields where the framework allows it.
- Inside the boundary, trust the validated types; do not re-check everywhere.
- Throw or return typed domain errors from services (`NotFound`, `Conflict`, `Forbidden`). Translate them to status codes in one central error handler.
- Never swallow an error. Handle it, or let it reach the central handler.
- Never send stack traces, SQL or internal identifiers to the client.

## Data access

- Schema changes go through migrations checked into the repo; never edit a database by hand.
- Always use parameterised queries or the ORM's bindings; never build SQL by concatenating input.
- Wrap a multi-step write in one transaction, opened in the service layer.
- Select only the columns needed. Watch for a query inside a loop (N+1) and batch it.
- Add an index for every column used to filter, join or sort on a table that will grow; add unique constraints in the database, not only in code.
- Store timestamps in UTC. Store money as integer minor units or a decimal type, never a float.

## Security

- Authenticate at the edge; authorise in the service for every action, including "does this user own this record". Deny by default.
- Hash passwords with a slow, salted algorithm (argon2, bcrypt or scrypt). Never write your own crypto.
- Secrets come from the environment or a secret manager. Never in code, logs, tests, fixtures or error messages.
- Rate-limit sign-in and other costly or abusable endpoints. Set request size limits and timeouts.
- Least privilege for database users, tokens and service accounts.
- Do not log personal data, tokens or full request bodies.

## Configuration

- All settings from environment variables, read and validated once at startup; fail fast with a clear message when one is missing.
- Keep an `.env.example` listing every variable with a safe placeholder. The real `.env` is never committed.
- No environment checks scattered through the code; pass configuration in.

## Logging and operations

- Structured logs (JSON) with level, timestamp and a request id carried through the whole request.
- Log one line per request and every error with its context; keep noise out of the info level.
- Provide a health endpoint. Set a timeout on every outbound call and retry only operations that are safe to repeat.
- Shut down gracefully: stop accepting requests, finish in-flight work, close connections.

## Tests

- Unit-test business rules in services with data access faked.
- Integration-test each endpoint against a real test database: the success path, validation failure, not found, and not allowed.
- A bug fix starts with a test that fails for that bug.
- Tests set up and clean their own data; no test depends on another or on run order.

## Before calling it done

- Input validated, errors mapped, no secret or internal detail in any response or log.
- Authorisation checked for the new action.
- Migration included for any schema change; new queries indexed.
- Tests added and passing, with the project's lint and build commands clean.
- No new dependency without a reason stated.
