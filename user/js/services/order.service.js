import { getAllRecords, getRecordById, saveDataset } from "./data.service.js";
import { getCurrentSession } from "./auth.service.js";
import { requirePermission } from "./permission.service.js";
import { validatePositiveInteger } from "./validation.service.js";

function generateOrderNumber(orders) {
  const year = new Date().getUTCFullYear();
  let sequence = 1;

  if (orders.length > 0) {
    const numericSuffixes = orders
      .map((order) => Number(String(order.orderNumber).match(/(\d+)$/)?.[1]))
      .filter((value) => Number.isInteger(value));
    if (numericSuffixes.length > 0) {
      sequence = Math.max(...numericSuffixes) + 1;
    }
  }

  return `ORD-${year}-${String(sequence).padStart(3, "0")}`;
}

export function getOrders() {
  const permission = requirePermission("orders", "view");
  if (!permission.allowed) {
    return { success: false, records: [], error: permission.error, message: permission.message };
  }

  return getAllRecords("orders");
}

export function getOrderById(id) {
  const permission = requirePermission("orders", "view");
  if (!permission.allowed) {
    return { success: false, record: null, error: permission.error, message: permission.message };
  }

  return getRecordById("orders", id);
}

export function createOrder(orderData) {
  const permission = requirePermission("orders", "create");
  if (!permission.allowed) {
    return { success: false, error: permission.error, message: permission.message };
  }

  const customers = getAllRecords("customers");
  const employees = getAllRecords("employees");
  const products = getAllRecords("products");
  const orders = getAllRecords("orders");

  if (!customers.success || !employees.success || !products.success || !orders.success) {
    return { success: false, error: "DATA_READ_ERROR", message: "Impossible de lire toutes les données nécessaires." };
  }

  if (!orderData || typeof orderData !== "object") {
    return { success: false, error: "INVALID_DATA", message: "Les données de commande sont invalides." };
  }

  if (!customers.records.some((customer) => customer.id === orderData.customerId)) {
    return { success: false, error: "INVALID_CUSTOMER", message: "Le client sélectionné est introuvable." };
  }

  const session = getCurrentSession();
  if (!session?.employeeId) {
    return { success: false, error: "EMPLOYEE_ID_UNAVAILABLE", message: "Le compte User n'est associé à aucun employé." };
  }

  if (orderData.employeeId !== session.employeeId) {
    return { success: false, error: "EMPLOYEE_ID_MISMATCH", message: "Une commande doit être créée pour l'employé du compte courant." };
  }

  if (!employees.records.some((employee) => employee.id === session.employeeId)) {
    return { success: false, error: "INVALID_EMPLOYEE", message: "L'employé du compte courant est introuvable." };
  }

  if (!Array.isArray(orderData.items) || orderData.items.length === 0) {
    return { success: false, error: "EMPTY_ITEMS", message: "Une commande doit contenir au moins un produit." };
  }

  const updatedProducts = products.records.map((product) => ({ ...product }));
  const calculatedItems = [];
  const stockChanges = new Map();

  for (const item of orderData.items) {
    if (!item || typeof item !== "object") {
      return { success: false, error: "INVALID_ITEM", message: "Un article de commande est invalide." };
    }

    const product = updatedProducts.find((candidate) => candidate.id === item.productId);
    if (!product) {
      return { success: false, error: "INVALID_PRODUCT", message: `Produit introuvable: ${item.productId ?? "identifiant manquant"}.` };
    }

    const quantity = validatePositiveInteger(item.quantity);
    if (!quantity.valid) {
      return { success: false, error: "INVALID_QUANTITY", message: quantity.message };
    }

    const requestedQuantity = Number(item.quantity);
    const previouslyReserved = stockChanges.get(product.id) ?? 0;
    const remainingStock = product.stock - previouslyReserved;

    if (remainingStock < requestedQuantity) {
      return {
        success: false,
        error: "INSUFFICIENT_STOCK",
        message: `Stock insuffisant pour ${product.name}.`,
      };
    }

    stockChanges.set(product.id, previouslyReserved + requestedQuantity);

    calculatedItems.push({
      productId: product.id,
      productName: product.name,
      quantity: requestedQuantity,
      unitPrice: product.price,
      subtotal: requestedQuantity * product.price,
    });
  }

  const total = calculatedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const orderNumber = generateOrderNumber(orders.records);

  const order = {
    id: `ORD-${typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8).toUpperCase()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase()}`,
    orderNumber,
    customerId: orderData.customerId,
    employeeId: session.employeeId,
    items: calculatedItems,
    orderDate: orderData.orderDate || new Date().toISOString(),
    status: "pending",
    paymentStatus: orderData.paymentStatus || "pending",
    total,
    notes: typeof orderData.notes === "string" ? orderData.notes : "",
  };

  const productsSnapshot = products.records.map((product) => ({ ...product }));

  for (const product of updatedProducts) {
    const reserved = stockChanges.get(product.id) ?? 0;
    if (reserved > 0) {
      product.stock -= reserved;
    }
  }

  const productWrite = saveDataset("products", updatedProducts);
  if (!productWrite.success) {
    return { success: false, error: productWrite.error, message: "Impossible de mettre à jour les stocks." };
  }

  const orderWrite = saveDataset("orders", [...orders.records, order]);
  if (!orderWrite.success) {
    const rollback = saveDataset("products", productsSnapshot);
    if (!rollback.success) {
      return {
        success: false,
        error: "ORDER_AND_ROLLBACK_FAILED",
        message: "La commande a échoué et les stocks n'ont pas pu être restaurés automatiquement.",
      };
    }
    return { success: false, error: orderWrite.error, message: "Impossible d'enregistrer la commande; les stocks ont été restaurés." };
  }

  return { success: true, record: order, error: null };
}

export function editOrder() {
  return {
    success: false,
    error: "PERMISSION_DENIED",
    message: "La modification des commandes n'est pas autorisée pour le rôle User.",
  };
}

export function deleteOrder() {
  return {
    success: false,
    error: "PERMISSION_DENIED",
    message: "La suppression des commandes n'est pas autorisée pour le rôle User.",
  };
}
