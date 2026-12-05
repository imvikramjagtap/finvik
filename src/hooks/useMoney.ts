import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/lib/utils';

const MASK = '••••';

export function useMoney() {
  const privateMode = useAppStore(s => s.privateMode);

  return {
    privateMode,
    format: (amount: number) => (privateMode ? MASK : formatCurrency(amount)),
    formatAxis: (amount: number) =>
      privateMode ? MASK : `₹${(Number(amount) / 1000).toFixed(0)}k`,
    mask: MASK,
  };
}

export function formatMoneyValue(amount: number, privateMode: boolean): string {
  return privateMode ? MASK : formatCurrency(amount);
}
