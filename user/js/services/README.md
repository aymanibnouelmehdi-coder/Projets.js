# Data and application services

BizFlow User services:

- `storage.service.js`: safe localStorage access and JSON serialization.
- `data.service.js`: seed loading, data access, reset, and initialization.
- `validation.service.js`: reusable field and data validation.
- `format.service.js`: currency, date, number, and text fallback formatting.
- `notification.service.js`: accessible in-page success, error, warning, and information notifications.

## Authentication and permissions

- `auth.service.js`: login, logout, session restoration and session validation.
- `permission.service.js`: centralized User permission checks for view, create, edit and delete actions.

The User permission matrix is defined only in `permission.service.js`. Passwords remain in demonstration configuration and are never stored in session data.

These services contain no CRUD interfaces or authentication workflows. Feature modules can import only the functions they need.

## CRUD foundations

- `crud.service.js`: generic permission-aware getAll, getById, create, update and delete operations.
- `customer.service.js`: customer validation and relation-protected deletion.
- `product.service.js`: product validation, supplier integrity and relation-protected deletion.
- `supplier.service.js`: supplier validation and relation-protected deletion.
- `employee.service.js`: employee validation and relation-protected deletion.
- `order.service.js`: order validation, stock reservation, total calculation and stock rollback.

Entity-specific services own business rules. The generic CRUD service does not contain entity-specific relationships.

Order creation validates customer, employee, products and quantities, calculates historical item prices and subtotals, updates stock, and uses a rollback snapshot if order saving fails.
