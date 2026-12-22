import { FormControl, FormDescription, FormItem, FormLabel } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";

export default function UrgentSwitch({ value = false, onChange }: { value?: boolean; onChange: (value: boolean) => void }) {
  return (
    <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div>
        <FormLabel>Urgent</FormLabel>
        <FormDescription>For something due today or tomorrow</FormDescription>
      </div>
      <FormControl>
        <Switch checked={value} onCheckedChange={onChange} />
      </FormControl>
    </FormItem>
  );
}
