export type InventoryNumber = {
  sid: string;
  phone_number: string;
  status?: string | null;
  capabilities?: { voice?: boolean };
};

// Only owned, active Australian voice numbers can receive restaurant calls.
export function availableInventoryNumbers<T extends InventoryNumber>(numbers: T[], assigned: { phone_number: string | null; phone_number_sid: string | null }[]): T[] {
  const usedNumbers = new Set(assigned.map((row) => row.phone_number));
  const usedSids = new Set(assigned.map((row) => row.phone_number_sid));
  return numbers.filter((number) => /^\+61\d{9}$/.test(number.phone_number)
    && number.status === "in-use" && number.capabilities?.voice === true
    && !usedNumbers.has(number.phone_number) && !usedSids.has(number.sid));
}