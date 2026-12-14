/** 推薦卡片的載入骨架 */
export function SkeletonCards({ count = 5 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5" aria-busy="true" aria-label="正在為你挑片">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass flex gap-4 rounded-[var(--radius)] p-3 md:flex-col md:p-4">
          <div className="shimmer aspect-[2/3] w-24 shrink-0 rounded-[var(--radius)] min-[400px]:w-28 md:w-full" />
          <div className="flex flex-1 flex-col gap-2.5">
            <div className="shimmer h-5 w-3/4 rounded-full" />
            <div className="shimmer h-3.5 w-full rounded-full" />
            <div className="shimmer h-3.5 w-5/6 rounded-full" />
            <div className="shimmer mt-2 h-6 w-1/2 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
