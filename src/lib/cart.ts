import { useEffect } from 'react';
import { supabase } from './supabase';
import { useLive } from './useLive';

export const cartChanged = () => window.dispatchEvent(new Event('cart-changed'));

/** Number of pieces in the signed-in customer's cart (0 for guests). */
export function useCartCount(uid?: string) {
  const { data, reload } = useLive(async () => {
    if (!uid) return 0;
    const { data, error } = await supabase.from('cart_items').select('quantity');
    if (error) throw new Error(error.message);
    return data.reduce((n, r) => n + (r.quantity as number), 0);
  }, [uid], uid ? ['cart_items'] : []);
  useEffect(() => {
    window.addEventListener('cart-changed', reload);
    return () => window.removeEventListener('cart-changed', reload);
  }, [reload]);
  return data ?? 0;
}
