export default function HomeLoading() {
  return (
    <div className="w-full min-h-screen bg-white">
      <div className="bg-white border-b border-slate-100 py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center animate-pulse">
          <div className="lg:col-span-6 space-y-5">
            <div className="h-7 w-56 rounded-full bg-slate-100" />
            <div className="h-12 w-4/5 rounded-2xl bg-slate-200/90" />
            <div className="h-16 w-full max-w-xl rounded-2xl bg-slate-100" />
            <div className="flex flex-wrap gap-3 pt-2">
              <div className="h-12 w-48 rounded-2xl bg-slate-200" />
              <div className="h-12 w-36 rounded-2xl bg-slate-100 border border-slate-200" />
            </div>
          </div>
          <div className="lg:col-span-6 flex justify-center">
            <div className="w-full max-w-[440px] aspect-[4/4.1] rounded-[28px] bg-slate-100 ring-1 ring-slate-200/70" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 space-y-8 animate-pulse">
        <div className="h-8 w-64 bg-slate-200/80 rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-3xl border border-slate-200 overflow-hidden bg-slate-50/70"
            >
              <div className="h-44 bg-slate-200/70" />
              <div className="p-6 space-y-3">
                <div className="h-4 w-2/3 bg-slate-200/80 rounded" />
                <div className="h-6 w-full bg-slate-200/80 rounded" />
                <div className="h-12 w-full bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
