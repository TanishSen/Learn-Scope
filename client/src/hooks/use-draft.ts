import { useEffect } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { useUser } from "@/hooks/useAuth";

/**
 * Keeps what someone is writing until it is posted, so that a reload or an expired
 * sign-in doesn't lose it. Lives in this tab, separately for each account.
 */
export function useDraft<T extends FieldValues, C, O>(name: string, form: UseFormReturn<T, C, O>) {
  const key = `draft:${useUser().id}:${name}`;

  useEffect(() => {
    const draft = sessionStorage.getItem(key);
    if (draft) form.reset(JSON.parse(draft), { keepDefaultValues: true });
    const subscription = form.watch((values) => sessionStorage.setItem(key, JSON.stringify(values)));
    return () => subscription.unsubscribe();
  }, [key, form.reset, form.watch]);

  return {
    clearDraft: () => {
      form.reset();
      sessionStorage.removeItem(key);
    },
  };
}
