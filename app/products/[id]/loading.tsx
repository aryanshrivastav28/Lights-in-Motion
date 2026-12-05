export default function ProductLoading() {
  return (
    <div className="min-h-screen w-full pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto animate-pulse">
      <div className="h-4 w-48 bg-black/10 rounded mb-8" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl sm:rounded-3xl bg-black/10" />
          <div className="flex gap-3">
            <div className="w-20 h-16 rounded-xl bg-black/10" />
            <div className="w-20 h-16 rounded-xl bg-black/10" />
            <div className="w-20 h-16 rounded-xl bg-black/10" />
          </div>
        </div>
        <div className="lg:col-span-5 space-y-5">
          <div className="h-6 w-28 bg-black/10 rounded-full" />
          <div className="h-10 w-3/4 bg-black/10 rounded-xl" />
          <div className="h-8 w-40 bg-black/10 rounded-lg" />
          <div className="h-24 w-full bg-black/10 rounded-2xl" />
          <div className="h-12 w-full bg-black/15 rounded-full" />
        </div>
      </div>
    </div>
  );
}
