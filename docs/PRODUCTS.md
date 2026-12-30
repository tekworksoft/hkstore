# Adding products quickly

Pick the way that fits how many products you have and where they are now.

| You have | Use | Where |
| --- | --- | --- |
| 1 to 5 products, on your phone | Quick add: photo, name, price, stock | Products → Add product (phone) |
| 5 to 200 products in your head, a notebook or WhatsApp | **Add many**: a spreadsheet-style sheet in the dashboard. Type, or copy rows from Excel or Google Sheets and paste them into the first cell | Products → Add many |
| Hundreds or thousands in Excel, or from another shop system | **Import** a CSV file. Export first to get the exact columns, edit, import again. Rows are matched by handle and SKU, so re-importing updates instead of duplicating | Products → Import |
| A new type of shop | **Starter kit**: ready categories and sample products to edit | Guided setup |
| Many similar items | Open one, **Duplicate**, change the name and photo | Product page → Duplicate |
| Another app holds your catalogue | The **public API** with an API key (`write_inventory` for stock) | Settings → Developers |

## Add many: tips

- One row per product. For sizes or colours, repeat the name on the next row and fill **Option** (`Size: M`, or `Size: 8, Colour: Black`).
- Leave **SKU** empty and one is made for you.
- **Image link**: any `https` link to a photo. Google Drive (shared with anyone) and Dropbox links are converted automatically.
- Rows with problems turn red before you save. A name that already exists updates that product.

## CSV columns

Required: `handle, title, price`.
Optional: `status, category, brand, compare_at_price, tags (a|b), featured, bestseller, description, image_url (a|b), variant_sku, variant_title, variant_options (Size=M;Colour=Black), variant_price, variant_stock, variant_barcode, variant_cost`.

## Barcodes, scanning and labels

- **Barcode** on each product option holds the code printed on the item (EAN or UPC) or your own code. Leave it empty and labels use the SKU.
- **Scan** (Catalogue → Scan) finds an item by barcode, SKU or the QR code on its label:
  - *Find and count*: check or correct stock.
  - *Receive +1*: scan every item in a delivery.
  - *Sell −1*: for sales in your physical shop.
- Scanning works with:
  - **USB or Bluetooth barcode scanners** (any that act as a keyboard), on every computer and phone.
  - **The phone camera** in browsers that can read barcodes, such as Chrome on Android. Other browsers show a message and you can use a scanner or type the code.
- **Print labels**: select products on the Products page → Print labels. Choose an A4 sheet (3 × 8 stickers) or a 50 × 30 mm sticker roll, one label per item or one per piece in stock. Each label has the barcode, price and a QR code that opens the product page, so shoppers in your shop can order online.

## Invoices and packing slips

- On an order: **Invoice** or **Packing slip**.
- For many orders: select them on the Orders page → Print invoices or Packing slips.
- To send one by email, choose **Save as PDF** in the print window.
- Invoices are numbered from the order number (order #1046 is INV-01046). They show the payment method, whether it is paid, and the amount to collect for cash on delivery. A QR code lets the customer track the order.
