import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useServiceRealtime(restaurantId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const invalidate = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["orders", restaurantId] });
        void queryClient.invalidateQueries({ queryKey: ["reservations", restaurantId] });
      }, 150);
    };
    const channel = supabase.channel(`restaurant-service-${restaurantId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders", filter: `restaurant_id=eq.${restaurantId}` }, invalidate)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `restaurant_id=eq.${restaurantId}` }, invalidate)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reservations", filter: `restaurant_id=eq.${restaurantId}` }, invalidate)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "reservations", filter: `restaurant_id=eq.${restaurantId}` }, invalidate)
      .subscribe();
    return () => { clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [queryClient, restaurantId]);
}
