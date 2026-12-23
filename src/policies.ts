export type Role = 'SUPER_ADMIN' | 'ADMIN_OPERATIONS' | 'FINANCE' | 'CUSTOMER_SERVICE' | 'SELLER' | 'WAREHOUSE';
export function canCancel(role: Role): boolean { return role === 'SUPER_ADMIN' || role === 'ADMIN_OPERATIONS'; }
export function inactivityMilestones(days: number): number[] { return [30,60,90].filter(day => days >= day); }
// Exact monetary helper: amounts represented in integer minor units (e.g. cents), never floats.
export function withdrawalEligible(amount: bigint, eligibleBalance: bigint, minimum: bigint, hasUnpaidLoan: boolean): boolean {
  return !hasUnpaidLoan && minimum > 0n && amount >= minimum && amount <= eligibleBalance;
}
export function validateOrderSelection(sellerId: string, items: readonly {sellerId:string; selected:boolean; quantity:number}[]): boolean {
  return sellerId.length > 0 && items.length > 0 && items.every(i => i.sellerId === sellerId && i.selected && Number.isSafeInteger(i.quantity) && i.quantity > 0);
}
