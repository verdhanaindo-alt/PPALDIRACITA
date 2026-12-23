export const orderStates = ['DRAFT','WAITING_PAYMENT','PAYMENT_VERIFICATION','PAID','PROCESSING','WAREHOUSE_PREPARATION','READY_TO_SHIP','SHIPPED','IN_TRANSIT','DELIVERED','RECEIPT_VERIFICATION','COMPLETED'] as const;
export type OrderState = typeof orderStates[number];
/** Normal progression only. Cancellation and exceptions require separate authorized services. */
export function isNormalTransition(from: OrderState, to: OrderState): boolean {
 const i = orderStates.indexOf(from);
 return i >= 0 && i < orderStates.length - 1 && orderStates[i+1] === to;
}
