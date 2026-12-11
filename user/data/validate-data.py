import json
from pathlib import Path
from datetime import datetime

base = Path(__file__).parent
files = {
    "customers": "customers.json",
    "products": "products.json",
    "suppliers": "suppliers.json",
    "employees": "employees.json",
    "orders": "orders.json",
}

data = {}
for name, filename in files.items():
    with (base / filename).open("r", encoding="utf-8") as handle:
        data[name] = json.load(handle)

errors = []


def require_unique(records, field, label):
    values = [record[field] for record in records]
    if len(values) != len(set(values)):
        errors.append(f"Duplicate {label} values")


for name in files:
    require_unique(data[name], "id", f"{name} id")

require_unique(data["customers"], "email", "customer email")
require_unique(data["suppliers"], "email", "supplier email")
require_unique(data["employees"], "email", "employee email")
require_unique(data["products"], "sku", "product SKU")
require_unique(data["orders"], "orderNumber", "order number")

supplier_ids = {record["id"] for record in data["suppliers"]}
customer_ids = {record["id"] for record in data["customers"]}
employee_ids = {record["id"] for record in data["employees"]}
product_ids = {record["id"] for record in data["products"]}

for product in data["products"]:
    if product["price"] <= 0:
        errors.append(f"Product {product['id']} has a non-positive price")
    if product["stock"] < 0:
        errors.append(f"Product {product['id']} has negative stock")
    if product["supplierId"] not in supplier_ids:
        errors.append(
            f"Product {product['id']} references an unknown supplier")

for employee in data["employees"]:
    if employee["salary"] <= 0:
        errors.append(f"Employee {employee['id']} has a non-positive salary")

valid_supplier_statuses = {"active", "inactive"}
valid_employee_statuses = {"active", "inactive"}
valid_order_statuses = {"pending", "confirmed",
                        "processing", "delivered", "cancelled"}
valid_payment_statuses = {"pending", "paid", "partially-paid"}

for supplier in data["suppliers"]:
    if supplier["status"] not in valid_supplier_statuses:
        errors.append(f"Supplier {supplier['id']} has an invalid status")

for employee in data["employees"]:
    if employee["status"] not in valid_employee_statuses:
        errors.append(f"Employee {employee['id']} has an invalid status")

for order in data["orders"]:
    if not order["items"]:
        errors.append(f"Order {order['id']} has no items")
    if order["customerId"] not in customer_ids:
        errors.append(f"Order {order['id']} references an unknown customer")
    if order["employeeId"] not in employee_ids:
        errors.append(f"Order {order['id']} references an unknown employee")
    if order["status"] not in valid_order_statuses:
        errors.append(f"Order {order['id']} has an invalid status")
    if order["paymentStatus"] not in valid_payment_statuses:
        errors.append(f"Order {order['id']} has an invalid payment status")

    calculated_total = 0
    for item in order["items"]:
        if item["productId"] not in product_ids:
            errors.append(f"Order {order['id']} references an unknown product")
        if not isinstance(item["quantity"], int) or item["quantity"] <= 0:
            errors.append(f"Order {order['id']} has an invalid quantity")
        if item["unitPrice"] <= 0:
            errors.append(f"Order {order['id']} has a non-positive unit price")
        expected_subtotal = item["quantity"] * item["unitPrice"]
        if item["subtotal"] != expected_subtotal:
            errors.append(
                f"Order {order['id']} has an incorrect item subtotal")
        calculated_total += item["subtotal"]

    if order["total"] != calculated_total:
        errors.append(f"Order {order['id']} has an incorrect total")

for collection_name in ("customers", "products", "orders"):
    date_field = "createdAt" if collection_name in (
        "customers", "products") else "orderDate"
    for record in data[collection_name]:
        try:
            datetime.fromisoformat(record[date_field].replace("Z", "+00:00"))
        except ValueError:
            errors.append(f"{record['id']} has an invalid {date_field}")

if errors:
    print("VALIDATION FAILED")
    for error in errors:
        print(f"- {error}")
    raise SystemExit(1)

print("VALIDATION PASSED")
print("Customers:", len(data["customers"]))
print("Products:", len(data["products"]))
print("Suppliers:", len(data["suppliers"]))
print("Employees:", len(data["employees"]))
print("Orders:", len(data["orders"]))
