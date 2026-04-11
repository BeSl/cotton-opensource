export function Logo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <div className={className} style={{ width: size, height: size }}>
      <img
        src="/logo-light.svg"
        alt="Cotton"
        className="logo-light h-full w-full"
      />
      <img
        src="/logo-dark.svg"
        alt="Cotton"
        className="logo-dark hidden h-full w-full"
      />
    </div>
  );
}
