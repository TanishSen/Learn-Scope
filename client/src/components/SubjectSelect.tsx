import { useQuery } from "@tanstack/react-query";
import { FormControl } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Subject } from "@shared/schema";

interface SubjectSelectProps {
  value: number;
  onChange: (id: number) => void;
}

/** A subject field for react-hook-form; 0 means nothing is chosen yet. */
export default function SubjectSelect({ value, onChange }: SubjectSelectProps) {
  const { data: subjects = [] } = useQuery<Subject[]>({ queryKey: ["/api/subjects"], staleTime: Infinity });
  return (
    <Select value={value ? String(value) : ""} onValueChange={(id) => onChange(Number(id))}>
      <FormControl>
        <SelectTrigger>
          <SelectValue placeholder="Select a subject" />
        </SelectTrigger>
      </FormControl>
      <SelectContent>
        {subjects.map((subject) => (
          <SelectItem key={subject.id} value={String(subject.id)}>
            {subject.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
