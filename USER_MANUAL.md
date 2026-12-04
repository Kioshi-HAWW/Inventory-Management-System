# VoltDesk ERP — Step-by-Step User Manual

Welcome to **VoltDesk**, an inventory, purchasing, and project material management system built for electrical contractors. This guide walks a first-time user through every workflow from signing in to generating bills and tracking live stock.

---

## Workflow at a Glance

```mermaid
flowchart LR
  A["1. Sign In"] --> B["2. Overview Dashboard"]
  B --> C["3. Add Products & Pricing"]
  C --> D["4. Record Purchase Bill"]
  D --> E["5. Auto Stock & WAC Update"]
  C --> F["Or: Smart Import (CSV / Image / PDF)"]
  E --> G["6. Issue Materials to Projects"]
```

---

## Step 1: Signing In

1. Open VoltDesk in your browser. You will land on the **Sign In** screen.
2. You can sign in using **Continue with Google** or your **Email address** and **Password**.
3. First-time users can click **Create account** at the bottom, and anyone who forgets their password can click **Forgot password?**.

![VoltDesk Login Screen](./docs/manual-images/cdp-initial.png)

---

## Step 2: Exploring the Overview Dashboard

After signing in, you arrive at the **Overview** screen:
- **Left Sidebar:** Navigate between **Overview**, **Inventory**, **Purchases**, **Projects & work**, and **Customers**.
- **Top KPI Cards:** See total **Inventory items**, **Active projects**, **Invoice value**, and **Outstanding** amounts at a glance.
- **Inventory Snapshot:** Shows your live total stock valuation at purchase cost.
- **Low Stock Alerts:** Automatically lists products whose stock has dropped to or below their minimum stock level.

![VoltDesk Overview Dashboard](./docs/manual-images/cdp-dashboard.png)

---

## Step 3: Viewing Inventory & Low-Stock Alerts

Click **Inventory** in the sidebar to view your product catalogue:
- A yellow **Low Stock Banner** appears at the top whenever any item is at or below its minimum threshold.
- Use the **Search bar**, **Category dropdown**, and **Stock status dropdown** (`All`, `Low stock`, `Out of stock`) to filter items.
- Each row displays **Stock** (green = healthy, red = out of stock), **AVG COST (WAC)**, **Last purchase price**, and **Selling Price**.
- Use the top tabs to switch between **Products**, **Categories**, **Suppliers**, **Purchases**, and **Smart Import**.

![Inventory Products Catalogue](./docs/manual-images/cdp-inventory.png)

---

## Step 4: Adding a Product & Setting Pricing

Click **+ Add product** (or **+ Add Product** from the Overview) to add a new electrical item:
1. Enter the **Product name** (e.g., `Havells 16A Modular Socket 844`), optional **SKU / Item Code**, **Category**, and **Unit of measurement** (`pcs`, `meters`, `kg`, `box`, `roll`, `set`).
2. Under **Selling & Reorder Settings**, enter:
   - **Default selling price (₹)** — the rate used when billing customers.
   - **Minimum stock level** — triggers low-stock alerts when stock falls to or below this number.
3. *(Optional)* Check **Include Initial Opening Stock** if you already have stock in your warehouse, then enter the **Opening Quantity** and **Unit Cost (₹)**.
4. Click **Create Product**.

![Add Product and Pricing Form](./docs/manual-images/e2e-1-add-product.png)

---

## Step 5: Organizing Categories & Suppliers

Before recording bills, you can set up your **Categories** and **Suppliers** from the Inventory tabs:

- **Categories:** Group items such as *Wires & Cables*, *Lighting*, *Conduit & Fittings*, or *Accessories*.

![Categories Directory](./docs/manual-images/cdp-categories.png)

- **Suppliers:** Store vendor contact names, phone numbers, GSTINs, and addresses for purchase tracking.

![Suppliers Directory](./docs/manual-images/cdp-suppliers.png)

---

## Step 6: Making a Supplier Purchase Bill

When you receive stock from a supplier, go to **Purchases** → **+ Record Purchase**:
1. **Invoice & Supplier Information:** Confirm the auto-generated **Purchase Ref / Invoice #**, **Purchase Date**, **Supplier / Vendor**, **Payment Status** (`Paid`, `Partial`, or `Unpaid`), and optional delivery notes.
2. **Purchased Items:** Select a product, enter **Quantity** and **Unit Cost (₹)**. Click **+ Add Another Product** to add multiple line items to the same bill.
3. **Billing Breakdown & Grand Total:** Enter any **Discount (₹)**, **Tax / GST (₹)**, or **Shipping / Other (₹)** charges. The **Grand Total** updates live.
4. Click **Save & Record Purchase**.

![Record Supplier Purchase Bill Form](./docs/manual-images/e2e-2-purchase-bill-form.png)

---

## Step 7: Viewing the Generated Bill & Updated Stock

### Generated Bill Output
On the **Purchases** page, your new bill appears at the top of the list. Click **View Items** on any row to open the itemized bill summary showing every product, quantity, unit cost, line total, discount, payment status, and grand total.

![Generated Purchase Bill Details Modal](./docs/manual-images/e2e-4-bill-output-modal.png)

### Automatic Stock & WAC Update
Returning to **Inventory → Products**, your stock and **Weighted Average Cost (WAC)** update automatically:
- For example, `20 pcs` at `₹120.00` + `10 pcs` purchased at `₹135.00` becomes **`30 pcs`** with a new WAC of **`₹125.00`** and `Last: ₹135.00`.

![Updated Inventory Stock and WAC](./docs/manual-images/e2e-5-inventory-updated.png)

---

## Step 8: Bulk Importing with Smart Import (CSV, Excel, Image & PDF)

Instead of adding products one by one, open **Inventory → Smart Import**:
1. **Choose an Import Mode:**
   - **Catalogue Only:** Adds/updates product names and prices with `0` stock.
   - **Opening Stock Migration:** Sets initial stock quantities and costs.
   - **Actual Purchase Invoice:** Records a full supplier bill and updates WAC.
2. **Upload Your File:** Drag and drop a **`.CSV`**, **`.XLSX`**, or a photo/scan (**`.JPG`**, **`.PNG`**, **`.PDF`**) of a supplier bill or handwritten material list. You can also click **Download CSV Template** for a ready-to-fill spreadsheet.
3. **Review & Confirm:** Edit extracted rows, resolve any duplicate SKU/name warnings, and save.

![Smart Product Import Wizard](./docs/manual-images/cdp-import.png)

---

## Step 9: Managing Projects & Customers

- **Customers & Clients:** Add your clients, builders, and facility managers with phone, email, GSTIN, and billing/shipping addresses.

![Customers and Clients Directory](./docs/manual-images/cdp-customers.png)

- **Projects & Work Orders:** Click **+ New Project** to create a job site, link a customer, and track materials issued to the site or returned to your warehouse.

![Projects and Work Orders](./docs/manual-images/cdp-projects.png)
