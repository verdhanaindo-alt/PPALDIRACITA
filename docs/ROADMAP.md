# Marketplace System — Roadmap

Status: IN PROGRESS. Repository source is not a deployed application.

1. Foundation: repository, TypeScript, CI, blueprint audit, architecture (in progress).
2. Database: complete MySQL 8 schema, constraints, migrations, integrity tests (in progress; catalog, core and finance migrations; CI fix pending verification).
3. Core API: auth/RBAC, customer, seller, catalog, inventory, order, manual payment (not started).
4. Finance: segregated wallet, held funds, journal simulation, loan, withdrawal, refund (preliminary schema implemented; requires approved accounting rules for posting).
5. Operations: warehouse, shipping provider adapter, CS, notifications (not started).
6. UI: Admin, Finance, Operations, CS, Seller responsive dashboards (not started).
7. Integration: real API and database end-to-end flow (not started).
8. QA/security: concurrency, authorization, money, audit, backup/restore (not started).
9. Staging and user acceptance tests (not started).

Acceptance gate: never call a module TESTED until actual repeatable test evidence exists; never call it VERIFIED until real environment integration is confirmed.
