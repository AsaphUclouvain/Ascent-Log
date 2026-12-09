import EmptyIcon, { type EmptyKind } from "@/components/ui/EmptyIcon";

interface Props {
  kind?: EmptyKind;
  label?: string;
}

export function EmptyState({ kind = "queue", label }: Props) {
  return <EmptyIcon kind={kind} label={label} size={36} className="py-8" />;
}
