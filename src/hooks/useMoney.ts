import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/lib/utils';

const MASK = '••••';

export function formatMoneyValue(amount: number, privateMode: boolean): string {
  return privateMode ? MASK : formatCurrency(amount);
}

export function formatAxisValue(amount: number, privateMode: boolean): string {
  return privateMode ? MASK : `₹${(Number(amount) / 1000).toFixed(0)}k`;
}

export function useMoney() {
  const privateMode = useAppStore(s => s.privateMode);

  return {
    privateMode,
    format: (amount: number) => formatMoneyValue(amount, privateMode),
    formatAxis: (amount: number) => formatAxisValue(amount, privateMode),
    mask: MASK,
  };
}
