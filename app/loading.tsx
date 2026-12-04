export default function GlobalLoading() {
  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] h-[3px] bg-black/10 overflow-hidden pointer-events-none">
      <div className="h-full w-1/3 bg-black animate-indeterminate" />
    </div>
  );
}
