export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className="h-9 w-64 animate-pulse rounded-lg bg-line" />
      <div className="card h-64 animate-pulse" />
    </div>
  );
}
