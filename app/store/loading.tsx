export default function StoreLoading() {
  return (
    <div className="min-h-screen w-full pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto animate-pulse">
      <div className="text-center space-y-4 mb-14">
        <div className="h-6 w-40 bg-black/10 rounded-full mx-auto" />
        <div className="h-12 w-80 bg-black/10 rounded-xl mx-auto" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl bg-white/70 border border-black/10 p-4 space-y-3">
            <div className="aspect-[3/4] rounded-xl bg-black/10" />
            <div className="h-4 w-3/4 bg-black/10 rounded" />
            <div className="h-5 w-1/3 bg-black/10 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
