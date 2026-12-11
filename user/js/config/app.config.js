export const appConfig = Object.freeze({
  applicationName: "BizFlow",
  workspace: "user",
  mainContentId: "main-content",
  storageKeys: Object.freeze({
    customers: "bizflow_db_v1",
    products: "bizflow_db_v1",
    suppliers: "bizflow_db_v1",
    employees: "bizflow_db_v1",
    orders: "bizflow_db_v1",
    session: "bizflow_session",
  }),
  dataPaths: Object.freeze({
    customers: "data/customers.json",
    products: "data/products.json",
    suppliers: "data/suppliers.json",
    employees: "data/employees.json",
    orders: "data/orders.json",
  }),
  auth: Object.freeze({
    credentials: Object.freeze([
      Object.freeze({
        id: "USR-001",
        email: "user@app.com",
        password: "user123",
        displayName: "Utilisateur BizFlow",
        role: "user",
      }),
      Object.freeze({
        id: "ADM-001",
        email: "admin@app.com",
        password: "admin123",
        displayName: "Administrateur BizFlow",
        role: "admin",
      }),
    ]),
  }),
  sessionConfig: Object.freeze({
    lifetimeSeconds: 8 * 60 * 60,
  }),
});
