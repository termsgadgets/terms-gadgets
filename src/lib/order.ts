import "server-only";
import { cacheTag } from "next/cache";
import { verifyUser } from "./auth";
import { connectDB } from "./mongodb";
import type { DBOrder, Order, OrderStatus, ShippingAddress } from "./types";
import OrderModel from "@/models/Order";

/** Current address shape, converting orders saved with the older first/last name + address lines. */
function toShippingAddress(a: DBOrder["shippingAddress"]): ShippingAddress {
  return {
    name: a.name ?? [a.firstName, a.lastName].filter(Boolean).join(" "),
    address: a.address ?? [a.address1, a.address2].filter(Boolean).join(", "),
    city: a.city ?? "",
    region: a.region ?? "",
    phone: a.phone ?? "",
  };
}

/** Maps a lean order document to the plain shape sent to the client. */
export function toOrder(order: DBOrder): Order {
  return {
    id: order._id.toString(),
    orderNumber: order.orderNumber,
    userId: order.user?.toString(),
    email: order.email,
    items: order.items.map((item) => ({
      productId: item.product.toString(),
      variantId: item.variant?.toString(),
      title: item.title,
      variantLabel: item.variantLabel,
      mediaUrl: item.mediaUrl,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    })),
    fulfillment: order.fulfillment ?? "delivery",
    shippingAddress: toShippingAddress(order.shippingAddress),
    shippingMethod: { ...order.shippingMethod },
    ...(order.pickupLocation && { pickupLocation: { ...order.pickupLocation } }),
    subtotal: order.subtotal,
    shippingFee: order.shippingFee,
    tax: order.tax,
    total: order.total,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export type AdminOrdersPage = { rows: Order[]; total: number; counts: Partial<Record<OrderStatus, number>> };

/** Admin order list: newest first, optionally filtered by status, page-numbered. */
export async function getAdminOrders({
  page,
  pageSize,
  status,
}: {
  page: number;
  pageSize: number;
  status?: OrderStatus;
}): Promise<AdminOrdersPage | null> {
  'use cache: private';
  cacheTag('orders');

  const session = await verifyUser(true);
  if (!session || session.role !== 'admin') return null;

  await connectDB();
  const filter = status ? { status } : {};

  const [docs, total, grouped] = await Promise.all([
    OrderModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean<DBOrder[]>(),
    OrderModel.countDocuments(filter),
    OrderModel.aggregate<{ _id: OrderStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  return {
    rows: docs.map(toOrder),
    total,
    counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])),
  };
}
