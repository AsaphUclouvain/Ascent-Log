import EmptyIcon from "@/components/ui/EmptyIcon";

export function AllClearState() {
  return (
    <div className="rounded-lg border border-line bg-white">
      <EmptyIcon kind="queue" label="All clear" size={52} className="py-14" />
    </div>
  );
}
