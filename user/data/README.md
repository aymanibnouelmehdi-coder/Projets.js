# BizFlow User seed data model

This directory contains static demonstration JSON data for Phase 3.2. It does not contain application logic or persistence.

## Customers

- `id`: unique customer identifier.
- `firstName`, `lastName`: customer identity.
- `email`: unique email address.
- `phone`, `company`, `address`, `city`: contact and address information.
- `createdAt`: ISO 8601 creation timestamp.

## Products

- `id`: unique product identifier.
- `name`, `sku`: name and unique stock-keeping unit.
- `category`, `description`: product classification and description.
- `price`: positive unit price.
- `stock`: available quantity, never negative.
- `minStock`: minimum quantity before restocking.
- `supplierId`: foreign key to `suppliers.json`.
- `createdAt`: ISO 8601 creation timestamp.

## Suppliers

- `id`: unique supplier identifier.
- `companyName`, `contactName`: supplier information.
- `email`: unique supplier email.
- `phone`, `address`, `city`, `category`: contact information.
- `status`: `active` or `inactive`.

## Employees

- `id`: unique employee identifier.
- `firstName`, `lastName`, `email`, `phone`: employee identity.
- `position`, `department`: job information.
- `salary`: positive gross salary value.
- `hireDate`: ISO 8601 date.
- `status`: `active` or `inactive`.

## Orders

- `id`: unique order identifier.
- `orderNumber`: unique business order reference.
- `customerId`: foreign key to `customers.json`.
- `employeeId`: foreign key to `employees.json`.
- `items`: at least one order item.
- `orderDate`: ISO 8601 timestamp.
- `status`: `pending`, `confirmed`, `processing`, `delivered`, or `cancelled`.
- `paymentStatus`: `pending`, `paid`, or `partially-paid`.
- `total`: sum of item subtotals.
- `notes`: optional text, represented as a string.

### Order items

Each item contains:

- `productId`: foreign key to `products.json`.
- `productName`: historical display name.
- `quantity`: positive integer.
- `unitPrice`: historical price at order time.
- `subtotal`: `quantity × unitPrice`.

An order's `total` is the sum of all item subtotals. Historical unit prices are intentionally preserved and are not recalculated from the products file.

## Main constraints

- IDs, customer emails, supplier emails, employee emails, and product SKUs are unique within their entity.
- Product supplier IDs, order customer IDs, order employee IDs, and order product IDs must resolve to existing records.
- Stock is never negative.
- Product prices and employee salaries are positive.
- Orders contain at least one item.
- Quantities are positive integers.
- Item subtotals and order totals are mathematically consistent.

## localStorage integration

The five JSON files are the initial seed datasets, not the application's live data source after initialization.

On normal startup:

- BizFlow fetches each JSON file.
- A missing BizFlow key is initialized with the matching seed array.
- An existing key is preserved, including existing edits.
- A malformed JSON value or unexpected stored structure is reported and preserved unchanged; it is never silently replaced.
- Fetch failures do not erase existing keys.

The storage keys are:

- `bizflow_user_customers`
- `bizflow_user_products`
- `bizflow_user_suppliers`
- `bizflow_user_employees`
- `bizflow_user_orders`

Reset must be called deliberately from `resetInitialData()`. It reloads the five collections into `bizflow_db_v1` and does not clear unrelated localStorage keys or legacy User keys.

The application must be served by HTTP rather than opened through `file://`, because the native Fetch API requires a valid HTTP origin or an appropriate browser development server.

## Authentication session

The demonstration session is stored under `bizflow_session` by the common login in `shared/js/auth.js`. It contains:

- `username`
- `role`
- `name`
- `loginAt`
- `expiresAt`

The password is never stored in the session object. The session expires after 8 hours and is recognized only for the `user` or `admin` role. The User service adapts this common session for compatibility; it never creates or writes another session.

## Migration to shared database

The shared source of truth is `bizflow_db_v1`, containing `customers`, `products`, `suppliers`, `employees`, and `orders`. The following legacy keys are preserved and migrated only by stable ID or natural key; they are never deleted automatically:

- `bizflow_user_customers`
- `bizflow_user_products`
- `bizflow_user_suppliers`
- `bizflow_user_employees`
- `bizflow_user_orders`

The migration is idempotent and does not overwrite already existing shared records.

## Notes

- `employeeId` only when explicitly mapped by a validated account configuration

The `employeeId` field is not inferred from `username` or `name`. Without an explicit, unique matching employee record, User operations requiring employee identity are rejected.
