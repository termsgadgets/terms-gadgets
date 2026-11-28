import "server-only";
import { connectDB } from "./mongodb";
import { sendAdminPush } from "./push";
import { formatPrice } from "./utils";
import type { Order } from "./types";
import AdminNotification from "@/models/AdminNotification";
import Product from "@/models/Product";

/** At or below this many units, admins get a "low stock" notification. */
export const LOW_STOCK_LEVEL = 5;

type NotificationInput = {
  type: "order_placed" | "low_stock" | "out_of_stock";
  title: string;
  message: string;
  url: string;
};

/**
 * Adds a bell notification for admins and pushes it to their subscribed devices.
 * Never throws: run it inside `after()` so it can't affect the customer's request.
 */
export async function notifyAdmins(input: NotificationInput) {
  try {
    await connectDB();
    await AdminNotification.create(input);
  } catch (error) {
    console.error("notifyAdmins: couldn't save notification:", error);
  }
  await sendAdminPush({ title: input.title, body: input.message, url: input.url, tag: input.type });
}

export function notifyNewOrder(order: Order) {
  const items = order.items.reduce((n, i) => n + i.quantity, 0);
  return notifyAdmins({
    type: "order_placed",
    title: `New order ${order.orderNumber}`,
    message: `${order.shippingAddress.name} ordered ${items} item${items === 1 ? "" : "s"} · ${formatPrice(order.total)}. Awaiting bank transfer.`,
    url: "/admin/orders?status=pending",
  });
}

/** After stock is taken (order marked paid): warn about products that are now low or sold out. */
export async function notifyLowStock(productIds: string[]) {
  try {
    await connectDB();
    const products = await Product.find({ _id: { $in: productIds }, inventory: { $lte: LOW_STOCK_LEVEL } })
      .select("title inventory")
      .lean<{ _id: { toString(): string }; title: string; inventory: number }[]>();

    for (const p of products) {
      const soldOut = p.inventory <= 0;
      await notifyAdmins({
        type: soldOut ? "out_of_stock" : "low_stock",
        title: soldOut ? `Sold out: ${p.title}` : `Low stock: ${p.title}`,
        message: soldOut
          ? "This product is now sold out. Restock it to keep selling."
          : `Only ${p.inventory} left in stock.`,
        url: `/admin/products/${p._id.toString()}/edit`,
      });
    }
  } catch (error) {
    console.error("notifyLowStock failed:", error);
  }
}
