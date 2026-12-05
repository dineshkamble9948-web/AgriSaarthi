export function SkeletonBlock({ width = "100%", height = "18px", borderRadius = "8px", style = {} }) {
  return (
    <div
      className="skeleton-box"
      aria-hidden="true"
      style={{ width, height, borderRadius, ...style }}
    />
  );
}

export function CardSkeleton({ lines = 3 }) {
  return (
    <section className="panel" aria-busy="true" aria-live="polite" aria-label="Loading content">
      <SkeletonBlock width="42%" height="22px" style={{ marginBottom: "14px" }} />
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          width={idx === lines - 1 ? "68%" : "100%"}
          height="14px"
          style={{ marginBottom: idx === lines - 1 ? 0 : "10px" }}
        />
      ))}
    </section>
  );
}

export function FarmAppSkeleton() {
  return (
    <div className="app-layout" role="status" aria-busy="true" aria-live="polite" aria-label="Loading farm workspace">
      <div
        className="sidebar"
        style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}
        aria-hidden="true"
      >
        <SkeletonBlock width="140px" height="28px" />
        <SkeletonBlock width="100%" height="54px" borderRadius="12px" />
        <SkeletonBlock width="80%" height="16px" />
        <SkeletonBlock width="90%" height="36px" />
        <SkeletonBlock width="90%" height="36px" />
        <SkeletonBlock width="90%" height="36px" />
        <SkeletonBlock width="90%" height="36px" />
      </div>
      <div className="main-content" style={{ padding: "24px", display: "grid", gap: "16px", alignContent: "start" }}>
        <SkeletonBlock width="100%" height="60px" borderRadius="14px" />
        <SkeletonBlock width="100%" height="120px" borderRadius="16px" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
        <CardSkeleton lines={4} />
      </div>
    </div>
  );
}
