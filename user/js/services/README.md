# Data and application services

BizFlow User services:

- `storage.service.js`: safe localStorage access and JSON serialization.
- `data.service.js`: seed loading, data access, reset, and initialization.
- `validation.service.js`: reusable field and data validation.
- `format.service.js`: currency, date, number, and text fallback formatting.
- `notification.service.js`: accessible in-page success, error, warning, and information notifications.

## Authentication and permissions

- `auth.service.js`: login, logout, session restoration and session validation.
- `permission.service.js`: compatibility adapter that translates legacy `view`/`edit` calls to canonical actions from `shared/js/permissions.js`.

`shared/js/permissions.js` is the only permission matrix. Admin has full CRUD on customers, products, suppliers, orders and employees. User can read customers, products, suppliers and orders, create orders, and read only the employee profile whose ID matches the session. Passwords remain in demonstration configuration and are never stored in session data.

The demo User account currently has no confirmed employee association. Do not infer one from names or usernames. After an administrator verifies the mapping, add the exact employee ID to the User account in `shared/js/auth.js`:

```js
{ username: 'user', password: 'user123', role: 'user', name: 'Utilisateur', employeeId: 'EMP-verified-id' }
```

Until that configuration is made, the User profile view and order creation report `EMPLOYEE_ID_UNAVAILABLE`. The service layer does not return the employee collection or another employee's profile.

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
